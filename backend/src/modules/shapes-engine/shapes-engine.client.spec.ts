import 'reflect-metadata';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExternalServiceException } from '../../common/exceptions/external-service.exception.js';
import { RequestValidationException } from '../../common/exceptions/request-validation.exception.js';
import { ShapeEngineResponseDto } from './dto/shapes-engine-response.dto.js';
import { ShapesEngineClient } from './shapes-engine.client.js';

const makeConfigService = (env: Record<string, string | undefined>) =>
  ({
    getOrThrow: (key: string) => {
      const value = env[key];
      if (value === undefined) {
        throw new Error(`Missing config key: ${key}`);
      }
      return value;
    },
  }) as unknown as ConfigService;

const makePicture = (
  overrides: Partial<Express.Multer.File> = {},
): Express.Multer.File =>
  ({
    fieldname: 'picture',
    originalname: 'sample.png',
    encoding: '7bit',
    mimetype: 'image/png',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    size: 4,
    ...overrides,
  }) as Express.Multer.File;

const validPayload = {
  shapes: [
    [
      { pctX: 0, pctY: 0 },
      { pctX: 100, pctY: 0 },
      { pctX: 50, pctY: 100 },
    ],
  ],
  imageWidth: 800,
  imageHeight: 600,
  pxPerMm: 8,
  arucoDetected: true,
  rectifiedImageBase64: null,
};

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  }) as unknown as Response;

describe('ShapesEngineClient', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const createClient = (
    url = 'http://shapes-engine:8000/',
    apiKey = 'secret-key',
  ) =>
    new ShapesEngineClient(
      makeConfigService({
        SHAPES_ENGINE_URL: url,
        INTERNAL_API_KEY: apiKey,
      }),
    );

  describe('configuration', () => {
    it('throws when SHAPES_ENGINE_URL or INTERNAL_API_KEY is missing', () => {
      expect(
        () =>
          new ShapesEngineClient(
            makeConfigService({ INTERNAL_API_KEY: 'key' }),
          ),
      ).toThrow('Missing config key: SHAPES_ENGINE_URL');

      expect(
        () =>
          new ShapesEngineClient(
            makeConfigService({ SHAPES_ENGINE_URL: 'http://shapes:8000' }),
          ),
      ).toThrow('Missing config key: INTERNAL_API_KEY');
    });
  });

  describe('analyzeBoundary', () => {
    it('strips trailing slash, sends POST with binary body and auth header, and returns validated DTO instance', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, validPayload));
      const client = createClient('http://shapes-engine:8000/', 'my-api-key');
      const picture = makePicture();

      const result = await client.analyzeBoundary(
        'analyze-pattern',
        picture,
        ShapeEngineResponseDto,
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('http://shapes-engine:8000/analyze-pattern');
      expect(init?.method).toBe('POST');
      expect(init?.headers).toEqual({
        'Content-Type': 'image/png',
        'X-API-KEY': 'my-api-key',
      });
      expect(init?.body).toEqual(new Uint8Array(picture.buffer));
      expect(init?.signal).toBeInstanceOf(AbortSignal);

      expect(result).toBeInstanceOf(ShapeEngineResponseDto);
      expect(result).toEqual(validPayload);
    });

    it('maps fetch Error rejections (e.g., timeout/network) to ExternalServiceException with message', async () => {
      fetchMock.mockRejectedValueOnce(new Error('The operation timed out'));
      const client = createClient();

      await expect(
        client.analyzeBoundary(
          'analyze-fabric',
          makePicture(),
          ShapeEngineResponseDto,
        ),
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(ExternalServiceException);
        expect((err as ExternalServiceException).message).toBe(
          'Shape analysis service is unavailable: The operation timed out',
        );
        return true;
      });
    });

    it('maps non-Error fetch rejections to generic ExternalServiceException', async () => {
      fetchMock.mockRejectedValueOnce('socket hang up');
      const client = createClient();

      await expect(
        client.analyzeBoundary(
          'analyze-fabric',
          makePicture(),
          ShapeEngineResponseDto,
        ),
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(ExternalServiceException);
        expect((err as ExternalServiceException).message).toBe(
          'Shape analysis service is unavailable.',
        );
        return true;
      });
    });

    it('maps invalid JSON body to ExternalServiceException', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockRejectedValue(new SyntaxError('Unexpected token')),
      } as unknown as Response);
      const client = createClient();

      await expect(
        client.analyzeBoundary(
          'analyze-fabric',
          makePicture(),
          ShapeEngineResponseDto,
        ),
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(ExternalServiceException);
        expect((err as ExternalServiceException).message).toBe(
          'Shape analysis returned an invalid response.',
        );
        return true;
      });
    });

    it.each([400, 413, 422])(
      'maps upstream %i to RequestValidationException using payload.detail or fallback',
      async (status) => {
        fetchMock.mockResolvedValueOnce(
          jsonResponse(status, { detail: 'Image has no detectable contour' }),
        );
        const client = createClient();

        await expect(
          client.analyzeBoundary(
            'analyze-fabric',
            makePicture(),
            ShapeEngineResponseDto,
          ),
        ).rejects.toSatisfy((err: unknown) => {
          expect(err).toBeInstanceOf(RequestValidationException);
          expect((err as RequestValidationException).message).toBe(
            'Image has no detectable contour',
          );
          return true;
        });

        fetchMock.mockResolvedValueOnce(jsonResponse(status, { detail: 123 }));
        await expect(
          client.analyzeBoundary(
            'analyze-fabric',
            makePicture(),
            ShapeEngineResponseDto,
          ),
        ).rejects.toSatisfy((err: unknown) => {
          expect(err).toBeInstanceOf(RequestValidationException);
          expect((err as RequestValidationException).message).toBe(
            'Shape analysis failed.',
          );
          return true;
        });
      },
    );

    it.each([401, 403])(
      'maps upstream %i to ExternalServiceException authentication failure',
      async (status) => {
        fetchMock.mockResolvedValueOnce(
          jsonResponse(status, { detail: 'Invalid API key' }),
        );
        const client = createClient();

        await expect(
          client.analyzeBoundary(
            'analyze-fabric',
            makePicture(),
            ShapeEngineResponseDto,
          ),
        ).rejects.toSatisfy((err: unknown) => {
          expect(err).toBeInstanceOf(ExternalServiceException);
          expect((err as ExternalServiceException).message).toBe(
            'Shape analysis service authentication failed.',
          );
          return true;
        });
      },
    );

    it.each([500, 502, 503])(
      'maps upstream %i to ExternalServiceException with detail or fallback',
      async (status) => {
        fetchMock.mockResolvedValueOnce(
          jsonResponse(status, { detail: 'Worker crashed' }),
        );
        const client = createClient();

        await expect(
          client.analyzeBoundary(
            'analyze-fabric',
            makePicture(),
            ShapeEngineResponseDto,
          ),
        ).rejects.toSatisfy((err: unknown) => {
          expect(err).toBeInstanceOf(ExternalServiceException);
          expect((err as ExternalServiceException).message).toBe(
            'Worker crashed',
          );
          return true;
        });

        fetchMock.mockResolvedValueOnce(jsonResponse(status, {}));
        await expect(
          client.analyzeBoundary(
            'analyze-fabric',
            makePicture(),
            ShapeEngineResponseDto,
          ),
        ).rejects.toSatisfy((err: unknown) => {
          expect(err).toBeInstanceOf(ExternalServiceException);
          expect((err as ExternalServiceException).message).toBe(
            'Shape analysis failed.',
          );
          return true;
        });
      },
    );

    it.each([
      ['empty shapes array', { ...validPayload, shapes: [] }],
      ['zero imageWidth', { ...validPayload, imageWidth: 0 }],
      ['float imageHeight', { ...validPayload, imageHeight: 600.5 }],
      [
        'out-of-range pctX (< 0)',
        {
          ...validPayload,
          shapes: [[{ pctX: -0.1, pctY: 50 }]],
        },
      ],
      [
        'out-of-range pctY (> 100)',
        {
          ...validPayload,
          shapes: [[{ pctX: 50, pctY: 100.1 }]],
        },
      ],
      [
        'non-whitelisted extra property',
        { ...validPayload, unexpected: 'field' },
      ],
    ])(
      'throws ExternalServiceException when response DTO validation fails (%s)',
      async (_label, invalidBody) => {
        fetchMock.mockResolvedValueOnce(jsonResponse(200, invalidBody));
        const client = createClient();

        await expect(
          client.analyzeBoundary(
            'analyze-fabric',
            makePicture(),
            ShapeEngineResponseDto,
          ),
        ).rejects.toSatisfy((err: unknown) => {
          expect(err).toBeInstanceOf(ExternalServiceException);
          expect((err as ExternalServiceException).message).toBe(
            'Shape analysis returned an invalid boundary.',
          );
          return true;
        });
      },
    );
  });
});
