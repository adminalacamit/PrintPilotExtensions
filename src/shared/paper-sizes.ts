export type PaperSizeId =
  | 'a4-portrait'
  | 'a4-landscape'
  | 'letter-portrait'
  | 'letter-landscape'
  | 'legal-portrait'
  | 'legal-landscape'
  | 'a3-portrait'
  | 'a3-landscape'
  | 'a5-portrait'
  | 'a5-landscape'
  | 'b5-portrait'
  | 'b5-landscape'
  | 'tabloid-portrait'
  | 'tabloid-landscape'
  | 'executive-portrait'
  | 'executive-landscape'
  | 'full-image';

export type PdfMarginPreset = 'none' | 'small' | 'normal';

export interface PaperSizeSpec {
  id: PaperSizeId;
  labelEn: string;
  labelTr: string;
  dimensionsLabel: string;
  /** Width in PostScript points (1 in = 72 pt), null for full-image continuous PDF */
  widthPt: number | null;
  /** Height in PostScript points (1 in = 72 pt), null for full-image continuous PDF */
  heightPt: number | null;
  group: 'common' | 'iso' | 'us' | 'continuous';
}

const MM_TO_PT = 72 / 25.4;
const IN_TO_PT = 72;

function mm(value: number): number {
  return Number((value * MM_TO_PT).toFixed(2));
}

function inch(value: number): number {
  return Number((value * IN_TO_PT).toFixed(2));
}

export const PAPER_SIZES: readonly PaperSizeSpec[] = [
  // Most common worldwide
  {
    id: 'a4-portrait',
    labelEn: 'A4 portrait',
    labelTr: 'A4 dikey',
    dimensionsLabel: '210 × 297 mm',
    widthPt: mm(210),
    heightPt: mm(297),
    group: 'common',
  },
  {
    id: 'a4-landscape',
    labelEn: 'A4 landscape',
    labelTr: 'A4 yatay',
    dimensionsLabel: '297 × 210 mm',
    widthPt: mm(297),
    heightPt: mm(210),
    group: 'common',
  },
  {
    id: 'letter-portrait',
    labelEn: 'US Letter portrait',
    labelTr: 'US Letter dikey',
    dimensionsLabel: '8.5 × 11 in',
    widthPt: inch(8.5),
    heightPt: inch(11),
    group: 'common',
  },
  {
    id: 'letter-landscape',
    labelEn: 'US Letter landscape',
    labelTr: 'US Letter yatay',
    dimensionsLabel: '11 × 8.5 in',
    widthPt: inch(11),
    heightPt: inch(8.5),
    group: 'common',
  },
  {
    id: 'legal-portrait',
    labelEn: 'US Legal portrait',
    labelTr: 'US Legal dikey',
    dimensionsLabel: '8.5 × 14 in',
    widthPt: inch(8.5),
    heightPt: inch(14),
    group: 'common',
  },
  {
    id: 'legal-landscape',
    labelEn: 'US Legal landscape',
    labelTr: 'US Legal yatay',
    dimensionsLabel: '14 × 8.5 in',
    widthPt: inch(14),
    heightPt: inch(8.5),
    group: 'common',
  },
  // Additional widely used ISO sizes
  {
    id: 'a3-portrait',
    labelEn: 'A3 portrait',
    labelTr: 'A3 dikey',
    dimensionsLabel: '297 × 420 mm',
    widthPt: mm(297),
    heightPt: mm(420),
    group: 'iso',
  },
  {
    id: 'a3-landscape',
    labelEn: 'A3 landscape',
    labelTr: 'A3 yatay',
    dimensionsLabel: '420 × 297 mm',
    widthPt: mm(420),
    heightPt: mm(297),
    group: 'iso',
  },
  {
    id: 'a5-portrait',
    labelEn: 'A5 portrait',
    labelTr: 'A5 dikey',
    dimensionsLabel: '148 × 210 mm',
    widthPt: mm(148),
    heightPt: mm(210),
    group: 'iso',
  },
  {
    id: 'a5-landscape',
    labelEn: 'A5 landscape',
    labelTr: 'A5 yatay',
    dimensionsLabel: '210 × 148 mm',
    widthPt: mm(210),
    heightPt: mm(148),
    group: 'iso',
  },
  {
    id: 'b5-portrait',
    labelEn: 'B5 portrait',
    labelTr: 'B5 dikey',
    dimensionsLabel: '176 × 250 mm',
    widthPt: mm(176),
    heightPt: mm(250),
    group: 'iso',
  },
  {
    id: 'b5-landscape',
    labelEn: 'B5 landscape',
    labelTr: 'B5 yatay',
    dimensionsLabel: '250 × 176 mm',
    widthPt: mm(250),
    heightPt: mm(176),
    group: 'iso',
  },
  // Additional widely used US / North American sizes
  {
    id: 'tabloid-portrait',
    labelEn: 'Tabloid portrait',
    labelTr: 'Tabloid dikey',
    dimensionsLabel: '11 × 17 in',
    widthPt: inch(11),
    heightPt: inch(17),
    group: 'us',
  },
  {
    id: 'tabloid-landscape',
    labelEn: 'Ledger / Tabloid landscape',
    labelTr: 'Ledger / Tabloid yatay',
    dimensionsLabel: '17 × 11 in',
    widthPt: inch(17),
    heightPt: inch(11),
    group: 'us',
  },
  {
    id: 'executive-portrait',
    labelEn: 'Executive portrait',
    labelTr: 'Executive dikey',
    dimensionsLabel: '7.25 × 10.5 in',
    widthPt: inch(7.25),
    heightPt: inch(10.5),
    group: 'us',
  },
  {
    id: 'executive-landscape',
    labelEn: 'Executive landscape',
    labelTr: 'Executive yatay',
    dimensionsLabel: '10.5 × 7.25 in',
    widthPt: inch(10.5),
    heightPt: inch(7.25),
    group: 'us',
  },
  // Continuous single-page PDF
  {
    id: 'full-image',
    labelEn: 'Full image (single page)',
    labelTr: 'Tam görsel (tek sayfa)',
    dimensionsLabel: 'Auto',
    widthPt: null,
    heightPt: null,
    group: 'continuous',
  },
] as const;

export const PAPER_SIZE_MAP: ReadonlyMap<PaperSizeId, PaperSizeSpec> = new Map(
  PAPER_SIZES.map((spec) => [spec.id, spec]),
);

export function getPaperSizeSpec(id: PaperSizeId): PaperSizeSpec {
  return PAPER_SIZE_MAP.get(id) ?? PAPER_SIZES[0];
}

export function getMarginPt(preset: PdfMarginPreset): number {
  switch (preset) {
    case 'none':
      return 0;
    case 'small':
      return 18; // 0.25 in (~6.35 mm)
    case 'normal':
      return 36; // 0.5 in (~12.7 mm)
  }
}
