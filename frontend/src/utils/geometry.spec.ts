import { describe, expect, it } from 'vitest'
import {
  getGeometryBoundsMm,
  toFabricPercent,
  toImageMm,
  toImagePixels,
  toPostgisBoundary,
  toImagePercentBoundary,
} from './geometry'
import {
  getPolygonAreaMm2,
  getPolygonCentroidPct,
  getPolygonEdges,
  isPolygonSelfIntersecting,
} from './geometry/polygons'

describe('geometry bounds', () => {
  it('uses the combined fabric and placement bounds as the canvas origin', () => {
    const fabricBoundary: [number, number][] = [
      [0, 100],
      [1000, 100],
      [1000, 600],
      [0, 600],
    ]
    const piece: [number, number][] = [
      [-200, 200],
      [100, 200],
      [100, 400],
      [-200, 400],
    ]
    const bounds = getGeometryBoundsMm([fabricBoundary, piece])

    expect(bounds).toEqual({
      originMm: { minX: -200, minY: 100 },
      widthMm: 1200,
      heightMm: 500,
    })
    const point = toFabricPercent(
      fabricBoundary[0]!,
      bounds.originMm,
      bounds.widthMm,
      bounds.heightMm,
    )
    expect(point.pctX).toBeCloseTo(16.667)
    expect(point.pctY).toBe(100)
  })
})

describe('coordinate conversions', () => {
  it('converts percentage points to pixels and millimeters', () => {
    expect(toImagePixels({ pctX: 25, pctY: 50 }, 800, 400)).toEqual({ x: 200, y: 200 })
    expect(toImageMm({ pctX: 25, pctY: 25 }, 800, 400, 2)).toEqual({ x: 100, y: 150 })
  })

  it('uses a safe scale fallback and rejects invalid image dimensions', () => {
    expect(toImageMm({ pctX: 50, pctY: 50 }, 100, 100, 0)).toEqual({ x: 50, y: 50 })
    expect(toPostgisBoundary([{ pctX: 10, pctY: 20 }], {
      imageWidth: 100,
      imageHeight: 200,
      pxPerMm: 2,
    })).toEqual([{ x: 5, y: 80 }])
    expect(toImagePercentBoundary([{ x: 1, y: 2 }], 0, 100)).toEqual([])
    expect(toImagePercentBoundary([], 100, 100)).toEqual([])
  })
})

describe('polygon helpers', () => {
  it('accepts the live irregular pattern shape', () => {
    expect(isPolygonSelfIntersecting([
      { pctX: 94.944, pctY: 3.044 },
      { pctX: 50.387, pctY: 7.609 },
      { pctX: 28.884, pctY: 17.826 },
      { pctX: 68.21, pctY: 80.436 },
    ])).toBe(false)
  })

  it('accepts a valid irregular polygon from the editor', () => {
    expect(isPolygonSelfIntersecting([
      { pctX: 18, pctY: 28 },
      { pctX: 82, pctY: 28 },
      { pctX: 88, pctY: 48 },
      { pctX: 74, pctY: 70 },
      { pctX: 42, pctY: 88 },
      { pctX: 14, pctY: 88 },
    ])).toBe(false)
  })

  it('accepts standard and small valid triangles', () => {
    expect(isPolygonSelfIntersecting([
      { pctX: 20, pctY: 20 },
      { pctX: 80, pctY: 20 },
      { pctX: 50, pctY: 80 },
    ])).toBe(false)

    expect(isPolygonSelfIntersecting([
      { pctX: 10, pctY: 10 },
      { pctX: 10.000001, pctY: 10 },
      { pctX: 10, pctY: 10.000001 },
    ])).toBe(false)
  })

  it('detects bowtie polygons', () => {
    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 100 },
      { pctX: 0, pctY: 100 },
      { pctX: 100, pctY: 0 },
    ])).toBe(true)

    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 100, pctY: 100 },
      { pctX: 0, pctY: 100 },
    ])).toBe(false)
  })

  it('accepts valid concave polygons and polygons with collinear non-vertex edges', () => {
    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 100, pctY: 100 },
      { pctX: 50, pctY: 50 },
      { pctX: 0, pctY: 100 },
    ])).toBe(false)

    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 50, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 100, pctY: 100 },
      { pctX: 0, pctY: 100 },
    ])).toBe(false)
  })

  it('detects touching, overlapping, duplicate, and degenerate vertices', () => {
    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 50, pctY: 50 },
      { pctX: 0, pctY: 100 },
      { pctX: 50, pctY: 0 },
    ])).toBe(true)

    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 50, pctY: 50 },
      { pctX: 50, pctY: 50 },
      { pctX: 0, pctY: 100 },
    ])).toBe(true)

    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 50, pctY: 50 },
      { pctX: 100, pctY: 100 },
      { pctX: 50, pctY: 50 },
    ])).toBe(true)

    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 50, pctY: 0 },
      { pctX: 50, pctY: 0 },
      { pctX: 100, pctY: 0 },
    ])).toBe(true)

    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 50, pctY: 0 },
    ])).toBe(true)

    expect(isPolygonSelfIntersecting([
      { pctX: 25, pctY: 25 },
      { pctX: 25, pctY: 25 },
      { pctX: 25, pctY: 25 },
    ])).toBe(true)

    expect(isPolygonSelfIntersecting([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
    ])).toBe(true)
  })
  it('returns zero area for fewer than three points and calculates rectangular area', () => {
    expect(getPolygonAreaMm2([])).toBe(0)
    expect(getPolygonAreaMm2([[0, 0], [10, 0]])).toBe(0)
    expect(getPolygonAreaMm2([[0, 0], [10, 0], [10, 5], [0, 5]])).toBe(50)
  })

  it('returns centroid at zero for empty polygons and for the center of a rectangle', () => {
    expect(getPolygonCentroidPct([])).toEqual({ pctX: 0, pctY: 0 })
    expect(getPolygonCentroidPct([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 100, pctY: 100 },
      { pctX: 0, pctY: 100 },
    ])).toEqual({ pctX: 50, pctY: 50 })
  })

  it('returns no edge measurements for degenerate polygons or invalid scale', () => {
    expect(getPolygonEdges([], 100, 100)).toEqual([])
    expect(getPolygonEdges([{ pctX: 0, pctY: 0 }], 100, 100)).toEqual([])
    expect(getPolygonEdges([
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
    ], 100, 100, 0)).toEqual([])
  })
})
