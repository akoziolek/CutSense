import { describe, expect, it } from 'vitest';
import { OptimizationViewMapper } from './optimization-view.mapper.js';

describe('OptimizationViewMapper', () => {
  it('keeps the grainline on custom rectangular fabric', () => {
    expect(OptimizationViewMapper.customFabric(100, 200, 135)).toMatchObject({
      widthMm: 100,
      lengthMm: 200,
      grainline: 135,
      boundary: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 200 },
        { x: 0, y: 200 },
      ],
    });
  });

  it('includes the signed photo URL in library fabric metadata', () => {
    expect(
      OptimizationViewMapper.fabricMetadata({
        name: 'Linen',
        createdAt: '2026-01-01T00:00:00.000Z',
        pictureUrl: 'https://example.com/fabric.jpg',
      }),
    ).toEqual({
      name: 'Linen',
      createdAt: '2026-01-01T00:00:00.000Z',
      pictureUrl: 'https://example.com/fabric.jpg',
    });
  });

  it('normalizes tuple boundaries from cached runs to open object-point rings', () => {
    expect(
      OptimizationViewMapper.toOptimizerPoints([
        [0, 0],
        [100, 0],
        [100, 200],
        [0, 200],
        [0, 0],
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 200 },
      { x: 0, y: 200 },
    ]);
    expect(
      OptimizationViewMapper.toOptimizerPoints([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 20 },
        { x: 0, y: 0 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 20 },
    ]);
  });
});
