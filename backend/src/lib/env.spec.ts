import { validateEnv } from './env';

const baseDev = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://quest:quest@localhost:5432/quest',
  REDIS_URL: 'redis://localhost:6379',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3001',
  BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:3001',
  FRONTEND_URL: 'http://localhost:3001',
};

describe('validateEnv', () => {
  it('accepts valid dev config without Google or Resend credentials', () => {
    const env = validateEnv(baseDev);
    expect(env.PORT).toBe(3000);
    expect(env.AUTH_RATE_LIMIT_ENABLED).toBe(true);
  });

  it('rejects partial Google OAuth credentials', () => {
    expect(() =>
      validateEnv({ ...baseDev, GOOGLE_CLIENT_ID: 'only-id' }),
    ).toThrow(/GOOGLE_CLIENT_SECRET/);
  });

  it('rejects partial Resend credentials', () => {
    expect(() =>
      validateEnv({ ...baseDev, RESEND_API_KEY: 're_test' }),
    ).toThrow(/EMAIL_FROM/);
  });

  it('requires Google and Resend credentials in production', () => {
    expect(() => validateEnv({ ...baseDev, NODE_ENV: 'production' })).toThrow(
      /RESEND_API_KEY/,
    );
  });
});
