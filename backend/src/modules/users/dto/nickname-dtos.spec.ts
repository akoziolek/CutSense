import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CheckNicknameDto } from './check-nickname.dto.js';
import { UpdateUserDto } from './update-user.dto.js';

const createPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

describe.each([
  ['CheckNicknameDto', CheckNicknameDto],
  ['UpdateUserDto', UpdateUserDto],
])('%s (ValidationPipe)', (_name, DtoClass) => {
  const validatePayload = (payload: unknown) =>
    createPipe().transform(payload, { type: 'body', metatype: DtoClass });

  it.each([
    ['abc', 'abc'],
    ['a'.repeat(20), 'a'.repeat(20)],
    ['User_123', 'User_123'],
    ['  Ala_1  ', 'Ala_1'],
    [`  ${'a'.repeat(20)}  `, 'a'.repeat(20)],
  ])('accepts and trims %j -> %j', async (input, expected) => {
    const result = (await validatePayload({ nickname: input })) as {
      nickname: string;
    };
    expect(result).toBeInstanceOf(DtoClass);
    expect(result.nickname).toBe(expected);
  });

  it.each([
    ['too short (2 chars)', 'ab'],
    ['too short after trim', '  ab  '],
    ['whitespace only', '   '],
    ['empty string', ''],
    ['too long (21 chars)', 'a'.repeat(21)],
    ['contains hyphen', 'ala-1'],
    ['contains dot', 'ala.1'],
    ['contains space', 'ala kot'],
    ['contains @', 'ala@'],
    ['contains unicode', 'zażółć'],
  ])('rejects invalid nickname (%s)', async (_label, nickname) => {
    await expect(validatePayload({ nickname })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each([
    ['missing field', {}],
    ['undefined', { nickname: undefined }],
    ['null', { nickname: null }],
    ['number', { nickname: 123 }],
    ['object', { nickname: { value: 'abc' } }],
    ['non-whitelisted extra property', { nickname: 'Ala_1', extra: true }],
  ])('rejects %s', async (_label, payload) => {
    await expect(validatePayload(payload)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
