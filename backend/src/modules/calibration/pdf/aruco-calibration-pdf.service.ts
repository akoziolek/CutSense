import { Injectable } from '@nestjs/common';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  MM_TO_PT,
  PDF_PALETTE,
  type PdfLang,
  collectPdfBuffer,
  createA4PdfDocument,
  drawSafeText,
} from '../../../common/pdf/pdf-document.util.js';
import { ARUCO_PDF_LABELS } from './aruco-pdf-labels.js';

/**
 * Exact 6x6 binary grids for OpenCV ArUco DICT_4X4_50, IDs 0..3
 * (0 = black cell, 1 = white cell).
 */
export const ARUCO_4X4_50_MARKERS: readonly (readonly (readonly number[])[])[] =
  [
    // ID 0 (Top-Left)
    [
      [0, 0, 0, 0, 0, 0],
      [0, 1, 0, 1, 1, 0],
      [0, 0, 1, 0, 1, 0],
      [0, 0, 0, 1, 1, 0],
      [0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 0],
    ],
    // ID 1 (Top-Right)
    [
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 1, 1, 1, 1, 0],
      [0, 1, 0, 0, 1, 0],
      [0, 1, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 0],
    ],
    // ID 2 (Bottom-Right)
    [
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 0],
      [0, 0, 0, 1, 1, 0],
      [0, 0, 0, 1, 0, 0],
      [0, 1, 1, 0, 1, 0],
      [0, 0, 0, 0, 0, 0],
    ],
    // ID 3 (Bottom-Left)
    [
      [0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 1, 0],
      [0, 1, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 0],
      [0, 0, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0],
    ],
  ];

export const BOARD_MARGIN_MM = 15;
export const MARKER_SIZE_MM = 40;

@Injectable()
export class ArucoCalibrationPdfService {
  private readonly cache = new Map<PdfLang, Buffer>();

  async getCalibrationPdf(lang: PdfLang = 'en'): Promise<{
    buffer: Buffer;
    filename: string;
    lang: PdfLang;
  }> {
    let buffer = this.cache.get(lang);
    if (!buffer) {
      buffer = await this.renderPdf(lang);
      this.cache.set(lang, buffer);
    }
    return {
      buffer,
      lang,
      filename: `aruco-calibration-a4-${lang}.pdf`,
    };
  }

  private renderPdf(lang: PdfLang): Promise<Buffer> {
    const copy = ARUCO_PDF_LABELS[lang];
    const doc = createA4PdfDocument(false, copy.docTitle);

    return collectPdfBuffer(doc, () => {
      doc.addPage({
        size: 'A4',
        layout: 'portrait',
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });

      const positions: Array<{ id: number; xMm: number; yMm: number }> = [
        { id: 0, xMm: BOARD_MARGIN_MM, yMm: BOARD_MARGIN_MM },
        {
          id: 1,
          xMm: A4_WIDTH_MM - BOARD_MARGIN_MM - MARKER_SIZE_MM,
          yMm: BOARD_MARGIN_MM,
        },
        {
          id: 2,
          xMm: A4_WIDTH_MM - BOARD_MARGIN_MM - MARKER_SIZE_MM,
          yMm: A4_HEIGHT_MM - BOARD_MARGIN_MM - MARKER_SIZE_MM,
        },
        {
          id: 3,
          xMm: BOARD_MARGIN_MM,
          yMm: A4_HEIGHT_MM - BOARD_MARGIN_MM - MARKER_SIZE_MM,
        },
      ];

      for (const pos of positions) {
        const grid = ARUCO_4X4_50_MARKERS[pos.id];
        if (!grid) continue;
        this.drawMarker(doc, grid, pos.xMm, pos.yMm, MARKER_SIZE_MM);

        doc.font('Inter').fontSize(8).fillColor(PDF_PALETTE.inkMuted);
        drawSafeText(
          doc,
          `ID ${pos.id}`,
          pos.xMm * MM_TO_PT,
          (pos.yMm + MARKER_SIZE_MM + 2) * MM_TO_PT,
        );
      }

      const pageWPt = A4_WIDTH_MM * MM_TO_PT;
      const textWidthPt = (A4_WIDTH_MM - BOARD_MARGIN_MM * 2) * MM_TO_PT;
      const textXPt = BOARD_MARGIN_MM * MM_TO_PT;

      doc.font('Inter-Bold').fontSize(15).fillColor(PDF_PALETTE.inkPrimary);
      drawSafeText(doc, copy.title, textXPt, 108 * MM_TO_PT, {
        width: textWidthPt,
        align: 'center',
      });

      doc.font('Inter').fontSize(9.5).fillColor(PDF_PALETTE.inkMuted);
      drawSafeText(doc, copy.subtitle, textXPt, 117 * MM_TO_PT, {
        width: textWidthPt,
        align: 'center',
      });

      doc.font('Inter').fontSize(9.5).fillColor(PDF_PALETTE.inkSecondary);
      copy.steps.forEach((step, idx) => {
        drawSafeText(doc, step, textXPt, (132 + idx * 7.5) * MM_TO_PT, {
          width: textWidthPt,
          align: 'center',
        });
      });

      // 100 mm (10 cm) graduated verification ruler
      const rulerWidthMm = 100;
      const rulerXPt = (pageWPt - rulerWidthMm * MM_TO_PT) / 2;
      const rulerBaseYPt = 180 * MM_TO_PT;

      doc.save().strokeColor(PDF_PALETTE.inkPrimary);
      doc
        .lineWidth(0.9)
        .moveTo(rulerXPt, rulerBaseYPt)
        .lineTo(rulerXPt + rulerWidthMm * MM_TO_PT, rulerBaseYPt)
        .stroke();

      for (let mm = 0; mm <= rulerWidthMm; mm++) {
        const xPt = rulerXPt + mm * MM_TO_PT;
        const isMajor = mm % 10 === 0;
        const isHalf = mm % 5 === 0;
        const tickHeightMm = isMajor ? 5.5 : isHalf ? 3.5 : 1.8;

        doc
          .lineWidth(isMajor ? 0.9 : isHalf ? 0.6 : 0.4)
          .moveTo(xPt, rulerBaseYPt)
          .lineTo(xPt, rulerBaseYPt - tickHeightMm * MM_TO_PT)
          .stroke();
      }
      doc.restore();

      doc.font('Inter').fontSize(7.5).fillColor(PDF_PALETTE.inkMuted);
      for (let cm = 0; cm <= 10; cm++) {
        const label = cm === 10 ? '10 cm' : String(cm);
        const tickXPt = rulerXPt + cm * 10 * MM_TO_PT;
        drawSafeText(doc, label, tickXPt - 10, rulerBaseYPt + 2 * MM_TO_PT, {
          width: 20,
          align: 'center',
        });
      }

      doc.font('Inter').fontSize(8.5).fillColor(PDF_PALETTE.inkSecondary);
      drawSafeText(doc, copy.rulerLabel, textXPt, 166 * MM_TO_PT, {
        width: textWidthPt,
        align: 'center',
      });

      doc.end();
    });
  }

  private drawMarker(
    doc: PDFKit.PDFDocument,
    grid: readonly (readonly number[])[],
    xMm: number,
    yMm: number,
    sizeMm: number,
  ): void {
    const cellMm = sizeMm / 6;
    const cellPt = cellMm * MM_TO_PT;

    doc.save().fillColor('#000000');
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        if (grid[row]?.[col] === 0) {
          doc.rect(
            (xMm + col * cellMm) * MM_TO_PT,
            (yMm + row * cellMm) * MM_TO_PT,
            cellPt + 0.25,
            cellPt + 0.25,
          );
        }
      }
    }
    doc.fill().restore();
  }
}
