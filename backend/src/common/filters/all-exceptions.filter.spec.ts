import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  type ArgumentsHost,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ErrorCode } from '../constants/error-codes.enum.js';
import { ResourceConflictException } from '../exceptions/resource-conflict.exception.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

const runFilter = (exception: unknown, method = 'GET', url = '/v1/test') => {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method, url }),
    }),
  } as unknown as ArgumentsHost;

  const filter = new AllExceptionsFilter();
  vi.spyOn(
    (filter as unknown as { logger: { error: ReturnType<typeof vi.fn> } })
      .logger,
    'error',
  ).mockImplementation(() => {});

  filter.catch(exception, host);
  return {
    statusCode: status.mock.calls[0][0] as number,
    body: json.mock.calls[0][0] as Record<string, unknown>,
  };
};

describe('AllExceptionsFilter', () => {
  it('preserves errorCode, message, details, timestamp, and path for AppException', () => {
    const res = runFilter(
      new ResourceConflictException('Duplicate email', { field: 'email' }),
      'POST',
      '/v1/users',
    );

    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({
      statusCode: 409,
      errorCode: ErrorCode.CONFLICT,
      message: 'Duplicate email',
      details: { field: 'email' },
      path: '/v1/users',
    });
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('maps ValidationPipe BadRequestException array messages to VALIDATION_ERROR with details', () => {
    const res = runFilter(
      new BadRequestException(['name must be longer than 3 characters']),
    );

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({
      statusCode: 400,
      errorCode: ErrorCode.VALIDATION_ERROR,
      message: 'Validation failed',
      details: ['name must be longer than 3 characters'],
    });
  });

  it.each([
    [new UnauthorizedException('No session'), 401, ErrorCode.UNAUTHORIZED],
    [new ForbiddenException('Forbidden'), 403, ErrorCode.ACCESS_DENIED],
    [new NotFoundException('Missing'), 404, ErrorCode.RESOURCE_NOT_FOUND],
    [new ConflictException('Conflict'), 409, ErrorCode.CONFLICT],
    [
      new HttpException('Too big', HttpStatus.PAYLOAD_TOO_LARGE),
      413,
      ErrorCode.VALIDATION_ERROR,
    ],
    [
      new HttpException('Unprocessable', HttpStatus.UNPROCESSABLE_ENTITY),
      422,
      ErrorCode.VALIDATION_ERROR,
    ],
  ])('maps %o to %i / %s', (exception, expectedStatus, expectedCode) => {
    const res = runFilter(exception);
    expect(res.statusCode).toBe(expectedStatus);
    expect(res.body).toMatchObject({
      statusCode: expectedStatus,
      errorCode: expectedCode,
    });
  });

  it('masks 5xx errors (502/503 vs 500/unknown Error) and omits details', () => {
    const badGateway = runFilter(new BadGatewayException('secret upstream url'));
    expect(badGateway.statusCode).toBe(502);
    expect(badGateway.body.message).toBe(
      'External service is temporarily unavailable.',
    );
    expect(badGateway.body.details).toBeUndefined();

    const unavailable = runFilter(new ServiceUnavailableException('db pool'));
    expect(unavailable.statusCode).toBe(503);
    expect(unavailable.body.message).toBe(
      'External service is temporarily unavailable.',
    );

    const internal = runFilter(new Error('SQL syntax error near password'));
    expect(internal.statusCode).toBe(500);
    expect(internal.body).toMatchObject({
      statusCode: 500,
      errorCode: ErrorCode.INTERNAL_ERROR,
      message: 'Internal server error',
    });
    expect(internal.body.details).toBeUndefined();
  });
});
