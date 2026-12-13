import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreateFabricDto } from './create-fabric.dto.js';
import { EditFabricDto } from './edit-fabric.dto.js';

const createPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

const validCreatePayload = () => ({
  name: 'Cotton canvas',
  boundary: JSON.stringify([
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
    { x: 1000, y: 1500 },
  ]),
  grainline: '-90',
  imageWidthMm: '600',
  imageHeightMm: '400',
  description: 'Durable cotton',
  tagIds: '[1, 2]',
});

describe('CreateFabricDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, { type: 'body', metatype: CreateFabricDto });

  it('parses JSON boundary/tagIds, coerces dimensions, and normalizes grainline', async () => {
    const result = (await validate(validCreatePayload())) as CreateFabricDto;

    expect(result).toBeInstanceOf(CreateFabricDto);
    expect(result.boundary).toHaveLength(3);
    expect(result.grainline).toBe(270);
    expect(result.imageWidthMm).toBe(600);
    expect(result.imageHeightMm).toBe(400);
    expect(result.tagIds).toEqual([1, 2]);
  });

  it('normalizes 360 and fractional grainline values', async () => {
    const a = (await validate({
      ...validCreatePayload(),
      grainline: 360,
    })) as CreateFabricDto;
    expect(a.grainline).toBe(0);

    const b = (await validate({
      ...validCreatePayload(),
      grainline: 90.4,
    })) as CreateFabricDto;
    expect(b.grainline).toBe(90);
  });

  it.each([
    ['empty name', { name: '' }],
    ['name > 35 chars', { name: 'a'.repeat(36) }],
    ['invalid boundary JSON', { boundary: '[bad' }],
    [
      '< 3 boundary points',
      { boundary: JSON.stringify([{ x: 0, y: 0 }, { x: 10, y: 0 }]) },
    ],
    ['non-numeric grainline', { grainline: 'abc' }],
    ['imageWidthMm = 0', { imageWidthMm: 0 }],
    ['negative imageHeightMm', { imageHeightMm: -10 }],
    ['description > 400 chars', { description: 'a'.repeat(401) }],
    ['non-positive tagId', { tagIds: '[0]' }],
    ['more than 20 tagIds', { tagIds: JSON.stringify(Array.from({ length: 21 }, (_, i) => i + 1)) }],
    ['extra non-whitelisted property', { extra: true }],
  ])('rejects %s', async (_label, patch) => {
    await expect(
      validate({ ...validCreatePayload(), ...patch }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('EditFabricDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, { type: 'body', metatype: EditFabricDto });

  it('parses JSON-encoded tagIds string', async () => {
    const result = (await validate({
      name: 'Linen',
      tagIds: '[3, 5]',
    })) as EditFabricDto;

    expect(result).toBeInstanceOf(EditFabricDto);
    expect(result.tagIds).toEqual([3, 5]);
  });

  it.each([
    ['empty name', { name: '' }],
    ['name > 35 chars', { name: 'a'.repeat(36) }],
    ['description > 400 chars', { description: 'a'.repeat(401) }],
    ['malformed tagIds JSON', { tagIds: '[1,' }],
    ['non-positive tagId', { tagIds: [0] }],
    ['more than 20 tagIds', { tagIds: Array.from({ length: 21 }, (_, i) => i + 1) }],
    ['extra non-whitelisted property', { extra: 'x' }],
  ])('rejects %s', async (_label, payload) => {
    await expect(validate(payload)).rejects.toBeInstanceOf(BadRequestException);
  });
});
