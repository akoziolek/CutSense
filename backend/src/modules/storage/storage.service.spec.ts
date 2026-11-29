import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageOperationFailedException } from '../../common/exceptions/storage-failed.exception.js';
import { StoragePaths, StorageService } from './storage.service.js';

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(),
}));

const makeConfigService = (env: Record<string, string | undefined>) =>
  ({
    getOrThrow: (key: string) => {
      const value = env[key];
      if (value === undefined) {
        throw new Error(`Missing config key: ${key}`);
      }
      return value;
    },
    get: (key: string, defaultValue?: string) =>
      env[key] !== undefined ? env[key] : defaultValue,
  }) as unknown as ConfigService;

const makeMulterFile = (
  overrides: Partial<Express.Multer.File> = {},
): Express.Multer.File =>
  ({
    fieldname: 'file',
    originalname: 'pattern.svg',
    encoding: '7bit',
    mimetype: 'image/svg+xml',
    buffer: Buffer.from('<svg/>'),
    size: 6,
    ...overrides,
  }) as Express.Multer.File;

describe('StoragePaths', () => {
  it('formats user-scoped folder prefixes', () => {
    expect(StoragePaths.avatar(42)).toBe('users/42/avatar');
    expect(StoragePaths.fabrics(42)).toBe('users/42/fabrics');
    expect(StoragePaths.patterns(42)).toBe('users/42/patterns');
  });
});

describe('StorageService', () => {
  const mockedGetSignedUrl = vi.mocked(getSignedUrl);
  let sendSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    sendSpy = vi
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValue({} as never);
  });

  describe('configuration', () => {
    it('throws when S3_BUCKET_NAME is missing', () => {
      expect(() => new StorageService(makeConfigService({}))).toThrow(
        'Missing config key: S3_BUCKET_NAME',
      );
    });

    it('enables forcePathStyle when S3_ENDPOINT is set and falls back to AWS/default config', async () => {
      const service = new StorageService(
        makeConfigService({
          S3_BUCKET_NAME: 'my-bucket',
          S3_ENDPOINT: 'http://s3:9000',
        }),
      );

      const client = (service as unknown as { s3Client: S3Client }).s3Client;
      expect(client.config.forcePathStyle).toBe(true);
      await expect(client.config.region()).resolves.toBe('eu-central-1');
      await expect(client.config.credentials()).resolves.toMatchObject({
        accessKeyId: 'test',
        secretAccessKey: 'test',
      });
    });

    it('respects explicit S3_REGION, S3_FORCE_PATH_STYLE, and S3 credentials', async () => {
      const service = new StorageService(
        makeConfigService({
          S3_BUCKET_NAME: 'prod-bucket',
          S3_REGION: 'us-east-1',
          S3_FORCE_PATH_STYLE: 'false',
          S3_ACCESS_KEY: 'ak',
          S3_SECRET_KEY: 'sk',
        }),
      );

      const client = (service as unknown as { s3Client: S3Client }).s3Client;
      expect(client.config.forcePathStyle).toBe(false);
      await expect(client.config.region()).resolves.toBe('us-east-1');
      await expect(client.config.credentials()).resolves.toMatchObject({
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
      });
    });
  });

  describe('uploadFile', () => {
    it('uploads buffer with content type to generated UUID key and returns key', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );
      const file = makeMulterFile({
        originalname: 'fabric.photo.png',
        mimetype: 'image/png',
        buffer: Buffer.from([1, 2, 3]),
      });

      const key = await service.uploadFile(file, 'users/7/fabrics');

      expect(key).toMatch(
        /^users\/7\/fabrics\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/,
      );
      expect(sendSpy).toHaveBeenCalledTimes(1);
      const command = sendSpy.mock.calls[0][0] as PutObjectCommand;
      expect(command).toBeInstanceOf(PutObjectCommand);
      expect(command.input).toEqual({
        Bucket: 'cutsense-bucket',
        Key: key,
        Body: file.buffer,
        ContentType: 'image/png',
      });
    });

    it('generates a plain UUID key without extension when originalname has no dot', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );

      const key = await service.uploadFile(
        makeMulterFile({ originalname: 'pattern' }),
        'users/7/patterns',
      );

      expect(key).toMatch(
        /^users\/7\/patterns\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
    });

    it('maps Error and non-Error S3 rejections to StorageOperationFailedException(upload)', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );
      sendSpy.mockRejectedValueOnce(new Error('network timeout'));
      await expect(
        service.uploadFile(makeMulterFile(), 'users/1/patterns'),
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(StorageOperationFailedException);
        const response = (err as StorageOperationFailedException).getResponse();
        expect(response).toMatchObject({
          message: 'Failed to upload file in storage',
          details: { operation: 'upload', details: 'network timeout' },
        });
        return true;
      });

      sendSpy.mockRejectedValueOnce('raw-failure');
      await expect(
        service.uploadFile(makeMulterFile(), 'users/1/patterns'),
      ).rejects.toSatisfy((err: unknown) => {
        expect(err).toBeInstanceOf(StorageOperationFailedException);
        const response = (err as StorageOperationFailedException).getResponse();
        expect(response).toMatchObject({
          details: { operation: 'upload', details: 'raw-failure' },
        });
        return true;
      });
    });
  });

  describe('generatePresignedUrl', () => {
    it('passes GetObjectCommand and default/custom expiresIn to getSignedUrl', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );
      mockedGetSignedUrl.mockResolvedValue(
        'https://s3.example.com/cutsense-bucket/file.png?sig=1',
      );

      const url = await service.generatePresignedUrl('users/7/avatar/a.png');
      expect(url).toBe(
        'https://s3.example.com/cutsense-bucket/file.png?sig=1',
      );
      const [, cmd, opts] = mockedGetSignedUrl.mock.calls[0];
      expect(cmd).toBeInstanceOf(GetObjectCommand);
      expect((cmd as GetObjectCommand).input).toEqual({
        Bucket: 'cutsense-bucket',
        Key: 'users/7/avatar/a.png',
      });
      expect(opts).toEqual({ expiresIn: 300 });

      await service.generatePresignedUrl('users/7/avatar/a.png', 900);
      expect(mockedGetSignedUrl.mock.calls[1][2]).toEqual({ expiresIn: 900 });
    });

    it('rewrites internalEndpoint to publicEndpoint only when both are configured', async () => {
      const bothSet = new StorageService(
        makeConfigService({
          S3_BUCKET_NAME: 'cutsense-bucket',
          S3_ENDPOINT: 'http://s3:9000',
          S3_PUBLIC_ENDPOINT: 'https://cdn.cutsense.app',
        }),
      );
      mockedGetSignedUrl.mockResolvedValue(
        'http://s3:9000/cutsense-bucket/a.png?X-Amz-Signature=abc',
      );

      await expect(bothSet.generatePresignedUrl('a.png')).resolves.toBe(
        'https://cdn.cutsense.app/cutsense-bucket/a.png?X-Amz-Signature=abc',
      );

      const onlyInternal = new StorageService(
        makeConfigService({
          S3_BUCKET_NAME: 'cutsense-bucket',
          S3_ENDPOINT: 'http://s3:9000',
        }),
      );
      await expect(onlyInternal.generatePresignedUrl('a.png')).resolves.toBe(
        'http://s3:9000/cutsense-bucket/a.png?X-Amz-Signature=abc',
      );
    });

    it('normalizes trailing slashes on S3_ENDPOINT and S3_PUBLIC_ENDPOINT when rewriting URLs', async () => {
      const service = new StorageService(
        makeConfigService({
          S3_BUCKET_NAME: 'cutsense-bucket',
          S3_ENDPOINT: 'http://s3:9000/',
          S3_PUBLIC_ENDPOINT: 'https://cdn.cutsense.app',
        }),
      );
      mockedGetSignedUrl.mockResolvedValue(
        'http://s3:9000/cutsense-bucket/a.png?X-Amz-Signature=abc',
      );

      await expect(service.generatePresignedUrl('a.png')).resolves.toBe(
        'https://cdn.cutsense.app/cutsense-bucket/a.png?X-Amz-Signature=abc',
      );
    });

    it('maps getSignedUrl failures to StorageOperationFailedException(read)', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );
      mockedGetSignedUrl.mockRejectedValueOnce(new Error('signing failed'));

      await expect(service.generatePresignedUrl('a.png')).rejects.toSatisfy(
        (err: unknown) => {
          expect(err).toBeInstanceOf(StorageOperationFailedException);
          expect(
            (err as StorageOperationFailedException).getResponse(),
          ).toMatchObject({
            message: 'Failed to read file in storage',
            details: { operation: 'read', details: 'signing failed' },
          });
          return true;
        },
      );
    });
  });

  describe('generatePresignedUrls', () => {
    it('returns an empty Map for an empty key list', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );

      const result = await service.generatePresignedUrls([]);

      expect(result).toBeInstanceOf(Map);
      expect(result.size).toBe(0);
      expect(mockedGetSignedUrl).not.toHaveBeenCalled();
    });

    it('deduplicates keys and falls back to raw key on partial signing failure', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );
      mockedGetSignedUrl
        .mockResolvedValueOnce('https://signed.example/k1')
        .mockRejectedValueOnce(new Error('boom'));

      const result = await service.generatePresignedUrls(['k1', 'k2', 'k1'], 60);

      expect(mockedGetSignedUrl).toHaveBeenCalledTimes(2);
      expect(mockedGetSignedUrl.mock.calls[0][2]).toEqual({ expiresIn: 60 });
      expect(result.get('k1')).toBe('https://signed.example/k1');
      expect(result.get('k2')).toBe('k2');
      expect(result.size).toBe(2);
    });
  });

  describe('deleteFile', () => {
    it('sends DeleteObjectCommand with bucket and key', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );

      await service.deleteFile('users/7/patterns/p.svg');

      expect(sendSpy).toHaveBeenCalledTimes(1);
      const command = sendSpy.mock.calls[0][0] as DeleteObjectCommand;
      expect(command).toBeInstanceOf(DeleteObjectCommand);
      expect(command.input).toEqual({
        Bucket: 'cutsense-bucket',
        Key: 'users/7/patterns/p.svg',
      });
    });

    it('maps Error and non-Error S3 rejections to StorageOperationFailedException(delete)', async () => {
      const service = new StorageService(
        makeConfigService({ S3_BUCKET_NAME: 'cutsense-bucket' }),
      );
      sendSpy.mockRejectedValueOnce(new Error('access denied'));

      await expect(service.deleteFile('k1')).rejects.toSatisfy(
        (err: unknown) => {
          expect(err).toBeInstanceOf(StorageOperationFailedException);
          expect(
            (err as StorageOperationFailedException).getResponse(),
          ).toMatchObject({
            message: 'Failed to delete file in storage',
            details: { operation: 'delete', details: 'access denied' },
          });
          return true;
        },
      );

      sendSpy.mockRejectedValueOnce(503);
      await expect(service.deleteFile('k1')).rejects.toSatisfy(
        (err: unknown) => {
          expect(err).toBeInstanceOf(StorageOperationFailedException);
          expect(
            (err as StorageOperationFailedException).getResponse(),
          ).toMatchObject({
            details: { operation: 'delete', details: '503' },
          });
          return true;
        },
      );
    });
  });
});
