import { describe, expect, it } from 'vitest';
import type {
  OptimizationViewDto,
  PlacementDto,
} from '../dto/optimization-view.dto.js';
import {
  buildTileGridPlan,
  computeBounds,
  formatPieceLabel,
  getFabricPolygon,
  getPolygonCentroid,
  getTileCode,
  isPolygonInRect,
  offsetPolygon,
} from './pdf-geometry.util.js';

describe('pdf-geometry.util', () => {
  it('getFabricPolygon uses boundary when >= 3 points, otherwise widthMm x lengthMm rectangle', () => {
    const withBoundary = {
      fabric: {
        boundary: [
          { x: 1, y: 1 },
          { x: 50, y: 1 },
          { x: 50, y: 80 },
        ],
        widthMm: 100,
        lengthMm: 200,
      },
    } as OptimizationViewDto;
    expect(getFabricPolygon(withBoundary)).toEqual([
      [1, 1],
      [50, 1],
      [50, 80],
    ]);

    const rectOnly = {
      fabric: { widthMm: 1400, lengthMm: 2000 },
    } as OptimizationViewDto;
    expect(getFabricPolygon(rectOnly)).toEqual([
      [0, 0],
      [1400, 0],
      [1400, 2000],
      [0, 2000],
    ]);
  });

  it('computeBounds handles empty, degenerate, and multi-polygon inputs', () => {
    expect(computeBounds([])).toEqual({
      minX: 0,
      minY: 0,
      maxX: 100,
      maxY: 100,
      width: 100,
      height: 100,
    });
    expect(computeBounds([[[10, 20]]])).toEqual({
      minX: 10,
      minY: 20,
      maxX: 10,
      maxY: 20,
      width: 1,
      height: 1,
    });
    expect(
      computeBounds([
        [
          [-5, 0],
          [15, 30],
        ],
      ]),
    ).toEqual({
      minX: -5,
      minY: 0,
      maxX: 15,
      maxY: 30,
      width: 20,
      height: 30,
    });
  });

  it('offsetPolygon returns input unchanged for < 3 points or offset <= 0, and inflates otherwise', () => {
    const square: [number, number][] = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ];
    expect(offsetPolygon(square, 0)).toBe(square);
    expect(offsetPolygon([[0, 0], [10, 0]], 5)).toEqual([
      [0, 0],
      [10, 0],
    ]);

    const inflated = offsetPolygon(square, 10);
    const bounds = computeBounds([inflated]);
    expect(bounds.minX).toBeCloseTo(-10, 1);
    expect(bounds.maxX).toBeCloseTo(110, 1);
    expect(bounds.minY).toBeCloseTo(-10, 1);
    expect(bounds.maxY).toBeCloseTo(110, 1);
  });

  it('getPolygonCentroid handles empty, < 3 points, collinear, and rectangular polygons', () => {
    expect(getPolygonCentroid([])).toEqual([0, 0]);
    expect(
      getPolygonCentroid([
        [0, 0],
        [10, 20],
      ]),
    ).toEqual([5, 10]);
    expect(
      getPolygonCentroid([
        [0, 0],
        [10, 0],
        [20, 0],
      ]),
    ).toEqual([10, 0]);
    expect(
      getPolygonCentroid([
        [0, 0],
        [100, 0],
        [100, 50],
        [0, 50],
      ]),
    ).toEqual([50, 25]);
  });

  it('isPolygonInRect detects vertex-in-rect, rect-in-polygon, edge intersection, and disjoint shapes', () => {
    const rect = { minX: 10, minY: 10, maxX: 20, maxY: 20 };
    expect(
      isPolygonInRect(
        [
          [12, 12],
          [30, 12],
          [30, 30],
        ],
        rect,
      ),
    ).toBe(true);
    // Rect fully inside huge polygon
    expect(
      isPolygonInRect(
        [
          [0, 0],
          [100, 0],
          [100, 100],
          [0, 100],
        ],
        rect,
      ),
    ).toBe(true);
    // Cross-shaped intersection without vertices inside each other
    expect(
      isPolygonInRect(
        [
          [14, 0],
          [16, 0],
          [16, 30],
          [14, 30],
        ],
        rect,
      ),
    ).toBe(true);
    // Disjoint
    expect(
      isPolygonInRect(
        [
          [30, 30],
          [40, 30],
          [40, 40],
        ],
        rect,
      ),
    ).toBe(false);
  });

  it('buildTileGridPlan chooses orientation with fewer active tiles and skips empty cells', () => {
    // Wide strip: 500mm x 150mm fits fewer tiles in landscape (269x182) than portrait (182x269)
    const widePoly: [number, number][] = [
      [0, 0],
      [500, 0],
      [500, 150],
      [0, 150],
    ];
    const bounds = computeBounds([widePoly]);
    const plan = buildTileGridPlan(bounds, [widePoly], 182, 269);

    expect(plan.useLandscape).toBe(true);
    expect(plan.activeCells.get('0:0')).toBe(2);
    expect(plan.activeCells.get('0:1')).toBe(3);
    expect(plan.totalPages).toBe(3);
  });

  it('getTileCode encodes Excel-style row letters and 1-based columns', () => {
    expect(getTileCode(0, 0)).toBe('A1');
    expect(getTileCode(25, 0)).toBe('Z1');
    expect(getTileCode(26, 2)).toBe('AA3');
  });

  it('formatPieceLabel formats piece number, mirror flag, and normalized rotation', () => {
    expect(
      formatPieceLabel(
        { rotationAngle: 0, isMirrored: false, isFlipped180: false } as PlacementDto,
        1,
      ),
    ).toBe('#1');
    expect(
      formatPieceLabel(
        { rotationAngle: -90, isMirrored: true, isFlipped180: true } as PlacementDto,
        4,
      ),
    ).toBe('#4·M·90°');
  });
});
