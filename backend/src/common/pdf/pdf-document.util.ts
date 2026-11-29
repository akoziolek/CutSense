import path from 'node:path';
import PDFDocument from 'pdfkit';

export type PdfLang = 'pl' | 'en';

export enum PdfLangParam {
  PL = 'pl',
  EN = 'en',
}

export const MM_TO_PT = 72 / 25.4;
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

const REGULAR_FONT_PATH = path.resolve(
  process.cwd(),
  'assets/fonts/Inter_18pt-Regular.ttf',
);

const BOLD_FONT_PATH = path.resolve(
  process.cwd(),
  'assets/fonts/Inter_18pt-Bold.ttf',
);

export function registerPdfFonts(doc: PDFKit.PDFDocument): void {
  doc.registerFont('Inter', REGULAR_FONT_PATH);
  doc.registerFont('Inter-Bold', BOLD_FONT_PATH);
}

export const PDF_PALETTE = {
  inkPrimary: '#0F172A',
  inkSecondary: '#334155',
  inkMuted: '#64748B',
  borderLight: '#CBD5E1',
  gridLine: '#E2E8F0',
  fabricFill: '#FAFAFA',
  fabricStroke: '#334155',
  pieceFill: '#E2E8F0',
  pieceStroke: '#0F172A',
  seamStroke: '#94A3B8',
  cuttingStroke: '#475569',
  tileGuide: '#64748B',
  tileBadgeBg: '#F1F5F9',
  tileOverlayStroke: '#2563EB',
  tileOverlayBg: '#EFF6FF',
};

export function drawSafeText(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  options: PDFKit.Mixins.TextOptions = {},
): void {
  doc.page.margins = { top: 0, bottom: 0, left: 0, right: 0 };
  doc.text(text, x, y, { ...options, lineBreak: false });
  doc.x = 0;
  doc.y = 0;
}

export function createA4PdfDocument(
  isLandscape: boolean,
  title: string,
): PDFKit.PDFDocument {
  const doc = new PDFDocument({
    size: 'A4',
    layout: isLandscape ? 'landscape' : 'portrait',
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    autoFirstPage: false,
    info: { Title: title },
  });

  registerPdfFonts(doc);

  doc.on('pageAdded', () => {
    doc.page.margins = { top: 0, bottom: 0, left: 0, right: 0 };
  });

  return doc;
}

export function collectPdfBuffer(
  doc: PDFKit.PDFDocument,
  renderFn: () => void,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));

  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    renderFn();
  });
}
