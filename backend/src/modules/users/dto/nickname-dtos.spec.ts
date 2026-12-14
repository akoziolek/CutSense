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
    createPipe().transform(payload, {
      type: 'body',
      metatype: DtoClass,
    });

  describe('valid nicknames', () => {
    it.each([
      ['minimum length', 'abc', 'abc'],
      ['maximum length', 'a'.repeat(20), 'a'.repeat(20)],
      ['letters, numbers and underscore', 'User_123', 'User_123'],
      ['hyphen', 'Ala-1', 'Ala-1'],
      ['dot', 'Ala.1', 'Ala.1'],
      ['leading and trailing whitespace', '  Ala_1  ', 'Ala_1'],
      [
        'whitespace around maximum length',
        `  ${'a'.repeat(20)}  `,
        'a'.repeat(20),
      ],
    ])('accepts %s: %j -> %j', async (_label, input, expected) => {
      const result = (await validatePayload({
        nickname: input,
      })) as { nickname: string };

      expect(result).toBeInstanceOf(DtoClass);
      expect(result.nickname).toBe(expected);
    });
  });

  describe('invalid nicknames', () => {
    it.each([
      ['too short (2 chars)', 'ab'],
      ['too short after trim', '  ab  '],
      ['whitespace only', '   '],
      ['empty string', ''],
      ['too long (21 chars)', 'a'.repeat(21)],
      ['contains space', 'ala kot'],
      ['contains @', 'ala@'],
      ['contains unicode', 'zażółć'],
      ['contains emoji', 'ala😀'],
    ])('rejects %s', async (_label, nickname) => {
      await expect(validatePayload({ nickname })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('invalid payloads', () => {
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
});
