declare module 'tesseract.js/dist/tesseract.esm.min.js' {
  interface OcrWorker {
    recognize(image: Blob): Promise<{ data: { text: string; confidence: number } }>;
    setParameters(parameters: { tessedit_pageseg_mode: string }): Promise<unknown>;
    terminate(): Promise<unknown>;
  }
  const Tesseract: {
    createWorker(
      langs: Array<{ code: string; data: Uint8Array }>,
      oem: number,
      options: {
        workerPath: string;
        corePath: string;
        workerBlobURL: boolean;
        cacheMethod: 'none';
        errorHandler: (error: unknown) => void;
        logger: (message: { status: string; progress: number }) => void;
      },
    ): Promise<OcrWorker>;
  };
  export default Tesseract;
}
