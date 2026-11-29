import type { PdfLang } from '../../../common/pdf/pdf-document.util.js';

export interface ArucoPdfLabels {
  docTitle: string;
  title: string;
  subtitle: string;
  steps: readonly [string, string, string];
  rulerLabel: string;
}

export const ARUCO_PDF_LABELS: Record<PdfLang, ArucoPdfLabels> = {
  en: {
    docTitle: 'CutSense ArUco Calibration Sheet (A4)',
    title: 'CutSense Calibration Sheet (A4)',
    subtitle: 'DICT_4X4_50  |  4 corner markers (40 x 40 mm)',
    steps: [
      '1. Print on A4 at 100% / Actual Size (do NOT fit to page).',
      '2. Lay flat next to your fabric or pattern on the same surface.',
      '3. Keep all 4 corner markers visible in the photo.',
    ],
    rulerLabel: 'Scale check: this bar must measure exactly 100 mm (10 cm)',
  },
  pl: {
    docTitle: 'CutSense Arkusz Kalibracyjny ArUco (A4)',
    title: 'CutSense Arkusz Kalibracyjny (A4)',
    subtitle: 'DICT_4X4_50  |  4 znaczniki narożne (40 × 40 mm)',
    steps: [
      '1. Wydrukuj na A4 w skali 100% / Rozmiar rzeczywisty (bez dopasowania).',
      '2. Połóż arkusz płasko obok tkaniny lub wykroju na tej samej powierzchni.',
      '3. Upewnij się, że wszystkie 4 kody w rogach są widoczne na zdjęciu.',
    ],
    rulerLabel: 'Kontrola wydruku: ten pasek musi mieć dokładnie 100 mm (10 cm)',
  },
};
