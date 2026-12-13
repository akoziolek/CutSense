import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreatePatternDto } from './create-pattern.dto.js';
import { EditPatternDto } from './edit-pattern.dto.js';
import { SetRatingDto } from './pattern-rating.dto.js';
import { PatternSize, PatternVisibility } from './pattern.enum.js';

const createPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

const validCreatePayload = () => ({
  name: '  Summer Dress  ',
  size: PatternSize.M,
  visibility: PatternVisibility.PUBLIC,
  tags: JSON.stringify(['summer', 'dress']),
  images: JSON.stringify([{ imageWidthMm: 800, imageHeightMm: 600 }]),
  pieces: JSON.stringify([
    {
      imageIndex: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 50, y: 100 },
      ],
      grainline: -90,
      normal: 2,
      mirrored: 1,
    },
  ]),
});

describe('CreatePatternDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, { type: 'body', metatype: CreatePatternDto });

  it('trims name, parses JSON arrays, and normalizes negative/wrapped grainline', async () => {
    const result = (await validate(validCreatePayload())) as CreatePatternDto;

    expect(result).toBeInstanceOf(CreatePatternDto);
    expect(result.name).toBe('Summer Dress');
    expect(result.tags).toEqual(['summer', 'dress']);
    expect(result.images).toEqual([{ imageWidthMm: 800, imageHeightMm: 600 }]);
    expect(result.pieces[0].grainline).toBe(270);
  });

  it('normalizes 360 and fractional grainline values', async () => {
    const payload = {
      ...validCreatePayload(),
      pieces: JSON.stringify([
        {
          imageIndex: 0,
          points: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 10 },
          ],
          grainline: 360,
          normal: 1,
          mirrored: 0,
        },
        {
          imageIndex: 0,
          points: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 10 },
          ],
          grainline: 90.4,
          normal: 1,
          mirrored: 0,
        },
      ]),
    };

    const result = (await validate(payload)) as CreatePatternDto;
    expect(result.pieces[0].grainline).toBe(0);
    expect(result.pieces[1].grainline).toBe(90);
  });

  it.each([
    ['whitespace-only name', { name: '   ' }],
    ['name > 35 chars', { name: 'a'.repeat(36) }],
    ['invalid JSON tags', { tags: '[bad' }],
    ['too many tags (> 20)', { tags: JSON.stringify(Array(21).fill('tag')) }],
    ['tag > 20 chars', { tags: JSON.stringify(['a'.repeat(21)]) }],
    ['empty images array', { images: JSON.stringify([]) }],
    [
      'too many images (> 10)',
      {
        images: JSON.stringify(
          Array.from({ length: 11 }, () => ({
            imageWidthMm: 800,
            imageHeightMm: 600,
          })),
        ),
      },
    ],
    [
      'non-positive image dimension',
      { images: JSON.stringify([{ imageWidthMm: 0, imageHeightMm: 100 }]) },
    ],
    ['empty pieces array', { pieces: JSON.stringify([]) }],
    [
      'piece with < 3 points',
      {
        pieces: JSON.stringify([
          {
            imageIndex: 0,
            points: [
              { x: 0, y: 0 },
              { x: 10, y: 0 },
            ],
            grainline: 0,
            normal: 1,
            mirrored: 0,
          },
        ]),
      },
    ],
    [
      'non-numeric grainline',
      {
        pieces: JSON.stringify([
          {
            imageIndex: 0,
            points: [
              { x: 0, y: 0 },
              { x: 10, y: 0 },
              { x: 10, y: 10 },
            ],
            grainline: 'abc',
            normal: 1,
            mirrored: 0,
          },
        ]),
      },
    ],
    [
      'piece normal > 99',
      {
        pieces: JSON.stringify([
          {
            imageIndex: 0,
            points: [
              { x: 0, y: 0 },
              { x: 10, y: 0 },
              { x: 10, y: 10 },
            ],
            grainline: 0,
            normal: 100,
            mirrored: 0,
          },
        ]),
      },
    ],
  ])('rejects %s', async (_label, patch) => {
    await expect(
      validate({ ...validCreatePayload(), ...patch }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('EditPatternDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, { type: 'body', metatype: EditPatternDto });

  it('parses JSON-encoded tagIds string into integer array', async () => {
    const result = (await validate({
      name: 'Updated',
      tagIds: '["1","2"]',
    })) as EditPatternDto;

    expect(result).toBeInstanceOf(EditPatternDto);
    expect(result.tagIds).toEqual([1, 2]);
  });

  it.each([
    ['malformed tagIds JSON', { tagIds: '[1,' }],
    ['non-array tagIds JSON', { tagIds: '{"id":1}' }],
    ['non-positive tagId', { tagIds: [0] }],
    ['more than 20 tagIds', { tagIds: Array.from({ length: 21 }, (_, i) => i + 1) }],
    ['float tagId', { tagIds: [1.5] }],
    ['empty name', { name: '' }],
    ['description > 400 chars', { description: 'a'.repeat(401) }],
    ['invalid size enum', { size: 'XXXL' }],
    ['invalid visibility enum', { visibility: 'HIDDEN' }],
  ])('rejects %s', async (_label, payload) => {
    await expect(validate(payload)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('SetRatingDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, { type: 'body', metatype: SetRatingDto });

  it.each([1, 5])('accepts boundary rating %i', async (rating) => {
    const result = (await validate({ rating })) as SetRatingDto;
    expect(result.rating).toBe(rating);
  });

  it.each([0, 6, 3.5, '4', null, undefined])(
    'rejects invalid rating %j',
    async (rating) => {
      await expect(validate({ rating })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    },
  );
});
