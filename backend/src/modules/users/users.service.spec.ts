import { describe, expect, it, vi } from 'vitest';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { DrizzleDB } from '../../db/drizzle.provider.js';
import { UsersService, type User } from './users.service.js';
import { ResourceConflictException } from '../../common/exceptions/resource-conflict.exception.js';
import { ResourceNotFoundException } from '../../common/exceptions/resource-not-found.exception.js';

const dbFailingWith = (error: unknown) =>
  ({
    insert: () => ({
      values: () => ({ returning: () => Promise.reject(error) }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({ returning: () => Promise.reject(error) }),
      }),
    }),
  }) as unknown as DrizzleDB;

const dbWithFindFirst = (findFirst: ReturnType<typeof vi.fn>) =>
  ({
    query: { users: { findFirst } },
  }) as unknown as DrizzleDB;

const newUser = {
  googleId: 'g1',
  email: 'a@b.pl',
  nickname: 'Ala',
};

const sampleUser: User = {
  id: 7,
  googleId: 'g-123',
  email: 'ala@example.com',
  nickname: 'Ala_K',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

describe('UsersService.create', () => {
  it('returns the inserted row', async () => {
    const row = { id: 1, ...newUser };
    const db = {
      insert: () => ({
        values: () => ({ returning: vi.fn().mockResolvedValue([row]) }),
      }),
    } as unknown as DrizzleDB;

    await expect(new UsersService(db).create(newUser)).resolves.toEqual(row);
  });

  it('maps a nickname unique violation to ConflictException', async () => {
    const error = {
      cause: { code: '23505', constraint: 'users_nickname_unique' },
    };

    await expect(
      new UsersService(dbFailingWith(error)).create(newUser),
    ).rejects.toThrow(
      'This nickname is already taken. Please choose a different one.',
    );
  });

  it('maps an e-mail unique violation to ConflictException', async () => {
    const error = {
      cause: { code: '23505', constraint: 'users_email_unique' },
    };

    await expect(
      new UsersService(dbFailingWith(error)).create(newUser),
    ).rejects.toBeInstanceOf(ResourceConflictException);
  });

  it('maps a google id unique violation to ResourceConflictException', async () => {
    const error = {
      cause: { code: '23505', constraint: 'users_google_id_unique' },
    };

    await expect(
      new UsersService(dbFailingWith(error)).create({
        ...newUser,
        googleId: 'g1',
      }),
    ).rejects.toBeInstanceOf(ResourceConflictException);
  });

  it('maps a direct 23505 error without .cause wrapper', async () => {
    const error = { code: '23505', constraint: 'users_nickname_unique' };

    await expect(
      new UsersService(dbFailingWith(error)).create(newUser),
    ).rejects.toBeInstanceOf(ResourceConflictException);
  });

  it('rethrows 23505 errors with an unrecognized constraint name', async () => {
    const error = {
      cause: { code: '23505', constraint: 'users_other_unique' },
    };

    await expect(
      new UsersService(dbFailingWith(error)).create(newUser),
    ).rejects.toBe(error);
  });

  it('rethrows unrelated database errors', async () => {
    const error = new Error('connection lost');

    await expect(
      new UsersService(dbFailingWith(error)).create(newUser),
    ).rejects.toBe(error);
  });
});

describe('UsersService queries', () => {
  it('findByEmail normalizes email to lowercase and coalesces undefined to null', async () => {
    const findFirst = vi
      .fn()
      .mockResolvedValueOnce(sampleUser)
      .mockResolvedValueOnce(undefined);
    const service = new UsersService(dbWithFindFirst(findFirst));

    await expect(service.findByEmail('Ala@Example.COM')).resolves.toEqual(
      sampleUser,
    );
    const firstArg = findFirst.mock.calls[0][0] as { where: SQL };
    const compiled = new PgDialect().sqlToQuery(firstArg.where);
    expect(compiled.params).toEqual(['ala@example.com']);

    await expect(service.findByEmail('missing@example.com')).resolves.toBeNull();
  });

  it('findById and findByGoogleId return null when no row matches', async () => {
    const findFirst = vi.fn().mockResolvedValue(undefined);
    const service = new UsersService(dbWithFindFirst(findFirst));

    await expect(service.findById(999)).resolves.toBeNull();
    await expect(service.findByGoogleId('missing')).resolves.toBeNull();
  });

  it('nicknameExists converts truthy/undefined query results to boolean', async () => {
    const findFirst = vi
      .fn()
      .mockResolvedValueOnce(sampleUser)
      .mockResolvedValueOnce(undefined);
    const service = new UsersService(dbWithFindFirst(findFirst));

    await expect(service.nicknameExists('ala_k')).resolves.toBe(true);
    await expect(service.nicknameExists('free_nick')).resolves.toBe(false);
  });

  it('getProfileById maps found user to UserProfileDto and returns null when missing', async () => {
    const findFirst = vi
      .fn()
      .mockResolvedValueOnce(sampleUser)
      .mockResolvedValueOnce(undefined);
    const service = new UsersService(dbWithFindFirst(findFirst));

    await expect(service.getProfileById(7)).resolves.toEqual({
      id: 7,
      nickname: 'Ala_K',
      email: 'ala@example.com',
    });
    await expect(service.getProfileById(999)).resolves.toBeNull();
  });
});

describe('UsersService.updateUser', () => {
  it('updates nickname and returns mapped UserProfileDto', async () => {
    const updated: User = { ...sampleUser, nickname: 'New_Nick' };
    const set = vi.fn().mockReturnValue({
      where: () => ({ returning: vi.fn().mockResolvedValue([updated]) }),
    });
    const db = { update: () => ({ set }) } as unknown as DrizzleDB;

    const result = await new UsersService(db).updateUser(
      { nickname: 'New_Nick' },
      7,
    );

    expect(set).toHaveBeenCalledWith({ nickname: 'New_Nick' });
    expect(result).toEqual({
      id: 7,
      nickname: 'New_Nick',
      email: 'ala@example.com',
    });
  });

  it('throws ResourceNotFoundException when no row is updated', async () => {
    const db = {
      update: () => ({
        set: () => ({
          where: () => ({ returning: vi.fn().mockResolvedValue([]) }),
        }),
      }),
    } as unknown as DrizzleDB;

    await expect(
      new UsersService(db).updateUser({ nickname: 'New_Nick' }, 404),
    ).rejects.toBeInstanceOf(ResourceNotFoundException);
  });

  it('maps nickname unique violation on update to ResourceConflictException', async () => {
    const error = {
      cause: { code: '23505', constraint: 'users_nickname_unique' },
    };

    await expect(
      new UsersService(dbFailingWith(error)).updateUser(
        { nickname: 'Taken_Nick' },
        7,
      ),
    ).rejects.toBeInstanceOf(ResourceConflictException);
  });

  it('rethrows non-unique database errors on update', async () => {
    const error = { cause: { code: '22P02', message: 'invalid input syntax' } };

    await expect(
      new UsersService(dbFailingWith(error)).updateUser(
        { nickname: 'New_Nick' },
        7,
      ),
    ).rejects.toBe(error);
  });
});
