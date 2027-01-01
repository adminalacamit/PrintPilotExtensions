import '../styles/theme.css';
import { handoffMessages } from '../shared/handoff-messages';
import { deleteCaptureRecord, getCaptureRecord, handoffAttempts } from '../shared/capture-db';
import { observePageErrors, reportPageError } from '../shared/error-reporting';
import type { CaptureRecord } from '../shared/capture-types';
import {
  clampCropRect,
  EditorHistory,
  generateAnnotationId,
  hasEdits,
  normalizeRect,
  viewPointToSource,
  type Annotation,
  type CropRect,
  type EditorTool,
} from '../shared/editor-model';
import {
  buildEditedCapture,
  renderAnnotationsOnCanvas,
  renderCropDraftOverlay,
} from '../shared/editor-renderer';
import { downloadBlob } from '../shared/download';
import { buildCaptureFilename } from '../shared/filename';
import {
  applyDocumentLanguage,
  formatPaperSizeName,
  resolveLanguage,
  t,
  type ResolvedLanguage,
} from '../shared/i18n';
import { computeScaledDimensions, GOOGLE_DOCS_MAX_PIXELS, MAX_PDF_BYTES } from '../shared/image-limits';
import { ocrMessages } from '../shared/ocr-messages';
import { PAPER_SIZES, type PaperSizeId } from '../shared/paper-sizes';
import { buildPdfDocument, calculatePdfGeometry } from '../shared/pdf-generator';
import {
  checkPrintPilotHealth,
  isWindowsPlatform,
  PRINTPILOT_PRODUCT_URL,
  sendPdfToPrintPilot,
} from '../shared/printpilot-bridge';
import { loadSettings, saveSettings, type ExtensionSettings } from '../shared/settings';
import { computePageSlices } from '../shared/smart-split';
import { detectHorizontalContentBounds } from '../shared/smart-trim';
import { stitchCaptureRecord, type StitchedCapture } from '../shared/stitcher';
import { openOcrDialog, setupOcrDialog } from './ocr-dialog';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const pageTitleEl = $<HTMLDivElement>('pageTitle');
const dimensionsBadge = $<HTMLSpanElement>('dimensionsBadge');
const pageCountBadge = $<HTMLSpanElement>('pageCountBadge');
const smartSplitPill = $<HTMLSpanElement>('smartSplitPill');
const editToggleBtn = $<HTMLButtonElement>('editToggleBtn');
const trimSidesBtn = $<HTMLButtonElement>('trimSidesBtn');
const paperSizeSelect = $<HTMLSelectElement>('paperSizeSelect');
const downloadPdfBtn = $<HTMLButtonElement>('downloadPdfBtn');
const downloadPngBtn = $<HTMLButtonElement>('downloadPngBtn');
const downloadJpgBtn = $<HTMLButtonElement>('downloadJpgBtn');
const copyBtn = $<HTMLButtonElement>('copyBtn');
const copyTextBtn = $<HTMLButtonElement>('copyTextBtn');
const sendPrintPilotBtn = $<HTMLButtonElement>('sendPrintPilotBtn');
const macHintLink = $<HTMLAnchorElement>('macHintLink');
const zoomBtn = $<HTMLButtonElement>('zoomBtn');
const settingsBtn = $<HTMLButtonElement>('settingsBtn');
const deleteBtn = $<HTMLButtonElement>('deleteBtn');
const emptyState = $<HTMLDivElement>('emptyState');
const handoffNotice = $<HTMLParagraphElement>('handoffNotice');
const resizeNotice = $<HTMLParagraphElement>('resizeNotice');
const captureNotice = $<HTMLParagraphElement>('captureNotice');
const canvasContainer = $<HTMLDivElement>('canvasContainer');
const canvasStack = $<HTMLDivElement>('canvasStack');
const floatingTextInput = $<HTMLTextAreaElement>('floatingTextInput');
const privacyNote = $<HTMLSpanElement>('privacyNote');
const toastEl = $<HTMLDivElement>('toast');

// Editor toolbar elements
const editorBar = $<HTMLDivElement>('editorBar');
const toolButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tool-btn[data-tool]'));
const swatchButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.swatch[data-color]'));
const sizeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.size-btn[data-size]'));
const applyCropBtn = $<HTMLButtonElement>('applyCropBtn');
const cancelCropBtn = $<HTMLButtonElement>('cancelCropBtn');
const clearCropBtn = $<HTMLButtonElement>('clearCropBtn');
const editorHint = $<HTMLSpanElement>('editorHint');
const undoBtn = $<HTMLButtonElement>('undoBtn');
const redoBtn = $<HTMLButtonElement>('redoBtn');
const resetEditsBtn = $<HTMLButtonElement>('resetEditsBtn');

// Modal elements
const ppModal = $<HTMLDivElement>('ppModal');
const modalTitle = $<HTMLHeadingElement>('modalTitle');
const modalBody = $<HTMLParagraphElement>('modalBody');
const modalNote = $<HTMLParagraphElement>('modalNote');
const modalDownloadAppBtn = $<HTMLAnchorElement>('modalDownloadAppBtn');
const modalRetryBtn = $<HTMLButtonElement>('modalRetryBtn');
const modalPdfFallbackBtn = $<HTMLButtonElement>('modalPdfFallbackBtn');
const modalReportProblemLink = $<HTMLAnchorElement>('modalReportProblemLink');
const modalCloseBtn = $<HTMLButtonElement>('modalCloseBtn');

type SizePreset = 's' | 'm' | 'l';

const STROKE_SIZES: Record<SizePreset, number> = { s: 3, m: 5, l: 8 };
const FONT_SIZES: Record<SizePreset, number> = { s: 20, m: 28, l: 40 };
const BLUR_BLOCK_SIZES: Record<SizePreset, number> = { s: 10, m: 16, l: 24 };

let settings: ExtensionSettings;
let lang: ResolvedLanguage = 'en';
let captureRecord: CaptureRecord | null = null;
let rawStitched: StitchedCapture | null = null;
let committedCapture: StitchedCapture | null = null;
let detectedTrimCrop: CropRect | null = null;
let trimApplied = false;
let trimChecked = false;
let revision = 0;
let attempts = 0;
let handedOffRevision: number | null = null;

function notifyHandoff(message: string): void {
  handoffNotice.textContent = message;
  handoffNotice.classList.toggle('hidden', !message);
}

function contentChanged(): void {
  revision++;
  if (attempts > 0) notifyHandoff(handoffMessages(lang).stale);
}

function detectTrim(): void {
  if (!rawStitched || trimChecked) return;
  detectedTrimCrop = detectHorizontalContentBounds(rawStitched.createRowProvider());
  trimChecked = true;
}
let displayCanvases: HTMLCanvasElement[] = [];

const history = new EditorHistory();
let editorOpen = false;
let activeTool: EditorTool = 'none';
let activeColor = '#ef4444';
let activeSize: SizePreset = 'm';
let fitWidthMode = true;
let toastTimer: number | null = null;

// Live drag state
let isDragging = false;
let dragStartView = { x: 0, y: 0 };
let draftAnnotation: Annotation | null = null;
let draftCrop: CropRect | null = null;
let rafPending = false;
let pendingTextSourcePoint: { x: number; y: number } | null = null;

function showToast(message: string, variant: 'default' | 'success' = 'default'): void {
  toastEl.textContent = message;
  toastEl.className = `toast-bar show${variant === 'success' ? ' success' : ''}`;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('show');
  }, 3200);
}

async function triggerFileDownload(blob: Blob, filename: string): Promise<void> {
  await downloadBlob(blob, filename, {
    directory: settings.downloadDirectory,
    saveAs: settings.saveAsDialog,
  });
}

function getActiveCapture(): StitchedCapture | null {
  return committedCapture ?? rawStitched;
}

function getEffectiveCrop(): CropRect | null {
  return history.state.crop ?? (trimApplied ? detectedTrimCrop : null);
}

function populatePaperSizes(): void {
  paperSizeSelect.innerHTML = '';
  const groups: Array<{ key: 'common' | 'iso' | 'us' | 'continuous'; label: string }> = [
    { key: 'common', label: t(lang, 'optionsPaperGroupCommon') },
    { key: 'iso', label: t(lang, 'optionsPaperGroupIso') },
    { key: 'us', label: t(lang, 'optionsPaperGroupUs') },
    { key: 'continuous', label: t(lang, 'optionsPaperGroupContinuous') },
  ];

  for (const grp of groups) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = grp.label;
    for (const spec of PAPER_SIZES.filter((p) => p.group === grp.key)) {
      const opt = document.createElement('option');
      opt.value = spec.id;
      opt.textContent = formatPaperSizeName(spec, lang);
      if (spec.id === settings.paperSize) opt.selected = true;
      optgroup.appendChild(opt);
    }
    paperSizeSelect.appendChild(optgroup);
  }
}

function updateMetadataBadges(): void {
  const active = getActiveCapture();
  if (!active) return;

  dimensionsBadge.textContent = t(lang, 'viewerDimensionsLabel', {
    w: active.width,
    h: active.height,
  });

  const geom = calculatePdfGeometry(active.width, active.height, {
    paperSize: settings.paperSize,
    margins: settings.pdfMargins,
    smartPageSplitting: settings.smartPageSplitting,
    includeUrlAndDate: settings.includeUrlAndDate,
    includePageNumbers: settings.includePageNumbers,
  });

  let estimatedPages = 1;
  if (!geom.isFullImage) {
    const slices = computePageSlices(active.createRowProvider(), {
      maxSliceHeight: geom.maxSliceHeightPx,
      smartSplitting: settings.smartPageSplitting,
    });
    estimatedPages = slices.length;
  }

  pageCountBadge.textContent = t(lang, 'viewerPagesLabel', { count: estimatedPages });
  smartSplitPill.classList.toggle('hidden', !settings.smartPageSplitting || geom.isFullImage);
}

function updateEditorControlsState(): void {
  undoBtn.disabled = !history.canUndo;
  redoBtn.disabled = !history.canRedo;
  resetEditsBtn.disabled = !hasEdits(history.state);

  const hasDraftCrop = draftCrop !== null && draftCrop.width >= 16 && draftCrop.height >= 16;
  applyCropBtn.classList.toggle('hidden', !hasDraftCrop);
  cancelCropBtn.classList.toggle('hidden', !hasDraftCrop);
  clearCropBtn.classList.toggle('hidden', history.state.crop === null || hasDraftCrop);

  for (const btn of toolButtons) {
    const active = btn.dataset.tool === activeTool;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  canvasStack.classList.toggle(
    'tool-crosshair',
    editorOpen && activeTool !== 'none' && activeTool !== 'text',
  );
  canvasStack.classList.toggle('tool-text', editorOpen && activeTool === 'text');

  editToggleBtn.classList.toggle('btn-edit-active', editorOpen || hasEdits(history.state));

  const showTrimBtn = (!trimChecked || detectedTrimCrop !== null) && history.state.crop === null;
  trimSidesBtn.classList.toggle('hidden', !showTrimBtn);
  trimSidesBtn.classList.toggle('btn-edit-active', trimApplied);
  trimSidesBtn.textContent = trimApplied
    ? t(lang, 'viewerTrimSidesOn')
    : t(lang, 'viewerTrimSidesOff');

  const hintKeyMap: Record<EditorTool, Parameters<typeof t>[1]> = {
    none: 'editorHintView',
    crop: 'editorHintCrop',
    blur: 'editorHintBlur',
    redact: 'editorHintRedact',
    highlight: 'editorHintHighlight',
    arrow: 'editorHintArrow',
    pen: 'editorToolPen',
    ellipse: 'editorToolEllipse',
    rect: 'editorHintRect',
    text: 'editorHintText',
    step: 'editorHintStep',
  };
  editorHint.textContent = t(lang, hintKeyMap[activeTool]);
}

/**
 * Rebuilds the committed composited capture whenever crop or annotations change,
 * and syncs the mounted display canvases cleanly.
 */
function rebuildCommittedDisplay(): void {
  if (!rawStitched) return;

  contentChanged();
  const effectiveCrop = getEffectiveCrop();
  const effectiveState = {
    crop: effectiveCrop,
    annotations: history.state.annotations,
  };

  committedCapture =
    effectiveCrop !== null || history.state.annotations.length > 0
      ? buildEditedCapture(rawStitched, effectiveState)
      : rawStitched;

  const chunks = committedCapture.chunks;
  const needsRemount =
    displayCanvases.length !== chunks.length ||
    chunks.some(
      (c, i) =>
        displayCanvases[i].width !== c.canvas.width ||
        displayCanvases[i].height !== c.canvas.height,
    );

  if (needsRemount) {
    canvasStack.innerHTML = '';
    displayCanvases = chunks.map((chunk) => {
      const c = document.createElement('canvas');
      c.width = chunk.canvas.width;
      c.height = chunk.canvas.height;
      canvasStack.appendChild(c);
      return c;
    });
  }

  paintDisplayFrame();
  updateMetadataBadges();
  updateEditorControlsState();
}

/**
 * Fast 60fps repaint of display canvases from committed chunks + optional live drag draft.
 */
function paintDisplayFrame(): void {
  const active = getActiveCapture();
  if (!active) return;

  const effectiveCrop = getEffectiveCrop();
  const cropOriginX = effectiveCrop?.x ?? 0;
  const cropOriginY = effectiveCrop?.y ?? 0;

  for (let i = 0; i < active.chunks.length; i++) {
    const chunk = active.chunks[i];
    const display = displayCanvases[i];
    if (!display) continue;
    const ctx = display.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;

    ctx.drawImage(chunk.canvas, 0, 0);

    if (draftAnnotation) {
      renderAnnotationsOnCanvas(ctx, [draftAnnotation], cropOriginX, cropOriginY + chunk.startY);
    }

    if (draftCrop) {
      renderCropDraftOverlay(ctx, draftCrop, cropOriginX, cropOriginY + chunk.startY);
    }
  }
}

function scheduleDisplayRepaint(): void {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    paintDisplayFrame();
  });
}

function pointerEventToViewCoords(e: PointerEvent | MouseEvent): { x: number; y: number } {
  const active = getActiveCapture();
  const rect = canvasStack.getBoundingClientRect();
  if (!active || rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const scaleX = active.width / rect.width;
  const scaleY = active.height / rect.height;
  return {
    x: Math.max(0, Math.min(active.width, (e.clientX - rect.left) * scaleX)),
    y: Math.max(0, Math.min(active.height, (e.clientY - rect.top) * scaleY)),
  };
}

function closeFloatingText(commitText: boolean): void {
  if (floatingTextInput.classList.contains('hidden')) return;
  const textVal = floatingTextInput.value.trim();
  const pt = pendingTextSourcePoint;

  floatingTextInput.value = '';
  floatingTextInput.classList.add('hidden');
  pendingTextSourcePoint = null;

  if (commitText && textVal && pt) {
    history.addAnnotation({
      id: generateAnnotationId(),
      type: 'text',
      x: pt.x,
      y: pt.y,
      text: textVal,
      color: activeColor,
      fontSize: FONT_SIZES[activeSize],
      withBackground: true,
    });
    rebuildCommittedDisplay();
  }
}

function openFloatingTextAt(e: PointerEvent): void {
  const rect = canvasStack.getBoundingClientRect();
  const viewPt = pointerEventToViewCoords(e);
  pendingTextSourcePoint = viewPointToSource(viewPt.x, viewPt.y, getEffectiveCrop());

  const localX = Math.max(8, Math.min(rect.width - 210, e.clientX - rect.left));
  const localY = Math.max(8, e.clientY - rect.top - 14);

  floatingTextInput.style.left = `${localX}px`;
  floatingTextInput.style.top = `${localY}px`;
  floatingTextInput.style.color = activeColor;
  floatingTextInput.placeholder = t(lang, 'editorTextPlaceholder');
  floatingTextInput.value = '';
  floatingTextInput.classList.remove('hidden');
  floatingTextInput.focus({ preventScroll: true });
}

function setActiveTool(tool: EditorTool): void {
  closeFloatingText(true);
  if (tool !== 'crop' && draftCrop) {
    draftCrop = null;
    paintDisplayFrame();
  }
  activeTool = tool;
  // Auto-select yellow when user picks Highlight if current color is dark
  if (tool === 'highlight' && activeColor === '#0f172a') {
    setActiveColor('#facc15');
  }
  updateEditorControlsState();
}

function setActiveColor(color: string): void {
  activeColor = color;
  for (const sw of swatchButtons) {
    sw.classList.toggle('active', sw.dataset.color === color);
  }
  if (!floatingTextInput.classList.contains('hidden')) {
    floatingTextInput.style.color = color;
  }
}

function setActiveSize(size: SizePreset): void {
  activeSize = size;
  for (const btn of sizeButtons) {
    btn.classList.toggle('active', btn.dataset.size === size);
  }
}

function buildDraftFromDrag(startView: { x: number; y: number }, endView: { x: number; y: number }): void {
  if (!rawStitched) return;
  const effectiveCrop = getEffectiveCrop();
  const p1 = viewPointToSource(startView.x, startView.y, effectiveCrop);
  const p2 = viewPointToSource(endView.x, endView.y, effectiveCrop);

  if (activeTool === 'crop') {
    draftCrop = normalizeRect(p1.x, p1.y, p2.x, p2.y, rawStitched.width, rawStitched.height);
    draftAnnotation = null;
    return;
  }

  draftCrop = null;
  if (activeTool === 'pen') {
    if (draftAnnotation?.type !== 'pen') {
      draftAnnotation = {
        type: 'pen', id: 'draft', points: [p1], color: activeColor, strokeWidth: STROKE_SIZES[activeSize],
      };
    }
    const points = draftAnnotation.points;
    const last = points[points.length - 1];
    if (Math.hypot(p2.x - last.x, p2.y - last.y) >= 1) points.push(p2);
    return;
  }
  if (activeTool === 'arrow') {
    draftAnnotation = {
      id: 'draft',
      type: 'arrow',
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      color: activeColor,
      strokeWidth: STROKE_SIZES[activeSize],
    };
    return;
  }

  const box = normalizeRect(p1.x, p1.y, p2.x, p2.y, rawStitched.width, rawStitched.height);
  if (activeTool === 'redact') {
    draftAnnotation = { id: 'draft', type: 'redact', ...box };
  } else if (activeTool === 'blur') {
    draftAnnotation = {
      id: 'draft',
      type: 'blur',
      ...box,
      blockSize: BLUR_BLOCK_SIZES[activeSize],
    };
  } else if (activeTool === 'highlight') {
    draftAnnotation = {
      id: 'draft',
      type: 'highlight',
      ...box,
      color: activeColor,
      opacity: 0.45,
    };
  } else if (activeTool === 'rect' || activeTool === 'ellipse') {
    draftAnnotation = {
      id: 'draft',
      type: activeTool,
      ...box,
      color: activeColor,
      strokeWidth: STROKE_SIZES[activeSize],
    };
  }
}

async function generateCurrentPdf() {
  const active = getActiveCapture();
  if (!active || !captureRecord) {
    throw new Error('No stitched capture loaded.');
  }

  const rowProvider = active.createRowProvider();
  return buildPdfDocument(
    rowProvider,
    (slice) => active.encodeSlice(slice, 'jpeg', settings.jpegQuality),
    {
      title: captureRecord.title,
      url: captureRecord.url,
      capturedAtIso: captureRecord.capturedAtIso,
    },
    {
      paperSize: settings.paperSize,
      margins: settings.pdfMargins,
      smartPageSplitting: settings.smartPageSplitting,
      includeUrlAndDate: settings.includeUrlAndDate,
      includePageNumbers: settings.includePageNumbers,
    },
  );
}

async function handleDownloadPdf(): Promise<void> {
  if (!captureRecord || !getActiveCapture()) return;
  closeFloatingText(true);
  downloadPdfBtn.disabled = true;
  try {
    const result = await generateCurrentPdf();
    const filename = buildCaptureFilename(
      captureRecord.url,
      captureRecord.title,
      captureRecord.capturedAtIso,
      'pdf',
    );
    const pdfCopy = new Uint8Array(result.bytes.byteLength);
    pdfCopy.set(result.bytes);
    await triggerFileDownload(new Blob([pdfCopy.buffer], { type: 'application/pdf' }), filename);
  } catch (error) {
    reportPageError('export.pdf', error);
    showToast(t(lang, 'viewerExportFailed'));
  } finally {
    downloadPdfBtn.disabled = false;
  }
}

async function handleSendToPrintPilot(showModalOnFailure = true): Promise<void> {
  if (!captureRecord || !getActiveCapture() || sendPrintPilotBtn.disabled) return;
  closeFloatingText(true);
  if (draftCrop || isDragging) {
    showToast(t(lang, 'editorApplyCrop'));
    return;
  }
  const messages = handoffMessages(lang);
  const sendingRevision = revision;
  const changed = () => sendingRevision !== revision || isDragging || draftCrop !== null || pendingTextSourcePoint !== null;
  if (handedOffRevision === revision) {
    showToast(t(lang, 'viewerSentSuccess'), 'success');
    return;
  }
  if (attempts && (!showModalOnFailure || !window.confirm(messages.confirm))) return;
  sendPrintPilotBtn.disabled = true;
  sendPrintPilotBtn.setAttribute('aria-busy', 'true');
  labelIconButton(sendPrintPilotBtn, t(lang, 'viewerSendingPrintPilot'));

  try {
    const health = await checkPrintPilotHealth(settings.printPilotBridgeUrl);
    if (!health.connected) {
      if (showModalOnFailure) ppModal.classList.remove('hidden');
      return;
    }

    if (changed()) return;
    const result = await generateCurrentPdf();
    if (changed()) return;
    if (result.bytes.byteLength > MAX_PDF_BYTES) {
      notifyHandoff(attempts ? messages.stale + ' ' + messages.large : messages.large);
      return;
    }
    const filename = buildCaptureFilename(
      captureRecord.url,
      captureRecord.title,
      captureRecord.capturedAtIso,
      'pdf',
    );
    if (captureRecord.recent !== false) {
      const claimed = await handoffAttempts(captureRecord.id, attempts);
      if (claimed === null) {
        attempts = (await handoffAttempts(captureRecord.id)) ?? 1;
        notifyHandoff(messages.unknown);
        return;
      }
      attempts = claimed;
    } else {
      attempts++;
    }
    if (changed()) {
      notifyHandoff(messages.stale);
      return;
    }
    const response = await sendPdfToPrintPilot(
      {
        pdfBytes: result.bytes,
        filename,
        title: captureRecord.title,
        sourceUrl: captureRecord.url,
        capturedAtIso: captureRecord.capturedAtIso,
        paperSize: settings.paperSize,
        pageCount: result.pageCount,
      },
      settings.printPilotBridgeUrl,
    );

    ppModal.classList.add('hidden');
    if (response.ok) {
      handedOffRevision = sendingRevision;
      notifyHandoff(changed() ? messages.stale : '');
      if (!changed()) showToast(t(lang, 'viewerSentSuccess'), 'success');
    } else {
      const reason = response.errorCode === 'TOO_LARGE' ? messages.large :
        response.errorCode === 'REJECTED' ? t(lang, 'viewerExportFailed') : messages.unknown;
      notifyHandoff(attempts > 1 || changed() ? messages.stale + ' ' + reason : reason);
      reportPageError('bridge.compose', new Error());
    }
  } catch (error) {
    reportPageError('bridge.compose', error);
    showToast(t(lang, 'viewerExportFailed'));
  } finally {
    sendPrintPilotBtn.disabled = false;
    sendPrintPilotBtn.removeAttribute('aria-busy');
    labelIconButton(sendPrintPilotBtn, t(lang, 'viewerSendPrintPilot'));
  }
}

function labelIconButton(button: HTMLButtonElement, label: string): void {
  button.title = label;
  button.setAttribute('aria-label', label);
}

function applyTranslations(): void {
  applyDocumentLanguage(lang);
  editToggleBtn.textContent = t(lang, 'editorToggle');
  downloadPdfBtn.textContent = t(lang, 'viewerDownloadPdf');
  downloadPngBtn.textContent = t(lang, 'viewerDownloadPng');
  downloadJpgBtn.textContent = t(lang, 'viewerDownloadJpg');
  copyBtn.textContent = t(lang, 'viewerCopyImage');
  copyTextBtn.textContent = ocrMessages(lang).button;
  labelIconButton(sendPrintPilotBtn, t(lang, 'viewerSendPrintPilot'));
  smartSplitPill.textContent = t(lang, 'viewerSmartSplitBadge');
  zoomBtn.textContent = fitWidthMode ? t(lang, 'viewerZoomActual') : t(lang, 'viewerZoomFit');
  settingsBtn.textContent = t(lang, 'viewerSettings');
  deleteBtn.textContent = t(lang, 'viewerDelete');
  privacyNote.textContent = t(lang, 'viewerPrivacyNote');

  // Editor toolbar translations
  labelIconButton($('toolSelectBtn'), t(lang, 'editorToolSelect'));
  labelIconButton($('toolCropBtn'), t(lang, 'editorToolCrop'));
  labelIconButton($('toolBlurBtn'), t(lang, 'editorToolBlur'));
  labelIconButton($('toolRedactBtn'), t(lang, 'editorToolRedact'));
  labelIconButton($('toolHighlightBtn'), t(lang, 'editorToolHighlight'));
  labelIconButton($('toolArrowBtn'), t(lang, 'editorToolArrow'));
  labelIconButton($('toolPenBtn'), t(lang, 'editorToolPen'));
  labelIconButton($('toolEllipseBtn'), t(lang, 'editorToolEllipse'));
  labelIconButton($('toolRectBtn'), t(lang, 'editorToolRect'));
  labelIconButton($('toolTextBtn'), t(lang, 'editorToolText'));
  labelIconButton($('toolStepBtn'), t(lang, 'editorToolStep'));
  floatingTextInput.setAttribute('aria-label', t(lang, 'editorToolText'));
  applyCropBtn.textContent = t(lang, 'editorApplyCrop');
  cancelCropBtn.textContent = t(lang, 'editorCancelCrop');
  clearCropBtn.textContent = t(lang, 'editorClearCrop');
  undoBtn.textContent = t(lang, 'editorUndo');
  redoBtn.textContent = t(lang, 'editorRedo');
  resetEditsBtn.textContent = t(lang, 'editorResetAll');
  $('sizeSBtn').textContent = t(lang, 'editorSizeS');
  $('sizeMBtn').textContent = t(lang, 'editorSizeM');
  $('sizeLBtn').textContent = t(lang, 'editorSizeL');

  macHintLink.href = PRINTPILOT_PRODUCT_URL;
  macHintLink.textContent = t(lang, 'viewerMacHint');

  const onWindows = isWindowsPlatform();
  sendPrintPilotBtn.classList.toggle('hidden', !onWindows);
  macHintLink.classList.toggle('hidden', onWindows);

  modalTitle.textContent = t(lang, 'modalNotRunningTitle');
  modalBody.textContent = t(lang, 'modalNotRunningBody');
  modalNote.textContent = t(lang, 'modalNotRunningAlreadyInstalled');
  modalDownloadAppBtn.href = PRINTPILOT_PRODUCT_URL;
  modalDownloadAppBtn.textContent = t(lang, 'modalDownloadPrintPilot');
  modalRetryBtn.textContent = t(lang, 'modalRetrySend');
  modalPdfFallbackBtn.textContent = t(lang, 'modalDownloadPdfInstead');
  modalReportProblemLink.textContent = t(lang, 'reportProblem');
  modalCloseBtn.textContent = t(lang, 'modalClose');

  populatePaperSizes();
  updateEditorControlsState();
}

function bindEvents(): void {
  const toolbar = document.querySelector<HTMLElement>('.toolbar')!;
  new ResizeObserver(() => {
    editorBar.style.setProperty('--toolbar-height', toolbar.offsetHeight + 'px');
  }).observe(toolbar);

  editToggleBtn.addEventListener('click', () => {
    editorOpen = !editorOpen;
    editorBar.classList.toggle('hidden', !editorOpen);
    if (!editorOpen) {
      setActiveTool('none');
    } else if (activeTool === 'none') {
      setActiveTool('redact');
    }
    updateEditorControlsState();
  });

  trimSidesBtn.addEventListener('click', () => {
    detectTrim();
    if (!detectedTrimCrop) {
      updateEditorControlsState();
      return;
    }
    trimApplied = !trimApplied;
    rebuildCommittedDisplay();
  });

  for (const btn of toolButtons) {
    btn.addEventListener('click', () => {
      setActiveTool((btn.dataset.tool as EditorTool) || 'none');
    });
  }

  for (const sw of swatchButtons) {
    sw.addEventListener('click', () => {
      if (sw.dataset.color) setActiveColor(sw.dataset.color);
    });
  }

  for (const btn of sizeButtons) {
    btn.addEventListener('click', () => {
      if (btn.dataset.size) setActiveSize(btn.dataset.size as SizePreset);
    });
  }

  applyCropBtn.addEventListener('click', () => {
    if (!draftCrop || !rawStitched) return;
    const clamped = clampCropRect(draftCrop, rawStitched.width, rawStitched.height);
    draftCrop = null;
    if (clamped) {
      history.setCrop(clamped);
    }
    rebuildCommittedDisplay();
  });

  cancelCropBtn.addEventListener('click', () => {
    draftCrop = null;
    paintDisplayFrame();
    updateEditorControlsState();
  });

  clearCropBtn.addEventListener('click', () => {
    history.setCrop(null);
    rebuildCommittedDisplay();
  });

  undoBtn.addEventListener('click', () => {
    closeFloatingText(false);
    draftCrop = null;
    draftAnnotation = null;
    history.undo();
    rebuildCommittedDisplay();
  });

  redoBtn.addEventListener('click', () => {
    closeFloatingText(false);
    draftCrop = null;
    draftAnnotation = null;
    history.redo();
    rebuildCommittedDisplay();
  });

  resetEditsBtn.addEventListener('click', () => {
    closeFloatingText(false);
    draftCrop = null;
    draftAnnotation = null;
    history.resetAll();
    rebuildCommittedDisplay();
  });

  // Canvas pointer interactions
  canvasStack.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || !editorOpen || activeTool === 'none' || e.button !== 0) return;
    if (!getActiveCapture()) return;

    if (activeTool === 'text') {
      // Keep the pointer's default focus change from blurring the new input.
      e.preventDefault();
      closeFloatingText(true);
      openFloatingTextAt(e);
      return;
    }

    closeFloatingText(true);
    if (activeTool === 'step') {
      const point = pointerEventToViewCoords(e);
      history.addAnnotation({
        type: 'step',
        id: generateAnnotationId(),
        ...viewPointToSource(point.x, point.y, getEffectiveCrop()),
        number: history.state.annotations.filter((annotation) => annotation.type === 'step').length + 1,
        color: activeColor,
        fontSize: FONT_SIZES[activeSize],
      });
      rebuildCommittedDisplay();
      return;
    }
    isDragging = true;
    dragStartView = pointerEventToViewCoords(e);
    canvasStack.setPointerCapture(e.pointerId);
  });

  canvasStack.addEventListener('pointermove', (e) => {
    if (!isDragging || !e.isPrimary) return;
    const currentView = pointerEventToViewCoords(e);
    buildDraftFromDrag(dragStartView, currentView);
    scheduleDisplayRepaint();
  });

  const finishDrag = (e: PointerEvent) => {
    if (!isDragging || !e.isPrimary) return;
    isDragging = false;
    if (canvasStack.hasPointerCapture(e.pointerId)) {
      canvasStack.releasePointerCapture(e.pointerId);
    }

    const endView = pointerEventToViewCoords(e);
    buildDraftFromDrag(dragStartView, endView);

    if (activeTool === 'crop') {
      if (draftCrop && (draftCrop.width < 16 || draftCrop.height < 16)) {
        draftCrop = null;
      }
      paintDisplayFrame();
      updateEditorControlsState();
      return;
    }

    if (draftAnnotation) {
      const ann = draftAnnotation;
      draftAnnotation = null;

      const isLargeEnough =
        ann.type === 'pen' ? ann.points.length > 1 : ann.type === 'arrow'
          ? Math.hypot(ann.x2 - ann.x1, ann.y2 - ann.y1) >= 10
          : ann.type === 'text' || ann.type === 'step'
            ? true
            : ann.width >= 6 && ann.height >= 6;

      if (isLargeEnough) {
        history.addAnnotation({ ...ann, id: generateAnnotationId() });
        rebuildCommittedDisplay();
      } else {
        paintDisplayFrame();
      }
    }
  };

  canvasStack.addEventListener('pointerup', finishDrag);
  canvasStack.addEventListener('pointercancel', finishDrag);

  // Floating text input events
  floatingTextInput.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      closeFloatingText(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeFloatingText(false);
    }
  });

  floatingTextInput.addEventListener('blur', () => {
    closeFloatingText(true);
  });

  // Global keyboard shortcuts (Undo / Redo / Escape)
  window.addEventListener('keydown', (e) => {
    if (!floatingTextInput.classList.contains('hidden')) return;

    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      if (history.canUndo) {
        e.preventDefault();
        history.undo();
        rebuildCommittedDisplay();
      }
    } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
      if (history.canRedo) {
        e.preventDefault();
        history.redo();
        rebuildCommittedDisplay();
      }
    } else if (e.key === 'Escape') {
      if (draftCrop) {
        draftCrop = null;
        paintDisplayFrame();
        updateEditorControlsState();
      } else if (activeTool !== 'none') {
        setActiveTool('none');
      }
    }
  });

  paperSizeSelect.addEventListener('change', async () => {
    contentChanged();
    settings.paperSize = paperSizeSelect.value as PaperSizeId;
    await saveSettings({ paperSize: settings.paperSize });
    updateMetadataBadges();
  });

  downloadPdfBtn.addEventListener('click', () => {
    void handleDownloadPdf();
  });

  downloadPngBtn.addEventListener('click', async () => {
    const active = getActiveCapture();
    if (!active || !captureRecord) return;
    closeFloatingText(true);
    downloadPngBtn.disabled = true;
    try {
      const blob = await active.exportFullImageBlob('png');
      const filename = buildCaptureFilename(
        captureRecord.url,
        captureRecord.title,
        captureRecord.capturedAtIso,
        'png',
      );
      await triggerFileDownload(blob, filename);
    } catch (error) {
      reportPageError('export.image', error);
      showToast(t(lang, 'viewerExportFailed'));
    } finally {
      downloadPngBtn.disabled = false;
    }
  });

  downloadJpgBtn.addEventListener('click', async () => {
    const active = getActiveCapture();
    if (!active || !captureRecord) return;
    closeFloatingText(true);
    downloadJpgBtn.disabled = true;
    try {
      const blob = await active.exportFullImageBlob('jpeg', settings.jpegQuality);
      const filename = buildCaptureFilename(
        captureRecord.url,
        captureRecord.title,
        captureRecord.capturedAtIso,
        'jpg',
      );
      await triggerFileDownload(blob, filename);
    } catch (error) {
      reportPageError('export.image', error);
      showToast(t(lang, 'viewerExportFailed'));
    } finally {
      downloadJpgBtn.disabled = false;
    }
  });

  copyBtn.addEventListener('click', async () => {
    const active = getActiveCapture();
    if (!active) return;
    closeFloatingText(true);
    copyBtn.disabled = true;
    try {
      const maxPixels = settings.fitClipboardToGoogleDocs ? GOOGLE_DOCS_MAX_PIXELS : undefined;
      const scaled = computeScaledDimensions(active.width, active.height, { maxPixels });
      const blob = await active.exportFullImageBlob('png', undefined, { maxPixels });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast(
        scaled.resized ? t(lang, 'viewerCopiedResized') : t(lang, 'viewerCopied'),
        'success',
      );
    } catch (error) {
      reportPageError('export.clipboard', error);
      showToast('Clipboard copy failed.');
    } finally {
      copyBtn.disabled = false;
    }
  });

  copyTextBtn.addEventListener('click', () => {
    closeFloatingText(true);
    if (draftCrop) {
      showToast(t(lang, 'editorApplyCrop'));
      return;
    }
    const active = getActiveCapture();
    if (active) void openOcrDialog(active, captureRecord?.pageLanguage);
  });

  sendPrintPilotBtn.addEventListener('click', () => {
    void handleSendToPrintPilot(true);
  });

  zoomBtn.addEventListener('click', () => {
    fitWidthMode = !fitWidthMode;
    canvasStack.classList.toggle('fit-width', fitWidthMode);
    canvasStack.classList.toggle('actual-size', !fitWidthMode);
    zoomBtn.textContent = fitWidthMode ? t(lang, 'viewerZoomActual') : t(lang, 'viewerZoomFit');
  });

  settingsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  deleteBtn.addEventListener('click', async () => {
    if (captureRecord) {
      await deleteCaptureRecord(captureRecord.id);
    }
    window.close();
  });

  modalRetryBtn.addEventListener('click', () => {
    void handleSendToPrintPilot(true);
  });

  modalPdfFallbackBtn.addEventListener('click', () => {
    ppModal.classList.add('hidden');
    void handleDownloadPdf();
  });

  modalCloseBtn.addEventListener('click', () => {
    ppModal.classList.add('hidden');
  });

  ppModal.addEventListener('click', (e) => {
    if (e.target === ppModal) {
      ppModal.classList.add('hidden');
    }
  });
}

async function init(): Promise<void> {
  settings = await loadSettings();
  lang = resolveLanguage(settings.language);
  applyTranslations();
  bindEvents();
  setupOcrDialog(lang);

  emptyState.textContent = t(lang, 'viewerLoading');

  const params = new URLSearchParams(window.location.search);
  const captureId = params.get('id');
  if (!captureId) {
    emptyState.textContent = t(lang, 'viewerNotFound');
    return;
  }

  captureRecord = await getCaptureRecord(captureId);
  if (!captureRecord) {
    emptyState.textContent = t(lang, 'viewerNotFound');
    return;
  }

  pageTitleEl.textContent = captureRecord.title || captureRecord.url;
  document.title = `${captureRecord.title || 'Capture'} — ${t(lang, 'appName')}`;

  if (captureRecord.recent === false) {
    // Once this private viewer owns the pixels, retain no disk history.
    await deleteCaptureRecord(captureId);
  } else {
    attempts = (await handoffAttempts(captureId)) ?? 1;
  }
  rawStitched = await stitchCaptureRecord(captureRecord);
  captureRecord.tiles = [];
  if (rawStitched.resized) {
    resizeNotice.textContent = handoffMessages(lang).scaled;
    resizeNotice.classList.remove('hidden');
  }
  if (settings.trimSideMargins && (captureRecord.mode ?? 'full') === 'full') detectTrim();
  trimApplied = Boolean(detectedTrimCrop);

  emptyState.classList.add('hidden');
  canvasContainer.classList.remove('hidden');

  rebuildCommittedDisplay();

  if (params.get('copyText') === '1') {
    // Keep a reload from reading and copying again.
    params.delete('copyText');
    window.history.replaceState(null, '', `?${params}`);
    void openOcrDialog(getActiveCapture()!, captureRecord.pageLanguage);
    return;
  }

  if (captureRecord.partialPageHeightCss !== undefined) {
    captureNotice.textContent = t(lang, 'viewerPartialCapture', {
      captured: Math.round(captureRecord.totalHeightCss),
      total: Math.round(captureRecord.partialPageHeightCss),
    });
    captureNotice.classList.remove('hidden');
    return;
  }

  if (params.get('downloadFailed') === '1') {
    captureNotice.textContent = t(lang, 'viewerAutoDownloadFailed');
    captureNotice.classList.remove('hidden');
    return;
  }

  if (attempts) {
    notifyHandoff(handoffMessages(lang).unknown);
    return;
  }
  if (!params.has('recent') && settings.autoSendToPrintPilot && isWindowsPlatform()) {
    void handleSendToPrintPilot(false);
  }
}

observePageErrors('viewer');
void init();
