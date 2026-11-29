import { ValidationPipe, type ArgumentsHost } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter.js';
import { AuthenticationRequiredException } from '../../common/exceptions/authentication-required.exception.js';
import { ResourceConflictException } from '../../common/exceptions/resource-conflict.exception.js';
import { ResourceNotFoundException } from '../../common/exceptions/resource-not-found.exception.js';
import { CheckNicknameDto } from './dto/check-nickname.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersController } from './users.controller.js';
import type { UsersService } from './users.service.js';

const createPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

const runExceptionFilter = (exception: unknown, method: string, url: string) => {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method, url }),
    }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);
  return {
    statusCode: status.mock.calls[0][0] as number,
    body: json.mock.calls[0][0] as Record<string, unknown>,
  };
};

describe('UsersController', () => {
  let usersService: {
    getProfileById: ReturnType<typeof vi.fn>;
    nicknameExists: ReturnType<typeof vi.fn>;
    updateUser: ReturnType<typeof vi.fn>;
  };
  let controller: UsersController;

  beforeEach(() => {
    usersService = {
      getProfileById: vi.fn(),
      nicknameExists: vi.fn(),
      updateUser: vi.fn(),
    };
    controller = new UsersController(usersService as unknown as UsersService);
  });

  describe('GET /users/me (me)', () => {
    it('returns user profile when found', async () => {
      const profile = { id: 7, nickname: 'Ala_K', email: 'ala@example.com' };
      usersService.getProfileById.mockResolvedValue(profile);

      await expect(controller.me({ id: 7 })).resolves.toEqual(profile);
      expect(usersService.getProfileById).toHaveBeenCalledWith(7);
    });

    it('throws AuthenticationRequiredException (401 UNAUTHORIZED) when user record is missing', async () => {
      usersService.getProfileById.mockResolvedValue(null);

      let caught: unknown;
      try {
        await controller.me({ id: 7 });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(AuthenticationRequiredException);
      expect(runExceptionFilter(caught, 'GET', '/v1/users/me')).toMatchObject({
        statusCode: 401,
        body: {
          statusCode: 401,
          errorCode: 'UNAUTHORIZED',
          message: 'User not found',
        },
      });
    });
  });

  describe('GET /users/check-nickname (checkNickname)', () => {
    it('returns { available: true } when nickname does not exist and trims query via ValidationPipe', async () => {
      usersService.nicknameExists.mockResolvedValue(false);
      const query = (await createPipe().transform(
        { nickname: '  Free_Nick  ' },
        { type: 'query', metatype: CheckNicknameDto },
      )) as CheckNicknameDto;

      await expect(controller.checkNickname(query)).resolves.toEqual({
        available: true,
      });
      expect(usersService.nicknameExists).toHaveBeenCalledWith('Free_Nick');
    });

    it('returns { available: false } when nickname already exists', async () => {
      usersService.nicknameExists.mockResolvedValue(true);

      await expect(
        controller.checkNickname({ nickname: 'Taken_Nick' }),
      ).resolves.toEqual({ available: false });
    });

    it('maps ValidationPipe failure on invalid query to 400 VALIDATION_ERROR', async () => {
      let caught: unknown;
      try {
        await createPipe().transform(
          { nickname: 'ab', extra: 'nope' },
          { type: 'query', metatype: CheckNicknameDto },
        );
      } catch (err) {
        caught = err;
      }

      expect(
        runExceptionFilter(caught, 'GET', '/v1/users/check-nickname'),
      ).toMatchObject({
        statusCode: 400,
        body: {
          statusCode: 400,
          errorCode: 'VALIDATION_ERROR',
        },
      });
      expect(usersService.nicknameExists).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /users/me (updateMe)', () => {
    it('trims body via ValidationPipe and delegates to updateUser', async () => {
      const updated = { id: 7, nickname: 'New_Nick', email: 'ala@example.com' };
      usersService.updateUser.mockResolvedValue(updated);
      const dto = (await createPipe().transform(
        { nickname: '  New_Nick  ' },
        { type: 'body', metatype: UpdateUserDto },
      )) as UpdateUserDto;

      await expect(controller.updateMe(dto, { id: 7 })).resolves.toEqual(
        updated,
      );
      expect(usersService.updateUser).toHaveBeenCalledWith(
        expect.objectContaining({ nickname: 'New_Nick' }),
        7,
      );
    });

    it('maps ValidationPipe failure on invalid or extra fields to 400 VALIDATION_ERROR', async () => {
      let caught: unknown;
      try {
        await createPipe().transform(
          { nickname: 'bad-nick', role: 'admin' },
          { type: 'body', metatype: UpdateUserDto },
        );
      } catch (err) {
        caught = err;
      }

      expect(runExceptionFilter(caught, 'PATCH', '/v1/users/me')).toMatchObject(
        {
          statusCode: 400,
          body: {
            statusCode: 400,
            errorCode: 'VALIDATION_ERROR',
          },
        },
      );
      expect(usersService.updateUser).not.toHaveBeenCalled();
    });

    it('maps ResourceNotFoundException to 404 RESOURCE_NOT_FOUND', async () => {
      usersService.updateUser.mockRejectedValue(
        new ResourceNotFoundException('User not found', 7),
      );

      let caught: unknown;
      try {
        await controller.updateMe({ nickname: 'Valid_1' }, { id: 7 });
      } catch (err) {
        caught = err;
      }

      expect(runExceptionFilter(caught, 'PATCH', '/v1/users/me')).toMatchObject(
        {
          statusCode: 404,
          body: {
            statusCode: 404,
            errorCode: 'RESOURCE_NOT_FOUND',
          },
        },
      );
    });

    it('maps ResourceConflictException to 409 CONFLICT', async () => {
      usersService.updateUser.mockRejectedValue(
        new ResourceConflictException('This nickname is already taken.'),
      );

      let caught: unknown;
      try {
        await controller.updateMe({ nickname: 'Taken_1' }, { id: 7 });
      } catch (err) {
        caught = err;
      }

      expect(runExceptionFilter(caught, 'PATCH', '/v1/users/me')).toMatchObject(
        {
          statusCode: 409,
          body: {
            statusCode: 409,
            errorCode: 'CONFLICT',
          },
        },
      );
    });
  });
});
