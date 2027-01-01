/// <reference types="vite/client" />

export const ERROR_REPORTING_ENABLED_KEY = 'printpilot_sentry_enabled';

const OPERATIONS = [
  'worker.unhandled', 'popup.unhandled', 'viewer.unhandled', 'options.unhandled',
  'capture.prepare', 'capture.scroll', 'capture.screenshot', 'capture.save',
  'capture.preview', 'export.automatic', 'export.pdf', 'export.image',
  'export.clipboard', 'export.text', 'export.original_pdf', 'bridge.compose', 'bridge.original_pdf',
] as const;
const ERROR_TYPES = [
  'Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError',
  'QuotaExceededError', 'InvalidStateError', 'NotReadableError', 'OperationError', 'UnknownError',
] as const;

type Operation = (typeof OPERATIONS)[number];
type ErrorType = (typeof ERROR_TYPES)[number];
type Frame = { file: string; line: number; column: number };
type Diagnostic = { operation: Operation; type: ErrorType; frame?: Frame };

const OWN_FILE = /^(?:assets\/[\w-]+|background\/service-worker|content\/capture-content)\.js$/;
// Public ingestion key for the existing PrintPilot Sentry project. No management token goes in the bundle.
const DEFAULT_SENTRY_DSN = 'https://17471d6dfb91be6d0b3b42347a736bfc@o4512442449920000.ingest.de.sentry.io/4512443066417232';

function getSentryTarget() {
  const raw = import.meta.env.VITE_SENTRY_DSN?.trim() || DEFAULT_SENTRY_DSN;
  try {
    const dsn = new URL(raw);
    if (
      dsn.protocol !== 'https:' || dsn.password || dsn.port || dsn.search || dsn.hash ||
      !/^(?:[a-z0-9-]+\.)*sentry\.io$/.test(dsn.hostname) ||
      !/^[a-f0-9]{32}$/i.test(dsn.username) || !/^\/\d+$/.test(dsn.pathname)
    ) return null;
    return { dsn: dsn.href, endpoint: `${dsn.origin}/api${dsn.pathname}/envelope/` };
  } catch {
    return null;
  }
}

const sentry = getSentryTarget();
export const errorReportingAvailable = sentry !== null;

export function makeDiagnostic(operation: Operation, error: unknown): Diagnostic {
  const errorName = error instanceof Error || error instanceof DOMException ? error.name : '';
  const type = ERROR_TYPES.find((known) => known === errorName) ?? 'UnknownError';
  const diagnostic: Diagnostic = { operation, type };
  const ownPrefix = chrome.runtime.getURL('');
  if (error instanceof Error || error instanceof DOMException) {
    for (const line of (error.stack ?? '').split('\n').slice(1)) {
      const prefixIndex = line.indexOf(ownPrefix);
      if (prefixIndex < 0) continue;
      const match = /^([\w/.-]+):(\d+):(\d+)\)?$/.exec(line.slice(prefixIndex + ownPrefix.length).trim());
      if (match && OWN_FILE.test(match[1])) {
        diagnostic.frame = { file: match[1], line: Number(match[2]), column: Number(match[3]) };
        break;
      }
    }
  }
  return diagnostic;
}

/** The receiver reconstructs the allowlisted payload before sending anything off-device. */
function validateDiagnostic(input: unknown): Diagnostic | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Partial<Diagnostic>;
  if (!value.operation || !OPERATIONS.includes(value.operation) ||
      !value.type || !ERROR_TYPES.includes(value.type)) return null;
  const diagnostic: Diagnostic = { operation: value.operation, type: value.type };
  const frame = value.frame;
  if (frame && typeof frame.file === 'string' && OWN_FILE.test(frame.file) &&
      Number.isSafeInteger(frame.line) && frame.line > 0 &&
      Number.isSafeInteger(frame.column) && frame.column > 0) {
    diagnostic.frame = { file: frame.file, line: frame.line, column: frame.column };
  }
  return diagnostic;
}

export async function loadErrorReportingConsent(): Promise<boolean> {
  if (!sentry) return false;
  const settings = await chrome.storage.local.get(ERROR_REPORTING_ENABLED_KEY);
  return settings[ERROR_REPORTING_ENABLED_KEY] === true;
}

export function reportPageError(operation: Operation, error: unknown): void {
  if (!sentry) return;
  void chrome.runtime.sendMessage({ type: 'REPORT_APP_ERROR', diagnostic: makeDiagnostic(operation, error) })
    .catch(() => {});
}

export function observePageErrors(page: 'popup' | 'viewer' | 'options'): void {
  if (!sentry) return;
  window.addEventListener('error', (event) => reportPageError(`${page}.unhandled`, event.error));
  window.addEventListener('unhandledrejection', (event) => reportPageError(`${page}.unhandled`, event.reason));
}

const HOUR_MS = 60 * 60 * 1000;
const REPEAT_WINDOW_MS = 5 * 60 * 1000;
const MAX_REPORTS_PER_HOUR = 20;
const recentReports: Array<{ signature: string; time: number }> = [];
let retryAfter = 0;

export async function sendErrorDiagnostic(input: unknown): Promise<void> {
  if (!sentry) return;
  try {
    const diagnostic = validateDiagnostic(input);
    if (!diagnostic || !(await loadErrorReportingConsent())) return;

    const now = Date.now();
    while (recentReports[0] && recentReports[0].time <= now - HOUR_MS) recentReports.shift();
    const { operation, type, frame } = diagnostic;
    const signature = [operation, type, frame?.file, frame?.line].join(':');
    if (now < retryAfter || recentReports.length >= MAX_REPORTS_PER_HOUR ||
        recentReports.some((report) => report.signature === signature && report.time > now - REPEAT_WINDOW_MS)) {
      return;
    }
    recentReports.push({ signature, time: now });

    const id = crypto.randomUUID().replaceAll('-', '');
    const event = {
      event_id: id,
      timestamp: now / 1000,
      level: 'error',
      platform: 'javascript',
      environment: import.meta.env.MODE === 'production' ? 'production' : 'development',
      release: `printpilot-browser-extension@${chrome.runtime.getManifest().version}`,
      tags: { component: 'browser-extension', operation },
      fingerprint: ['printpilot-browser-extension', signature],
      exception: { values: [{
        type,
        value: operation,
        stacktrace: frame ? { frames: [{
          filename: `app:///${frame.file}`, lineno: frame.line, colno: frame.column, in_app: true,
        }] } : undefined,
      }] },
    };
    const response = await fetch(sentry.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: [
        JSON.stringify({ event_id: id, dsn: sentry.dsn }),
        JSON.stringify({ type: 'event' }),
        JSON.stringify(event),
      ].join('\n'),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
    if (response.status === 429) {
      const retry = response.headers.get('Retry-After');
      const seconds = Number(retry);
      retryAfter = retry && Number.isFinite(seconds)
        ? Date.now() + seconds * 1000
        : Math.max(Date.now() + 60_000, Date.parse(retry ?? '') || 0);
    }
  } catch {
    // Diagnostics must never interrupt capture or report their own delivery failures.
  }
}
