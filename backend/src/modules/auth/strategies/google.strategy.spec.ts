import type { ConfigService } from '@nestjs/config';
import type { Profile } from 'passport-google-oauth20';
import { describe, expect, it } from 'vitest';
import { AuthenticationRequiredException } from '../../../common/exceptions/authentication-required.exception.js';
import { GoogleStrategy } from './google.strategy.js';

const makeConfig = (env: Record<string, string | undefined>) =>
  ({
    getOrThrow: (key: string) => {
      const val = env[key];
      if (!val) throw new Error(`Missing config: ${key}`);
      return val;
    },
  }) as unknown as ConfigService;

const validConfig = () =>
  makeConfig({
    GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: 'client-secret',
    GOOGLE_CALLBACK_URL: 'http://localhost:3000/v1/auth/google/callback',
  });

describe('GoogleStrategy', () => {
  it('throws when required Google OAuth env vars are missing', () => {
    expect(
      () =>
        new GoogleStrategy(
          makeConfig({
            GOOGLE_CLIENT_SECRET: 'sec',
            GOOGLE_CALLBACK_URL: 'http://localhost/cb',
          }),
        ),
    ).toThrow('Missing config: GOOGLE_CLIENT_ID');
  });

  it('rejects profiles without an email or with verified === false', () => {
    const strategy = new GoogleStrategy(validConfig());

    expect(() =>
      strategy.validate('at', 'rt', { id: 'g1', emails: [] } as unknown as Profile),
    ).toThrow(AuthenticationRequiredException);

    expect(() =>
      strategy.validate('at', 'rt', {
        id: 'g1',
        emails: [{ value: 'a@b.pl', verified: false }],
      } as unknown as Profile),
    ).toThrow(AuthenticationRequiredException);
  });

  it('normalizes email to lowercase, resolves name fallback, and truncates to 60 chars', () => {
    const strategy = new GoogleStrategy(validConfig());

    const fromGivenName = strategy.validate('at', 'rt', {
      id: 'g1',
      emails: [{ value: 'Alice@Example.COM', verified: true }],
      name: { givenName: 'A'.repeat(80), familyName: 'B'.repeat(80) },
      displayName: 'Display Name',
      photos: [{ value: 'https://img/a.png' }],
    } as unknown as Profile);

    expect(fromGivenName).toEqual({
      googleId: 'g1',
      email: 'alice@example.com',
      name: 'A'.repeat(60),
      surname: 'B'.repeat(60),
      avatar: 'https://img/a.png',
    });

    const fromDisplayName = strategy.validate('at', 'rt', {
      id: 'g2',
      emails: [{ value: 'bob@example.com' }],
      displayName: 'Bob Builder',
    } as unknown as Profile);
    expect(fromDisplayName.name).toBe('Bob Builder');

    const fromEmailLocal = strategy.validate('at', 'rt', {
      id: 'g3',
      emails: [{ value: 'carol@example.com', verified: true }],
    } as unknown as Profile);
    expect(fromEmailLocal.name).toBe('carol');
  });
});
