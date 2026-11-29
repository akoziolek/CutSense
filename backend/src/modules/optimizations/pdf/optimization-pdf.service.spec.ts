import { describe, expect, it } from 'vitest';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import type { OptimizationViewDto } from '../dto/optimization-view.dto.js';
import { OptimizationPdfService } from './optimization-pdf.service.js';

const makeView = (
  overrides: Partial<OptimizationViewDto> = {},
): OptimizationViewDto =>
  ({
    id: 12,
    runId: 'run-12',
    name: 'Café / Summer Shirt!',
    isSaved: true,
    algorithmName: { en: 'Bottom-Left', pl: 'Dół-Lewo' },
    fabric: { widthMm: 600, lengthMm: 500, grainline: 0 },
    pattern: { id: 5, name: 'Shirt', size: 'M', createdAt: '2026-01-01T00:00:00.000Z' },
    seamAllowanceMm: 5,
    cuttingAllowanceMm: 10,
    wasSuccessful: true,
    executionTime: 42,
    stats: {
      usableScrapsArea: 1000,
      usableScrapsPercentage: 10,
      remainingFabricArea: 200000,
      remainingFabricPercentage: 60,
      wasteArea: 5000,
      wastePercentage: 5,
    },
    placements: [
      {
        patternPieceId: 1,
        x: 20,
        y: 20,
        rotationAngle: 0,
        isMirrored: false,
        isFlipped180: false,
        polygon: [
          { x: 20, y: 20 },
          { x: 120, y: 20 },
          { x: 120, y: 120 },
          { x: 20, y: 120 },
        ],
      },
    ],
    ...overrides,
  }) as OptimizationViewDto;

describe('OptimizationPdfService', () => {
  const service = new OptimizationPdfService();

  it('rejects with RequestValidationException when view.stats is missing', async () => {
    await expect(
      service.generate(makeView({ stats: null }), 'a4', 'en'),
    ).rejects.toBeInstanceOf(RequestValidationException);
  });

  it('generates valid A4 preview PDF buffer and sanitized filename', async () => {
    const { buffer, filename } = await service.generate(makeView(), 'a4', 'en');

    expect(filename).toBe('cafe-summer-shirt-a4-preview.pdf');
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(500);
  });

  it('generates valid 1:1 tiled PDF buffer in Polish and falls back to "optimization" when name sanitizes to empty', async () => {
    const { buffer, filename } = await service.generate(
      makeView({ name: '///' }),
      'actual',
      'pl',
    );

    expect(filename).toBe('optimization-1-to-1-a4-tiles.pdf');
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(500);
  });
});
