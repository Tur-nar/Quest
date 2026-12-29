import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { getTrustedOrigins, type AppEnv } from './env';
import type { MailService } from './mail/mail.service';
import type { PrismaService } from './prisma/prisma.service';
import type { RedisService } from './redis/redis.service';
import { ResilientRateLimitStorage } from './redis-secondary-storage';

const authLogger = new Logger('BetterAuth');

export function isGoogleAuthConfigured(
  config: ConfigService<AppEnv, true>,
): boolean {
  return Boolean(
    config.get('GOOGLE_CLIENT_ID', { infer: true }) &&
    config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
  );
}

export function createAuth(
  prisma: PrismaService,
  redisService: RedisService,
  mailService: MailService,
  config: ConfigService<AppEnv, true>,
) {
  const secret = config.get('BETTER_AUTH_SECRET', { infer: true });
  const baseURL = config.get('BETTER_AUTH_URL', { infer: true });
  const frontendUrl = config
    .get('FRONTEND_URL', { infer: true })
    .replace(/\/$/, '');
  const trustedOrigins = getTrustedOrigins({
    BETTER_AUTH_TRUSTED_ORIGINS: config.get('BETTER_AUTH_TRUSTED_ORIGINS', {
      infer: true,
    }),
  });
  const isProd = config.get('NODE_ENV', { infer: true }) === 'production';
  const rateLimitEnabled = config.get('AUTH_RATE_LIMIT_ENABLED', {
    infer: true,
  });

  const redis = redisService.getClient();
  const secondaryStorage = redisService.getSessionStorage();
  const rateLimitStorage = new ResilientRateLimitStorage(redis);

  const googleClientId = config.get('GOOGLE_CLIENT_ID', { infer: true });
  const googleClientSecret = config.get('GOOGLE_CLIENT_SECRET', {
    infer: true,
  });
  if (!googleClientId || !googleClientSecret) {
    authLogger.warn(
      'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set; Google OAuth is disabled in this environment.',
    );
  }

  return betterAuth({
    appName: 'Quest',
    baseURL,
    basePath: '/api/auth',
    secret,
    trustedOrigins,
    database: prismaAdapter(prisma, {
      provider: 'postgresql',
    }),
    secondaryStorage,
    verification: {
      storeInDatabase: true,
    },
    user: {
      additionalFields: {
        onboarded: {
          type: 'boolean',
          defaultValue: false,
          required: false,
          input: false,
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // rolling daily refresh
      storeSessionInDatabase: true,
      cookieCache: {
        enabled: false,
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      requireEmailVerification: false,
      resetPasswordTokenExpiresIn: 60 * 60, // 1 hour
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
        const tokenHash = createHash('sha256')
          .update(token)
          .digest('hex')
          .slice(0, 24);
        await mailService.sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl,
          tokenHash,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24, // 24 hours
      sendVerificationEmail: async ({ user, token }) => {
        const verifyUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
        await mailService.sendVerificationEmail({
          to: user.email,
          name: user.name,
          verifyUrl,
          userId: user.id,
        });
      },
    },
    socialProviders:
      googleClientId && googleClientSecret
        ? {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
            },
          }
        : undefined,
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ['google'],
        requireLocalEmailVerified: true,
      },
    },
    rateLimit: {
      enabled: rateLimitEnabled,
      window: 60,
      max: 60,
      customStorage: rateLimitStorage,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 60, max: 5 },
        '/send-verification-email': { window: 60, max: 3 },
        '/request-password-reset': { window: 60, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: isProd,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: isProd,
      },
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'],
      },
    },
    onAPIError: {
      errorURL: `${frontendUrl}/sign-in`,
    },
  });
}

export type QuestAuth = ReturnType<typeof createAuth>;
