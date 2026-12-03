import { describe, expect, it } from 'vitest';
import type { OptimizerInputDto } from '../optimizations/dto/optimizer-input.dto.js';
import {
  fromEngineResult,
  toCalculateStatsInput,
  toEngineInput,
} from './optimizer-engine.mapper.js';

const makeInput = (fabric: OptimizerInputDto['fabric']): OptimizerInputDto => ({
  patternId: 1,
  algorithmId: 1,
  algorithmName: 'Bottom-Left Decreasing',
  fabric,
  seamAllowanceMm: 0,
  cuttingAllowanceMm: 0,
  pieces: [
    {
      patternPieceId: 17,
      boundary: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 20 },
        { x: 0, y: 20 },
      ],
      normalCount: 1,
      mirroredCount: 0,
      grainline: 0,
      direction: 0,
      twoWay: false,
    },
  ],
});

describe('toEngineInput', () => {
  it('passes library fabric boundaries and grainline in the engine API format', () => {
    const result = toEngineInput(
      makeInput({
        fabricId: 7,
        widthMm: 100,
        lengthMm: 200,
        grainline: 180,
        boundary: [
          { x: 10, y: 20 },
          { x: 110, y: 20 },
          { x: 110, y: 220 },
          { x: 10, y: 220 },
        ],
      }),
      1,
    );

    expect(result.fabric).toEqual({
      boundary: [
        { x: 10, y: 20 },
        { x: 110, y: 20 },
        { x: 110, y: 220 },
        { x: 10, y: 220 },
      ],
      grainline: 180,
    });
    expect(result.pieces).toEqual([
      {
        id: 1,
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 20 },
          { x: 0, y: 20 },
        ],
        seamAllowance: 0,
        cuttingAllowance: 0,
        constraints: [
          {
            rotationAngle: 0,
            isMirrored: false,
            requiredQuantity: 1,
            twoWay: false,
          },
        ],
      },
    ]);
  });

  it('passes custom rectangular dimensions and grainline in the engine API format', () => {
    const result = toEngineInput(
      makeInput({
        widthMm: 100,
        lengthMm: 200,
        grainline: 45,
        boundary: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 200 },
          { x: 0, y: 200 },
        ],
      }),
      1,
    );

    expect(result.fabric).toEqual({
      boundary: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 200 },
        { x: 0, y: 200 },
      ],
      grainline: 45,
    });
  });

  it('maps stable engine piece IDs back to source pattern piece IDs', () => {
    const input = makeInput({
      fabricId: 7,
      widthMm: 100,
      lengthMm: 200,
      grainline: 0,
      boundary: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 200 },
        { x: 0, y: 200 },
      ],
    });
    input.pieces.push({
      ...input.pieces[0]!,
      patternPieceId: 18,
      grainline: 25,
      direction: 90,
    });
    const engineInput = toEngineInput(input, 2);
    expect(engineInput.pieces.map(({ id }) => id)).toEqual([1, 2]);
    expect(engineInput.pieces[1]!.constraints[0]!.rotationAngle).toBe(115);

    const result = fromEngineResult(
      {
        wasSuccessful: true,
        executionTime: 1,
        stats: {
          usableScrapCount: 0,
          usableScrapsArea: 0,
          usableScrapsPercentage: 0,
          remainingFabricLength: 0,
          remainingFabricArea: 0,
          remainingFabricPercentage: 0,
          wasteArea: 0,
          wastePercentage: 0,
        },
        positions: [
          {
            id: 1,
            x: 0,
            y: 0,
            rotationAngle: 0,
            isMirrored: false,
            isFlipped180: false,
          },
          {
            id: 2,
            x: 10,
            y: 20,
            rotationAngle: 115,
            isMirrored: false,
            isFlipped180: false,
          },
        ],
      },
      input.pieces,
    );

    expect(result.positions.map(({ id }) => id)).toEqual([17, 18]);
    expect(result.positions.map(({ rotationAngle }) => rotationAngle)).toEqual([
      0, 90,
    ]);
  });

  it('skips zero-quantity pieces, emits both normal and mirrored constraints, and normalizes angles', () => {
    const input = makeInput({
      fabricId: 7,
      widthMm: 100,
      lengthMm: 200,
      boundary: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 200 },
        { x: 0, y: 200 },
      ],
    } as unknown as OptimizerInputDto['fabric']);
    input.pieces = [
      {
        ...input.pieces[0]!,
        patternPieceId: 10,
        normalCount: 0,
        mirroredCount: 0,
      },
      {
        ...input.pieces[0]!,
        patternPieceId: 11,
        normalCount: 2,
        mirroredCount: 3,
        grainline: 270,
        direction: 180,
        twoWay: true,
      },
    ];

    const engineInput = toEngineInput(input, 4);

    expect(engineInput.fabric).toEqual({
      boundary: input.fabric.boundary,
      grainline: 0,
    });
    expect(engineInput.pieces).toHaveLength(1);
    expect(engineInput.pieces[0]).toMatchObject({
      id: 2,
      constraints: [
        {
          rotationAngle: 90,
          isMirrored: false,
          requiredQuantity: 2,
          twoWay: true,
        },
        {
          rotationAngle: 90,
          isMirrored: true,
          requiredQuantity: 3,
          twoWay: true,
        },
      ],
    });
  });
});

describe('fromEngineResult', () => {
  it('wraps negative rotationAngle - grainline into [0, 359] and throws on unknown engine piece ID', () => {
    const input = makeInput({
      widthMm: 100,
      lengthMm: 200,
      grainline: 0,
      boundary: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 200 },
        { x: 0, y: 200 },
      ],
    });
    input.pieces[0]!.grainline = 90;

    const mapped = fromEngineResult(
      {
        wasSuccessful: true,
        executionTime: 1,
        positions: [
          {
            id: 1,
            x: 0,
            y: 0,
            rotationAngle: 10,
            isMirrored: false,
            isFlipped180: false,
          },
        ],
      },
      input.pieces,
    );
    expect(mapped.positions[0]!.rotationAngle).toBe(280);

    expect(() =>
      fromEngineResult(
        {
          wasSuccessful: true,
          executionTime: 1,
          positions: [
            {
              id: 99,
              x: 0,
              y: 0,
              rotationAngle: 0,
              isMirrored: false,
              isFlipped180: false,
            },
          ],
        },
        input.pieces,
      ),
    ).toThrow('Optimizer returned unknown piece ID 99');
  });
});

describe('toCalculateStatsInput', () => {
  it('maps patternPieceId to 1-based engine id (skipping 0-copy pieces) and adds grainline', () => {
    const input = makeInput({
      widthMm: 100,
      lengthMm: 200,
      grainline: 0,
      boundary: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 200 },
        { x: 0, y: 200 },
      ],
    });
    input.pieces = [
      {
        ...input.pieces[0]!,
        patternPieceId: 10,
        normalCount: 0,
        mirroredCount: 0,
      },
      {
        ...input.pieces[0]!,
        patternPieceId: 20,
        normalCount: 1,
        mirroredCount: 0,
        grainline: 300,
      },
    ];

    const statsInput = toCalculateStatsInput(input, [
      {
        id: 20,
        x: 5,
        y: 10,
        rotationAngle: 90,
        isMirrored: false,
        isFlipped180: false,
      },
    ]);

    expect(statsInput.placements[0]).toMatchObject({
      id: 2,
      rotationAngle: 30,
    });

    expect(() =>
      toCalculateStatsInput(input, [
        {
          id: 10,
          x: 0,
          y: 0,
          rotationAngle: 0,
          isMirrored: false,
          isFlipped180: false,
        },
      ]),
    ).toThrow('Unknown patternPieceId 10 in placement');
  });
});
