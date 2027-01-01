import type { ResolvedLanguage } from './i18n';

export interface OcrLanguage {
  code: ResolvedLanguage;
  /** Tesseract model name */
  model: string;
  bytes: number;
  sha256: string;
}

/** English ships in the package. The other models are downloaded once, on first use, and checked against sha256. */
export const OCR_LANGUAGES: readonly OcrLanguage[] = [
  { code: 'en', model: 'eng', bytes: 2952873, sha256: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91' },
  { code: 'de', model: 'deu', bytes: 1333102, sha256: '306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b' },
  { code: 'fr', model: 'fra', bytes: 707406, sha256: 'd611139672b3752c7097e671e4a1d9209dfd37f2aeb081ef6487fba3351e9255' },
  { code: 'es', model: 'spa', bytes: 2100190, sha256: '40be52f97b5d4eb7460073dc1f94cd546b27150333c0bf854ed7e7132db6bceb' },
  { code: 'pt_BR', model: 'por', bytes: 1392239, sha256: 'dacebc1386ddaaf8389f81094236cca0d690897cde693d48cbdaa881c86e2b4c' },
  { code: 'it', model: 'ita', bytes: 1660998, sha256: 'f702fcfad297ce028ede3626d1467b67939f23ff23595f9badd54681cf25a4d3' },
  { code: 'nl', model: 'nld', bytes: 3005696, sha256: 'a2d904b6ddc4feb0d31ecfcd7361a554102e7aa2e278c54f4fc029e0d0815571' },
  { code: 'tr', model: 'tur', bytes: 2141291, sha256: '384ba0dc28040451b7818d7d60e0a88df0d3003fa5a01d713a468779bc3d8c04' },
  { code: 'pl', model: 'pol', bytes: 2642356, sha256: 'a20fdec4ff99d8f8e84c708da3e42a4e935c26863055a0ed88aef5c66a59b91b' },
  { code: 'ro', model: 'ron', bytes: 1692160, sha256: '3c2f550b6369f43254adf637cfe1088c7b6faff3d0382555219315112a24582a' },
  { code: 'bg', model: 'bul', bytes: 1411343, sha256: 'a38fdba9367316dad1d595427a975756e8c31367fc94a6530d012827833db8d7' },
  { code: 'cs', model: 'ces', bytes: 2225029, sha256: '1ea33a8b6f9a9c18a6aae44a71eda06bbfdc206fe53cf1fc8121fb74def99166' },
  { code: 'sv', model: 'swe', bytes: 2503095, sha256: 'b60d9fea7e570d11d6fdf26c8d0ef1d63b49222313773ce66777ed08fa20dc5a' },
  { code: 'ja', model: 'jpn', bytes: 2030256, sha256: '2b63ebfbf1484de4a08ce53b29ef98a1c17658a93cbd38acb665d7d316d0be88' },
  { code: 'ar', model: 'ara', bytes: 1661906, sha256: 'f4746c44b02342dd5b3d4f0198000f47d7c49f1a229e63e0f436c0592dcd9639' },
];

export function ocrLanguage(code: ResolvedLanguage): OcrLanguage {
  return OCR_LANGUAGES.find((l) => l.code === code) ?? OCR_LANGUAGES[0];
}

/** Maps a browser language code such as "pt-PT" or "tr" to a supported one. Unknown codes ("und") give null. */
export function toOcrLanguage(code: string | undefined): ResolvedLanguage | null {
  const base = (code ?? '').toLowerCase().split(/[-_]/)[0];
  return OCR_LANGUAGES.find((l) => l.code.toLowerCase().split('_')[0] === base)?.code ?? null;
}

/** Pinned version of plain model data. It contains no code. */
export function ocrModelUrl(model: string): string {
  return `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${model}@1.0.0/4.0.0_best_int/${model}.traineddata.gz`;
}
