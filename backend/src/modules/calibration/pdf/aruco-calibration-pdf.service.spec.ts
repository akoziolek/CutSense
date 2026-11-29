import {
  ARUCO_4X4_50_MARKERS,
  ArucoCalibrationPdfService,
} from './aruco-calibration-pdf.service.js';

describe('ArucoCalibrationPdfService', () => {
  let service: ArucoCalibrationPdfService;

  beforeEach(() => {
    service = new ArucoCalibrationPdfService();
  });

  it('defines 4 distinct 6x6 ArUco markers with solid black borders', () => {
    expect(ARUCO_4X4_50_MARKERS).toHaveLength(4);
    for (const grid of ARUCO_4X4_50_MARKERS) {
      expect(grid).toHaveLength(6);
      for (const row of grid) {
        expect(row).toHaveLength(6);
      }
      expect(grid[0]).toEqual([0, 0, 0, 0, 0, 0]);
      expect(grid[5]).toEqual([0, 0, 0, 0, 0, 0]);
    }
  });

  it('generates valid A4 PDF buffers for en and pl', async () => {
    const en = await service.getCalibrationPdf('en');
    const pl = await service.getCalibrationPdf('pl');

    expect(en.lang).toBe('en');
    expect(en.filename).toBe('aruco-calibration-a4-en.pdf');
    expect(en.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    expect(pl.lang).toBe('pl');
    expect(pl.filename).toBe('aruco-calibration-a4-pl.pdf');
    expect(pl.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
