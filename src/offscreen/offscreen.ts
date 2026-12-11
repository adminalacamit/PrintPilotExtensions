import { deleteCaptureRecord, getCaptureRecord } from '../shared/capture-db';
import type { OffscreenMessage } from '../shared/capture-types';
import { buildEditedCapture } from '../shared/editor-renderer';
import { buildCaptureFilename } from '../shared/filename';
import { buildPdfDocument } from '../shared/pdf-generator';
import { loadSettings } from '../shared/settings';
import { detectHorizontalContentBounds } from '../shared/smart-trim';
import { stitchCaptureRecord } from '../shared/stitcher';

interface OffscreenExportResult {
  ok: boolean;
  blobUrl?: string;
  filename?: string;
  error?: string;
}

async function handleExportCapture(captureId: string): Promise<OffscreenExportResult> {
  const record = await getCaptureRecord(captureId);
  if (!record) {
    return { ok: false, error: 'Capture record not found.' };
  }

  const settings = await loadSettings();
  const rawStitched = await stitchCaptureRecord(record);
  const trimRect = settings.trimSideMargins
    ? detectHorizontalContentBounds(rawStitched.createRowProvider())
    : null;
  const stitched = trimRect
    ? buildEditedCapture(rawStitched, { crop: trimRect, annotations: [] })
    : rawStitched;

  let blob: Blob;
  let filename: string;

  if (settings.autoDownloadFormat === 'pdf') {
    const rowProvider = stitched.createRowProvider();
    const pdfResult = await buildPdfDocument(
      rowProvider,
      (slice) => stitched.encodeSlice(slice, 'jpeg', settings.jpegQuality),
      {
        title: record.title,
        url: record.url,
        capturedAtIso: record.capturedAtIso,
      },
      {
        paperSize: settings.paperSize,
        margins: settings.pdfMargins,
        smartPageSplitting: settings.smartPageSplitting,
        includeUrlAndDate: settings.includeUrlAndDate,
        includePageNumbers: settings.includePageNumbers,
      },
    );
    const pdfCopy = new Uint8Array(pdfResult.bytes.byteLength);
    pdfCopy.set(pdfResult.bytes);
    blob = new Blob([pdfCopy.buffer], { type: 'application/pdf' });
    filename = buildCaptureFilename(record.url, record.title, record.capturedAtIso, 'pdf');
  } else {
    const imgFormat = settings.imageFormat;
    const ext = imgFormat === 'jpeg' ? 'jpg' : 'png';
    blob = await stitched.exportFullImageBlob(imgFormat, settings.jpegQuality);
    filename = buildCaptureFilename(record.url, record.title, record.capturedAtIso, ext);
  }

  const blobUrl = URL.createObjectURL(blob);
  await deleteCaptureRecord(captureId).catch(() => {});

  return { ok: true, blobUrl, filename };
}

chrome.runtime.onMessage.addListener((message: OffscreenMessage, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'OFFSCREEN_EXPORT_CAPTURE') {
    handleExportCapture(message.captureId)
      .then((res) => sendResponse(res))
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    return true;
  }

  if (message.type === 'OFFSCREEN_REVOKE_URL') {
    if (message.blobUrl) {
      URL.revokeObjectURL(message.blobUrl);
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
