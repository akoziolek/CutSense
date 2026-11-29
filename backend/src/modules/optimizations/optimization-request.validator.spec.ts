import { describe, expect, it } from 'vitest';
import { RequestValidationException } from '../../common/exceptions/request-validation.exception.js';
import type { CreateOptimizationDto } from './dto/create-optimization.dto.js';
import { MAX_TOTAL_COPIES } from './optimizations.constants.js';
import { assertValidOptimizationRequest } from './optimization-request.validator.js';

const baseDto = (
  overrides: Partial<CreateOptimizationDto> = {},
): CreateOptimizationDto => ({
  patternId: 17,
  algorithmId: 1,
  fabricWidthMm: 1400,
  fabricLengthMm: 2000,
  seamAllowanceMm: 5,
  cuttingAllowanceMm: 20,
  pieces: [
    {
      patternPieceId: 1,
      normalCount: 1,
      mirroredCount: 0,
      direction: 0,
      twoWay: false,
    },
  ],
  ...overrides,
});

describe('assertValidOptimizationRequest', () => {
  it('accepts valid custom-fabric requests for guests and library-fabric requests for users', () => {
    expect(() => assertValidOptimizationRequest(baseDto())).not.toThrow();
    expect(() =>
      assertValidOptimizationRequest(
        baseDto({
          fabricId: 9,
          fabricWidthMm: undefined,
          fabricLengthMm: undefined,
        }),
        42,
      ),
    ).not.toThrow();
  });

  it('rejects guests using a library fabricId (including 0)', () => {
    expect(() =>
      assertValidOptimizationRequest(
        baseDto({
          fabricId: 0,
          fabricWidthMm: undefined,
          fabricLengthMm: undefined,
        }),
      ),
    ).toThrow(RequestValidationException);
  });

  it('rejects mixing fabricId with custom fabricWidthMm or fabricLengthMm', () => {
    expect(() =>
      assertValidOptimizationRequest(
        baseDto({ fabricId: 9, fabricWidthMm: 1000, fabricLengthMm: undefined }),
        42,
      ),
    ).toThrow(RequestValidationException);

    expect(() =>
      assertValidOptimizationRequest(
        baseDto({ fabricId: 9, fabricWidthMm: undefined, fabricLengthMm: 2000 }),
        42,
      ),
    ).toThrow(RequestValidationException);
  });

  it('rejects missing fabricId when either custom width or length is missing', () => {
    expect(() =>
      assertValidOptimizationRequest(baseDto({ fabricWidthMm: undefined })),
    ).toThrow(RequestValidationException);
    expect(() =>
      assertValidOptimizationRequest(baseDto({ fabricLengthMm: undefined })),
    ).toThrow(RequestValidationException);
  });

  it('rejects a piece with zero total copies (normalCount + mirroredCount < 1)', () => {
    expect(() =>
      assertValidOptimizationRequest(
        baseDto({
          pieces: [
            {
              patternPieceId: 1,
              normalCount: 0,
              mirroredCount: 0,
              direction: 0,
              twoWay: false,
            },
          ],
        }),
      ),
    ).toThrow(RequestValidationException);
  });

  it('enforces MAX_TOTAL_COPIES boundary (500 accepted, 501 rejected)', () => {
    const atLimit = baseDto({
      pieces: [
        {
          patternPieceId: 1,
          normalCount: MAX_TOTAL_COPIES,
          mirroredCount: 0,
          direction: 0,
          twoWay: false,
        },
      ],
    });
    expect(() => assertValidOptimizationRequest(atLimit)).not.toThrow();

    const overLimit = baseDto({
      pieces: [
        {
          patternPieceId: 1,
          normalCount: MAX_TOTAL_COPIES,
          mirroredCount: 0,
          direction: 0,
          twoWay: false,
        },
        {
          patternPieceId: 2,
          normalCount: 0,
          mirroredCount: 1,
          direction: 0,
          twoWay: false,
        },
      ],
    });
    expect(() => assertValidOptimizationRequest(overLimit)).toThrow(
      RequestValidationException,
    );
  });
});
