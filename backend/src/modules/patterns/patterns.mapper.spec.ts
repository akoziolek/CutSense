import { describe, expect, it } from 'vitest';
import { PatternsMapper } from './patterns.mapper.js';

describe('PatternsMapper.mapPiecesForEngine', () => {
  it('maps GeoJSON rings to open object-point boundaries', () => {
    expect(
      PatternsMapper.piecePointsFromGeoJson(
        '{"type":"Polygon","coordinates":[[[0,0],[10,0],[10,5],[0,0]]]}',
      ),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
    ]);
  });

  it('closes open object-point boundaries when converting them to WKT', () => {
    expect(
      PatternsMapper.pieceBoundaryToWkt([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 5 },
      ]),
    ).toBe('POLYGON((0 0, 10 0, 10 5, 0 0))');
  });

  it('passes copy counts as native variant constraints', () => {
    expect(
      PatternsMapper.mapPiecesForEngine([
        {
          imageIndex: 0,
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 50 },
          ],
          grainline: 90,
          normal: 2,
          mirrored: 1,
        },
      ]),
    ).toEqual([
      {
        id: 1,
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 50 },
        ],
        constraints: [
          {
            rotationAngle: 90,
            isMirrored: false,
            requiredQuantity: 2,
            twoWay: false,
          },
          {
            rotationAngle: 90,
            isMirrored: true,
            requiredQuantity: 1,
            twoWay: false,
          },
        ],
        seamAllowance: 0,
        cuttingAllowance: 0,
      },
    ]);
  });

  it('does not send pieces that have no required copies', () => {
    expect(
      PatternsMapper.mapPiecesForEngine([
        {
          imageIndex: 0,
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 50 },
          ],
          grainline: 90,
          normal: 0,
          mirrored: 0,
        },
      ]),
    ).toEqual([]);
  });

  it('normalizes negative grainline angles to [0, 359]', () => {
    const [piece] = PatternsMapper.mapPiecesForEngine([
      {
        imageIndex: 0,
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 10 },
        ],
        grainline: -90,
        normal: 1,
        mirrored: 0,
      },
    ]);
    expect(piece.constraints[0].rotationAngle).toBe(270);
  });
});

describe('PatternsMapper.toListItemDto & toResponseDto', () => {
  it('computes isOwner accurately for guest, owner, and non-owner', () => {
    const row = {
      id: 1,
      name: 'Shirt',
      size: 'M' as const,
      isFavourite: false,
      createdAt: new Date('2026-01-10T12:00:00.000Z'),
      userId: 5,
    };

    expect(PatternsMapper.toListItemDto(row, undefined).isOwner).toBe(false);
    expect(PatternsMapper.toListItemDto(row, 99).isOwner).toBe(false);
    expect(PatternsMapper.toListItemDto(row, 5, 'https://img/1').isOwner).toBe(
      true,
    );
    expect(PatternsMapper.toListItemDto(row, 5, 'https://img/1')).toMatchObject({
      createdAt: '2026-01-10T12:00:00.000Z',
      imageUrl: 'https://img/1',
    });
  });

  it('maps PatternResponseDto with presigned fallback, favourite/rating flags, and flattened pieces', () => {
    const dto = PatternsMapper.toResponseDto(
      {
        id: 10,
        name: 'Coat',
        description: null,
        size: 'L',
        minFabricLengthMM: 1200,
        minFabricWidthMM: 1400,
        visibility: 'PUBLIC',
        starCount: 3,
        starAverage: '4.33',
        userId: 2,
        createdAt: new Date('2026-02-01T00:00:00.000Z'),
        tags: [{ tag: { id: 1, name: { pl: 'Płaszcz', en: 'Coat' } } }],
        user: { id: 2, nickname: 'Krawiec' },
        images: [
          {
            id: 101,
            pictureS3Key: 'k1',
            imageWidthMm: 500,
            imageHeightMm: 400,
            orderIndex: 0,
            pieces: [
              {
                id: 201,
                normalCount: 2,
                mirroredCount: 0,
                grainline: 0,
                geojson:
                  '{"type":"Polygon","coordinates":[[[0,0],[10,0],[10,10],[0,0]]]}',
              },
            ],
          },
          {
            id: 102,
            pictureS3Key: 'k2-missing-presign',
            imageWidthMm: 600,
            imageHeightMm: 400,
            orderIndex: 1,
            pieces: [],
          },
        ],
        favoritedBy: [{ userId: 9 }],
        stars: [{ rating: 5 }],
      },
      new Map([['k1', 'https://signed/k1']]),
    );

    expect(dto.description).toBeUndefined();
    expect(dto.isFavourite).toBe(true);
    expect(dto.userRating).toBe(5);
    expect(dto.images[0].url).toBe('https://signed/k1');
    expect(dto.images[1].url).toBe('k2-missing-presign');
    expect(dto.pieces).toEqual([
      {
        id: 201,
        normalCount: 2,
        mirroredCount: 0,
        patternImageId: 101,
        grainline: 0,
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 10 },
        ],
      },
    ]);
  });
});
