import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { GoogleAuthGuard } from './google-auth.guard.js';

describe('GoogleAuthGuard', () => {
  const guard = new GoogleAuthGuard();

  it('configures select_account prompt in getAuthenticateOptions', () => {
    expect(guard.getAuthenticateOptions({} as ExecutionContext)).toEqual({
      prompt: 'select_account',
    });
  });

  it('returns user when present and null (without throwing) on error or missing user', () => {
    const profile = { googleId: 'g1', email: 'a@b.pl', name: 'Ala' };
    expect(guard.handleRequest(null, profile)).toBe(profile);
    expect(guard.handleRequest(new Error('oauth cancelled'), false)).toBeNull();
    expect(guard.handleRequest(null, undefined)).toBeNull();
  });
});
