import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getMarginPt, getPaperSizeSpec, type PaperSizeId, type PdfMarginPreset } from './paper-sizes';
import { computePageSlices, type PageSlice, type PixelRowProvider } from './smart-split';

const MAX_PDF_IMAGE_HEIGHT_PX = 8192;
const MAX_PDF_IMAGE_PIXELS = 16_000_000;

export interface EncodedSlice {
  bytes: Uint8Array;
  format: 'png' | 'jpeg';
  width: number;
  height: number;
}

export interface PdfBuildMetadata {
  title: string;
  url: string;
  capturedAtIso: string;
}

export interface PdfBuildOptions {
  paperSize: PaperSizeId;
  margins: PdfMarginPreset;
  smartPageSplitting: boolean;
  includeUrlAndDate: boolean;
  includePageNumbers: boolean;
}

export interface PdfBuildResult {
  bytes: Uint8Array;
  pageCount: number;
  slices: PageSlice[];
}

export type SliceEncoder = (slice: PageSlice) => Promise<EncodedSlice>;

/**
 * Sanitizes text to WinAnsi-safe ASCII for built-in PDF StandardFonts (Helvetica)
 * so accented/non-Latin page titles or URLs never throw an encoding error.
 */
export function toWinAnsiSafeText(text: string): string {
  const turkishMap: Record<string, string> = {
    'ğ': 'g', 'Ğ': 'G',
    'ş': 's', 'Ş': 'S',
    'ı': 'i', 'İ': 'I',
    'ç': 'c', 'Ç': 'C',
    'ö': 'o', 'Ö': 'O',
    'ü': 'u', 'Ü': 'U',
  };

  let normalized = text.replace(/[ğĞşŞıİçÇöÖüÜ]/g, (ch) => turkishMap[ch] ?? ch);
  normalized = normalized.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  // Keep printable ASCII 0x20..0x7E
  return normalized.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function formatCaptureTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function truncateToFit(
  text: string,
  maxWidthPt: number,
  measureWidth: (str: string) => number,
): string {
  if (measureWidth(text) <= maxWidthPt) return text;
  const ellipsis = '...';
  let end = text.length;
  while (end > 4 && measureWidth(text.slice(0, end) + ellipsis) > maxWidthPt) {
    end -= Math.max(1, Math.floor((end - 4) / 4));
  }
  while (end > 1 && measureWidth(text.slice(0, end) + ellipsis) > maxWidthPt) {
    end--;
  }
  return text.slice(0, Math.max(1, end)) + ellipsis;
}

/**
 * Estimates page count and slice geometry for the given image dimensions and PDF options.
 */
export function calculatePdfGeometry(
  imageWidth: number,
  imageHeight: number,
  options: PdfBuildOptions,
): {
  isFullImage: boolean;
  pageWidthPt: number;
  pageHeightPt: number;
  marginPt: number;
  headerHeightPt: number;
  footerHeightPt: number;
  contentWidthPt: number;
  contentHeightPt: number;
  maxSliceHeightPx: number;
} {
  const spec = getPaperSizeSpec(options.paperSize);
  const marginPt = getMarginPt(options.margins);
  const headerHeightPt = options.includeUrlAndDate ? 18 : 0;

  if (spec.widthPt === null || spec.heightPt === null) {
    // Full-image continuous PDF: scale width to 595.28pt (A4 width) for readable 100% zoom,
    // keeping height proportional to the entire screenshot.
    const targetContentWidthPt = 595.28 - marginPt * 2;
    const scale = targetContentWidthPt / Math.max(1, imageWidth);
    const contentHeightPt = Math.max(1, imageHeight * scale);
    const footerHeightPt = 0;
    const pageWidthPt = targetContentWidthPt + marginPt * 2;
    // PDF 1.7 standard max page dimension is 14,400 pt (200 in)
    const rawPageHeightPt = contentHeightPt + marginPt * 2 + headerHeightPt + footerHeightPt;
    const clampedPageHeightPt = Math.min(14400, Math.max(72, rawPageHeightPt));
    const adjustedContentHeightPt = Math.max(
      1,
      clampedPageHeightPt - marginPt * 2 - headerHeightPt - footerHeightPt,
    );

    return {
      isFullImage: true,
      pageWidthPt,
      pageHeightPt: clampedPageHeightPt,
      marginPt,
      headerHeightPt,
      footerHeightPt,
      contentWidthPt: targetContentWidthPt,
      contentHeightPt: adjustedContentHeightPt,
      maxSliceHeightPx: imageHeight,
    };
  }

  const footerHeightPt = options.includePageNumbers ? 16 : 0;
  const contentWidthPt = Math.max(36, spec.widthPt - marginPt * 2);
  const contentHeightPt = Math.max(
    36,
    spec.heightPt - marginPt * 2 - headerHeightPt - footerHeightPt,
  );
  const maxSliceHeightPx = Math.max(
    1,
    Math.floor(imageWidth * (contentHeightPt / contentWidthPt)),
  );

  return {
    isFullImage: false,
    pageWidthPt: spec.widthPt,
    pageHeightPt: spec.heightPt,
    marginPt,
    headerHeightPt,
    footerHeightPt,
    contentWidthPt,
    contentHeightPt,
    maxSliceHeightPx,
  };
}

/**
 * Generates a PDF document from a stitched full-page capture using pdf-lib.
 */
export async function buildPdfDocument(
  rowProvider: PixelRowProvider,
  encodeSlice: SliceEncoder,
  metadata: PdfBuildMetadata,
  options: PdfBuildOptions,
): Promise<PdfBuildResult> {
  const geom = calculatePdfGeometry(rowProvider.width, rowProvider.height, options);

  const slices: PageSlice[] = geom.isFullImage
    ? [{ startY: 0, height: rowProvider.height }]
    : computePageSlices(rowProvider, {
        maxSliceHeight: geom.maxSliceHeightPx,
        smartSplitting: options.smartPageSplitting,
      });

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toWinAnsiSafeText(metadata.title || 'Captured Web Page'));
  pdfDoc.setSubject(toWinAnsiSafeText(metadata.url));
  pdfDoc.setCreator('PrintPilot Full Page Capture (Open Source)');
  pdfDoc.setProducer('PrintPilot Extensions / pdf-lib');

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const totalPages = slices.length;
  const safeUrl = toWinAnsiSafeText(metadata.url);
  const dateLabel = formatCaptureTimestamp(metadata.capturedAtIso);
  const maxBandHeight = Math.max(1, Math.min(
    MAX_PDF_IMAGE_HEIGHT_PX,
    Math.floor(MAX_PDF_IMAGE_PIXELS / rowProvider.width),
  ));

  for (let i = 0; i < slices.length; i++) {
    const slice = slices[i];
    const page = pdfDoc.addPage([geom.pageWidthPt, geom.pageHeightPt]);

    // Scale every band on this page together to preserve the original proportions.
    const widthScale = geom.contentWidthPt / rowProvider.width;
    const heightScale = geom.contentHeightPt / slice.height;
    const drawScale = Math.min(widthScale, heightScale);

    const drawWidth = rowProvider.width * drawScale;

    // Align image to top of content box (centered horizontally if narrower)
    const drawX = geom.marginPt + (geom.contentWidthPt - drawWidth) / 2;
    const contentTopY = geom.pageHeightPt - geom.marginPt - geom.headerHeightPt;
    for (let offset = 0; offset < slice.height; offset += maxBandHeight) {
      const height = Math.min(maxBandHeight, slice.height - offset);
      const encoded = await encodeSlice({ startY: slice.startY + offset, height });
      const embeddedImage = encoded.format === 'png'
        ? await pdfDoc.embedPng(encoded.bytes)
        : await pdfDoc.embedJpg(encoded.bytes);
      page.drawImage(embeddedImage, {
        x: drawX,
        y: contentTopY - (offset + height) * drawScale,
        width: drawWidth,
        height: height * drawScale,
      });
    }

    // Optional URL + Date/Time header (Free!)
    if (options.includeUrlAndDate) {
      const fontSize = 8;
      const headerY = geom.pageHeightPt - Math.max(12, geom.marginPt * 0.65) - 4;
      const dateWidth = font.widthOfTextAtSize(dateLabel, fontSize);
      const maxUrlWidth = Math.max(40, geom.contentWidthPt - dateWidth - 16);
      const fittedUrl = truncateToFit(safeUrl, maxUrlWidth, (s) =>
        font.widthOfTextAtSize(s, fontSize),
      );

      page.drawText(fittedUrl, {
        x: geom.marginPt,
        y: headerY,
        size: fontSize,
        font,
        color: rgb(0.35, 0.39, 0.46),
      });

      page.drawText(dateLabel, {
        x: geom.pageWidthPt - geom.marginPt - dateWidth,
        y: headerY,
        size: fontSize,
        font,
        color: rgb(0.35, 0.39, 0.46),
      });
    }

    // Optional Page Numbers footer (for multi-page documents)
    if (options.includePageNumbers && !geom.isFullImage && totalPages > 1) {
      const fontSize = 8;
      const pageLabel = `${i + 1} / ${totalPages}`;
      const labelWidth = font.widthOfTextAtSize(pageLabel, fontSize);
      const footerY = Math.max(8, geom.marginPt * 0.45);

      page.drawText(pageLabel, {
        x: (geom.pageWidthPt - labelWidth) / 2,
        y: footerY,
        size: fontSize,
        font,
        color: rgb(0.42, 0.45, 0.52),
      });
    }
  }

  const bytes = await pdfDoc.save();
  return {
    bytes,
    pageCount: totalPages,
    slices,
  };
}
