import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreateOptimizationDto } from './create-optimization.dto.js';
import { RenameOptimizationDto } from './rename-optimization.dto.js';
import { SaveOptimizationDto } from './save-optimization.dto.js';
import { UpdateRunPlacementsDto } from './update-run-placement.dto.js';
import {
  MAX_CUTTING_ALLOWANCE_MM,
  MAX_FABRIC_SIDE_MM,
  MAX_PIECE_COPIES,
  MAX_SEAM_ALLOWANCE_MM,
} from '../optimizations.constants.js';

const createPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

const validCreatePayload = () => ({
  patternId: 17,
  algorithmId: 1,
  fabricWidthMm: 1400,
  fabricLengthMm: 2000,
  seamAllowanceMm: 5,
  cuttingAllowanceMm: 20,
  pieces: [
    {
      patternPieceId: 1,
      normalCount: 2,
      mirroredCount: 1,
      direction: 90,
      twoWay: false,
    },
  ],
});

describe('CreateOptimizationDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, {
      type: 'body',
      metatype: CreateOptimizationDto,
    });

  it('accepts boundary values at min and max limits', async () => {
    const result = (await validate({
      ...validCreatePayload(),
      fabricWidthMm: MAX_FABRIC_SIDE_MM,
      fabricLengthMm: 1,
      seamAllowanceMm: MAX_SEAM_ALLOWANCE_MM,
      cuttingAllowanceMm: MAX_CUTTING_ALLOWANCE_MM,
      pieces: [
        {
          patternPieceId: 1,
          normalCount: MAX_PIECE_COPIES,
          mirroredCount: 0,
          direction: 359,
          twoWay: true,
        },
      ],
    })) as CreateOptimizationDto;

    expect(result).toBeInstanceOf(CreateOptimizationDto);
    expect(result.seamAllowanceMm).toBe(MAX_SEAM_ALLOWANCE_MM);
  });

  it.each([
    ['empty pieces', { pieces: [] }],
    ['negative seamAllowanceMm', { seamAllowanceMm: -1 }],
    [
      'seamAllowanceMm above max',
      { seamAllowanceMm: MAX_SEAM_ALLOWANCE_MM + 1 },
    ],
    [
      'cuttingAllowanceMm above max',
      { cuttingAllowanceMm: MAX_CUTTING_ALLOWANCE_MM + 1 },
    ],
    ['fabricWidthMm = 0', { fabricWidthMm: 0 }],
    ['fabricLengthMm above max', { fabricLengthMm: MAX_FABRIC_SIDE_MM + 1 }],
    [
      'direction = 360',
      {
        pieces: [{ ...validCreatePayload().pieces[0], direction: 360 }],
      },
    ],
    [
      'normalCount above MAX_PIECE_COPIES',
      {
        pieces: [
          {
            ...validCreatePayload().pieces[0],
            normalCount: MAX_PIECE_COPIES + 1,
          },
        ],
      },
    ],
    ['extra non-whitelisted property', { extra: true }],
  ])('rejects %s', async (_label, patch) => {
    await expect(
      validate({ ...validCreatePayload(), ...patch }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UpdateRunPlacementsDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, {
      type: 'body',
      metatype: UpdateRunPlacementsDto,
    });

  it('accepts valid placements with boolean isValid', async () => {
    const result = (await validate({
      placements: [{ index: 0, x: 10.5, y: 20.5 }],
      isValid: true,
    })) as UpdateRunPlacementsDto;

    expect(result).toBeInstanceOf(UpdateRunPlacementsDto);
    expect(result.placements).toEqual([{ index: 0, x: 10.5, y: 20.5 }]);
  });

  it.each([
    ['empty placements', { placements: [], isValid: true }],
    ['negative index', { placements: [{ index: -1, x: 0, y: 0 }], isValid: true }],
    ['non-boolean isValid', { placements: [{ index: 0, x: 0, y: 0 }], isValid: 'yes' }],
  ])('rejects %s', async (_label, payload) => {
    await expect(validate(payload)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe.each([
  ['SaveOptimizationDto', SaveOptimizationDto],
  ['RenameOptimizationDto', RenameOptimizationDto],
])('%s (ValidationPipe)', (_name, DtoClass) => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, { type: 'body', metatype: DtoClass });

  it('trims name and accepts 1..35 chars', async () => {
    const result = (await validate({ name: '  Summer Linen  ' })) as {
      name: string;
    };
    expect(result.name).toBe('Summer Linen');
  });

  it.each([
    ['whitespace only', { name: '   ' }],
    ['empty string', { name: '' }],
    ['> 35 chars', { name: 'a'.repeat(36) }],
    ['non-string', { name: 123 }],
  ])('rejects %s', async (_label, payload) => {
    await expect(validate(payload)).rejects.toBeInstanceOf(BadRequestException);
  });
});
