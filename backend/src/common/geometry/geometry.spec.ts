import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PointDto } from './point.dto.js';
import {
  placePiece,
  pointsToWktPolygon,
  resolveRequiredFabricWidthMm,
  rotateAndAnchor,
  withoutClosingPoint,
} from './shapes-geometry.js';

const rect = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 5 },
  { x: 0, y: 5 },
];

const placement = {
  rotationAngle: 0,
  grainline: 0,
  fabricGrainline: 0,
  isMirrored: false,
  isFlipped180: false,
  x: 10,
  y: 20,
};

describe('placePiece', () => {
  it('applies the native optimizer rotation and placement coordinates', () => {
    expect(
      placePiece(rect, {
        ...placement,
        rotationAngle: 90,
      }),
    ).toEqual([
      { x: 10, y: 20 },
      { x: 10, y: 30 },
      { x: 5, y: 30 },
      { x: 5, y: 20 },
    ]);
  });

  it('mirrors the rotated piece across the native X axis', () => {
    expect(
      placePiece(rect, {
        ...placement,
        rotationAngle: 90,
        isMirrored: true,
      }),
    ).toEqual([
      { x: 15, y: 20 },
      { x: 15, y: 30 },
      { x: 10, y: 30 },
      { x: 10, y: 20 },
    ]);
  });

  it('anchors 180-degree flips to the variant bounds', () => {
    expect(
      placePiece(
        [
          { x: 2, y: 3 },
          { x: 12, y: 3 },
          { x: 12, y: 8 },
          { x: 2, y: 8 },
        ],
        {
          ...placement,
          x: 100,
          y: 200,
          isFlipped180: true,
        },
      ),
    ).toEqual([
      { x: 112, y: 208 },
      { x: 102, y: 208 },
      { x: 102, y: 203 },
      { x: 112, y: 203 },
    ]);
  });

  it('maps placements back through the fabric grainline', () => {
    expect(
      placePiece(
        [
          { x: 100, y: 100 },
          { x: 100, y: 200 },
          { x: 400, y: 200 },
          { x: 400, y: 100 },
        ],
        {
          ...placement,
          fabricGrainline: 180,
          x: 800,
          y: 600,
        },
      ),
    ).toEqual([
      { x: 700, y: 500 },
      { x: 700, y: 400 },
      { x: 400, y: 400 },
      { x: 400, y: 500 },
    ]);

    expect(
      placePiece(rect, {
        ...placement,
        fabricGrainline: 90,
      }),
    ).toEqual([
      { x: 10, y: 20 },
      { x: 10, y: 10 },
      { x: 15, y: 10 },
      { x: 15, y: 20 },
    ]);
  });
});

describe('withoutClosingPoint & pointsToWktPolygon', () => {
  it('strips closing point only when >= 2 points and endpoints match', () => {
    const eq = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      a.x === b.x && a.y === b.y;
    expect(withoutClosingPoint([{ x: 0, y: 0 }], eq)).toEqual([{ x: 0, y: 0 }]);
    expect(withoutClosingPoint(rect, eq)).toEqual(rect);
    expect(withoutClosingPoint([...rect, { x: 0, y: 0 }], eq)).toEqual(rect);
  });

  it('formats WKT polygon with 3-decimal rounding, -0 normalization, and single closing point', () => {
    expect(pointsToWktPolygon([])).toBe('POLYGON(())');
    expect(
      pointsToWktPolygon([
        { x: -0.0001, y: 0 },
        { x: 10.1236, y: 0 },
        { x: 10.1236, y: 5.5 },
        { x: -0.0001, y: 0 },
      ]),
    ).toBe('POLYGON((0 0, 10.124 0, 10.124 5.5, 0 0))');
  });
});

describe('rotateAndAnchor', () => {
  it('rotates clockwise by 90 degrees and anchors bounding box at (0, 0)', () => {
    expect(rotateAndAnchor(rect, 90)).toEqual([
      { x: 0, y: 10 },
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 10 },
    ]);
  });
});

describe('resolveRequiredFabricWidthMm', () => {
  it('keeps defaultWidthMm for empty/0-copy pieces or pieces that already fit', () => {
    expect(
      resolveRequiredFabricWidthMm(
        [
          {
            points: [],
            constraints: [{ rotationAngle: 0, isMirrored: false, requiredQuantity: 1 }],
            seamAllowance: 0,
            cuttingAllowance: 0,
          },
          {
            points: rect,
            constraints: [{ rotationAngle: 0, isMirrored: false, requiredQuantity: 0 }],
            seamAllowance: 50,
            cuttingAllowance: 50,
          },
        ],
        1400,
      ),
    ).toBe(1400);
  });

  it('expands width using allowance*2 + safetyMargin (10 with allowance, 1 without)', () => {
    const wide = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 50 },
      { x: 0, y: 50 },
    ];
    // spanX = 200, allowance = 0 -> safetyMargin = 1 -> 201
    expect(
      resolveRequiredFabricWidthMm(
        [
          {
            points: wide,
            constraints: [{ rotationAngle: 0, isMirrored: false, requiredQuantity: 1 }],
            seamAllowance: 0,
            cuttingAllowance: 0,
          },
        ],
        100,
      ),
    ).toBe(201);

    // spanX = 200, allowance = 5+10=15 -> 200 + 30 + 10 = 240
    expect(
      resolveRequiredFabricWidthMm(
        [
          {
            points: wide,
            constraints: [{ rotationAngle: 0, isMirrored: false, requiredQuantity: 1 }],
            seamAllowance: 5,
            cuttingAllowance: 10,
          },
        ],
        100,
      ),
    ).toBe(240);
  });
});

describe('PointDto (ValidationPipe)', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const validate = (payload: unknown) =>
    pipe.transform(payload, { type: 'body', metatype: PointDto });

  it('accepts boundary coordinates [-10_000_000, 10_000_000]', async () => {
    await expect(
      validate({ x: -10_000_000, y: 10_000_000 }),
    ).resolves.toMatchObject({ x: -10_000_000, y: 10_000_000 });
  });

  it.each([
    { x: Number.NaN, y: 0 },
    { x: 0, y: Number.POSITIVE_INFINITY },
    { x: 10_000_001, y: 0 },
    { x: 0, y: -10_000_001 },
  ])('rejects invalid coordinate %j', async (pt) => {
    await expect(validate(pt)).rejects.toBeInstanceOf(BadRequestException);
  });
});
