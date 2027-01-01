export interface CaptureTile {
  /** Scroll offset Y in CSS pixels where this tile was captured */
  scrollY: number;
  /** Scroll offset X in CSS pixels */
  scrollX: number;
  /** Data URL (PNG) returned by chrome.tabs.captureVisibleTab */
  dataUrl: string;
}

export interface FrameClipRect {
  leftCss: number;
  topCss: number;
  widthCss: number;
  heightCss: number;
  outerViewportWidthCss: number;
  outerViewportHeightCss: number;
}

export interface CaptureRecord {
  id: string;
  /** Older records without a mode are full-page captures. */
  mode?: CaptureMode;
  recent?: boolean;
  url: string;
  title: string;
  capturedAtIso: string;
  /** Language the browser detected on the page. A first guess for text recognition. */
  pageLanguage?: string;
  totalWidthCss: number;
  totalHeightCss: number;
  /** Measured page height when a capture stops before reaching the end. */
  partialPageHeightCss?: number;
  viewportWidthCss: number;
  viewportHeightCss: number;
  devicePixelRatio: number;
  tiles: CaptureTile[];
  /** Present when capture scrolled an inner iframe/frameset rather than the top document */
  frameClip?: FrameClipRect;
}

export type CapturePhase = 'idle' | 'preparing' | 'capturing' | 'saving' | 'done' | 'error' | 'cancelled';
export type CaptureMode = 'full' | 'visible' | 'region' | 'element';

export interface CaptureProgress {
  phase: CapturePhase;
  current: number;
  total: number;
  remainingSeconds?: number;
  error?: string;
  captureId?: string;
  partialHeightCss?: { captured: number; total: number };
  autoDownloaded?: boolean;
  downloadedFilename?: string;
  autoSentPdf?: boolean;
  pdfUrl?: string;
  pdfDownloadable?: boolean;
}

export type BackgroundMessage =
  | { type: 'START_CAPTURE'; tabId: number; mode: CaptureMode; delaySeconds?: number; copyText?: boolean }
  | { type: 'CANCEL_CAPTURE' }
  | { type: 'GET_CAPTURE_PROGRESS' }
  | { type: 'REPORT_APP_ERROR'; diagnostic: unknown }
  | { type: 'SEND_ORIGINAL_PDF_TO_PRINTPILOT'; tabId: number; pdfUrl: string };

export type OffscreenMessage = {
  type: 'OFFSCREEN_EXPORT_CAPTURE';
  captureId: string;
};

export type ProgressBroadcast = {
  type: 'CAPTURE_PROGRESS';
  progress: CaptureProgress;
};
