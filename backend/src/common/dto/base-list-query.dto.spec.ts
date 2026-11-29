import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { BaseListQueryDto, FilterableListQueryDto } from './base-list-query.dto.js';

const createPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

describe('BaseListQueryDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, {
      type: 'query',
      metatype: BaseListQueryDto,
    });

  it('applies defaults and coerces string numbers', async () => {
    const defaults = (await validate({})) as BaseListQueryDto;
    expect(defaults.page).toBe(1);
    expect(defaults.limit).toBe(12);

    const coerced = (await validate({
      page: '3',
      limit: '50',
    })) as BaseListQueryDto;
    expect(coerced.page).toBe(3);
    expect(coerced.limit).toBe(50);
  });

  it.each([
    ['page = 0', { page: 0 }],
    ['limit = 0', { limit: 0 }],
    ['limit = 51', { limit: 51 }],
    ['non-integer page', { page: 1.5 }],
  ])('rejects %s', async (_label, query) => {
    await expect(validate(query)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('FilterableListQueryDto (ValidationPipe)', () => {
  const validate = (payload: unknown) =>
    createPipe().transform(payload, {
      type: 'query',
      metatype: FilterableListQueryDto,
    });

  it('trims q (whitespace -> undefined), parses favourite booleans, and deduplicates tagIds', async () => {
    const emptyQ = (await validate({
      q: '   ',
      favourite: 'false',
      tagIds: '1,2,1',
    })) as FilterableListQueryDto;
    expect(emptyQ.q).toBeUndefined();
    expect(emptyQ.favourite).toBe(false);
    expect(emptyQ.tagIds).toEqual([1, 2]);

    const arrayTags = (await validate({
      q: '  linen  ',
      favourite: 'true',
      tagIds: ['3', '4', '3'],
      createdFrom: '2026-03-01T00:00:00.000Z',
    })) as FilterableListQueryDto;
    expect(arrayTags.q).toBe('linen');
    expect(arrayTags.favourite).toBe(true);
    expect(arrayTags.tagIds).toEqual([3, 4]);
  });

  it.each([
    ['q > 100 chars', { q: 'a'.repeat(101) }],
    ['invalid favourite string', { favourite: 'maybe' }],
    ['invalid createdFrom', { createdFrom: 'not-a-date' }],
    ['tagIds with 0', { tagIds: '0,1' }],
    [
      'tagIds > 20 items',
      { tagIds: Array.from({ length: 21 }, (_, i) => String(i + 1)) },
    ],
  ])('rejects %s', async (_label, query) => {
    await expect(validate(query)).rejects.toBeInstanceOf(BadRequestException);
  });
});
