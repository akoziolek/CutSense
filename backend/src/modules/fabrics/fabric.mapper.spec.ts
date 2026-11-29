import { describe, expect, it } from 'vitest';
import { FabricMapper } from './fabric.mapper.js';

describe('FabricMapper.boundaryFromGeoJson', () => {
  it('converts a closed GeoJSON ring (string or object) to open object-point coordinates', () => {
    const expected = [
      { x: -2500, y: 1250 },
      { x: 2500, y: 1250 },
      { x: 2500, y: 6250 },
      { x: -2500, y: 6250 },
    ];
    const geo = {
      type: 'Polygon',
      coordinates: [
        [
          [-2500, 1250],
          [2500, 1250],
          [2500, 6250],
          [-2500, 6250],
          [-2500, 1250],
        ],
      ],
    };

    expect(FabricMapper.boundaryFromGeoJson(JSON.stringify(geo))).toEqual(
      expected,
    );
    expect(FabricMapper.boundaryFromGeoJson(geo)).toEqual(expected);
  });

  it('returns [] for null or empty GeoJSON and throws on malformed GeoJSON', () => {
    expect(FabricMapper.boundaryFromGeoJson(null)).toEqual([]);
    expect(FabricMapper.boundaryFromGeoJson('')).toEqual([]);

    expect(() => FabricMapper.boundaryFromGeoJson({ type: 'Point' })).toThrow(
      'Fabric boundary is not a valid GeoJSON polygon.',
    );
    expect(() =>
      FabricMapper.boundaryFromGeoJson({
        type: 'Polygon',
        coordinates: [[['bad', 0]]],
      }),
    ).toThrow('Fabric boundary contains an invalid coordinate.');
  });
});

describe('FabricMapper DTO projections', () => {
  it('toResponseDto strips closing point, maps nullable fields to undefined, and handles empty boundary', () => {
    const dto = FabricMapper.toResponseDto(
      {
        id: 1,
        name: 'Linen',
        description: null,
        isFavourite: true,
        areaMm2: 10000,
        imageWidthMm: null,
        imageHeightMm: 400,
        userId: 3,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        tags: [{ tag: { id: 2, name: { pl: 'Len', en: 'Linen' } } }],
        boundary: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
          { x: 0, y: 0 },
        ],
        grainline: 90,
      },
      'https://signed/linen.png',
    );

    expect(dto).toMatchObject({
      id: 1,
      description: undefined,
      imageWidthMm: undefined,
      imageHeightMm: 400,
      pictureUrl: 'https://signed/linen.png',
      createdAt: '2026-01-01T00:00:00.000Z',
      shapes: [
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
        ],
      ],
    });

    const emptyShapeDto = FabricMapper.toResponseDto({
      id: 2,
      name: 'Empty',
      isFavourite: false,
      areaMm2: 0,
      userId: 3,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      tags: [],
      boundary: [],
      grainline: 0,
    });
    expect(emptyShapeDto.shapes).toEqual([]);
  });

  it('toGeometryDto and toSummaryDto omit optional fields when null/undefined', () => {
    const createdAt = new Date('2026-02-01T00:00:00.000Z');

    expect(
      FabricMapper.toGeometryDto({
        id: 5,
        name: 'Silk',
        createdAt,
        imageWidthMm: 500,
        imageHeightMm: 400,
        grainline: 0,
        boundaryGeoJson:
          '{"type":"Polygon","coordinates":[[[0,0],[10,0],[10,10],[0,0]]]}',
      }),
    ).toEqual({
      id: 5,
      name: 'Silk',
      createdAt: '2026-02-01T00:00:00.000Z',
      imageWidthMm: 500,
      imageHeightMm: 400,
      grainline: 0,
      boundary: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ],
    });

    expect(
      FabricMapper.toSummaryDto({
        name: 'Silk',
        createdAt,
        imageWidthMm: null,
        imageHeightMm: 300,
      }),
    ).toEqual({
      name: 'Silk',
      createdAt: '2026-02-01T00:00:00.000Z',
      imageHeightMm: 300,
    });
  });
});
