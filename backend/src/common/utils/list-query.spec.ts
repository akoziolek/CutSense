import { describe, expect, it } from 'vitest';
import { RequestValidationException } from '../exceptions/request-validation.exception.js';
import { assertDateRange, likeTerm } from './list-query.js';

describe('list-query utils', () => {
  describe('likeTerm', () => {
    it('returns undefined for undefined, empty, or whitespace-only strings', () => {
      expect(likeTerm(undefined)).toBeUndefined();
      expect(likeTerm('')).toBeUndefined();
      expect(likeTerm('   ')).toBeUndefined();
    });

    it('trims whitespace and escapes LIKE wildcards (\\, %, _)', () => {
      expect(likeTerm('  50%_\\cotton  ')).toBe('%50\\%\\_\\\\cotton%');
    });
  });

  describe('assertDateRange', () => {
    it('allows equal dates and one-sided ranges', () => {
      expect(() =>
        assertDateRange('2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z'),
      ).not.toThrow();
      expect(() =>
        assertDateRange('2026-03-01T00:00:00Z', undefined),
      ).not.toThrow();
      expect(() =>
        assertDateRange(undefined, '2026-03-01T00:00:00Z'),
      ).not.toThrow();
    });

    it('throws RequestValidationException when createdFrom > createdTo', () => {
      expect(() =>
        assertDateRange('2026-03-10T00:00:00Z', '2026-03-01T00:00:00Z'),
      ).toThrow(RequestValidationException);
    });
  });
});
