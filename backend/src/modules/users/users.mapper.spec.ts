import { describe, expect, it } from 'vitest';
import { UsersMapper } from './users.mapper.js';
import type { User } from './users.service.js';

describe('UsersMapper.toProfileDto', () => {
  it('maps only public profile fields and strips internal columns', () => {
    const user: User = {
      id: 42,
      googleId: 'secret-google-id',
      email: 'ala@example.com',
      nickname: 'Ala_42',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-02T00:00:00Z'),
    };

    const dto = UsersMapper.toProfileDto(user);

    expect(dto).toEqual({
      id: 42,
      nickname: 'Ala_42',
      email: 'ala@example.com',
    });
    expect(Object.keys(dto).sort()).toEqual(['email', 'id', 'nickname']);
  });
});
