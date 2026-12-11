export interface CaptureTile {
  /** Scroll offset Y in CSS pixels where this tile was captured */
  scrollY: number;
  /** Scroll offset X in CSS pixels */
  scrollX: number;
  /** Data URL (PNG) returned by chrome.tabs.captureVisibleTab */
  dataUrl: string;
}

export interface CaptureRecord {
  id: string;
  url: string;
  title: string;
  capturedAtIso: string;
  totalWidthCss: number;
  totalHeightCss: number;
  viewportWidthCss: number;
  viewportHeightCss: number;
  devicePixelRatio: number;
  tiles: CaptureTile[];
}

export type CapturePhase = 'idle' | 'preparing' | 'capturing' | 'saving' | 'done' | 'error' | 'cancelled';

export interface CaptureProgress {
  phase: CapturePhase;
  current: number;
  total: number;
  error?: string;
  captureId?: string;
}

export type BackgroundMessage =
  | { type: 'START_CAPTURE'; tabId: number }
  | { type: 'CANCEL_CAPTURE' }
  | { type: 'GET_CAPTURE_PROGRESS' };

export type ProgressBroadcast = {
  type: 'CAPTURE_PROGRESS';
  progress: CaptureProgress;
};
