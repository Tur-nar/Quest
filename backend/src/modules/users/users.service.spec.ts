import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../lib/prisma/prisma.service';
import type { RedisService } from '../../lib/redis/redis.service';

jest.mock('../../lib/prisma/prisma.service', () => ({
  PrismaService: class {},
}));
jest.mock('../../lib/redis/redis.service', () => ({
  RedisService: class {},
}));

import { isValidIanaTimezone } from './dto/users.schemas';
import { deduplicateCategories, UsersService } from './users.service';

function makeRedisMock(invalidateUserSessions?: jest.Mock): RedisService {
  const storage = {
    invalidateUserSessions:
      invalidateUserSessions ?? jest.fn().mockResolvedValue(undefined),
  };
  return {
    getSessionStorage: () => storage,
  } as unknown as RedisService;
}

describe('users.schemas & helpers', () => {
  it('validates IANA timezones including UTC and rejects invalid names', () => {
    expect(isValidIanaTimezone('UTC')).toBe(true);
    expect(isValidIanaTimezone('Africa/Lagos')).toBe(true);
    expect(isValidIanaTimezone('Mars/Phobos')).toBe(false);
  });

  it('deduplicates category names case-insensitively keeping first entry', () => {
    const result = deduplicateCategories([
      { name: ' Travel ' },
      { name: 'travel', color: '#000000' },
      { name: 'Reading', color: '#123456' },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe('Travel');
    expect(result[1]).toEqual({ name: 'Reading', color: '#123456' });
  });
});

describe('UsersService', () => {
  it('blocks unverified users from onboarding with 403 EMAIL_NOT_VERIFIED', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u1',
          emailVerified: false,
          onboarded: false,
        }),
      },
    } as unknown as PrismaService;

    const service = new UsersService(prisma, makeRedisMock());
    let caught: unknown;
    try {
      await service.completeOnboarding('u1', {
        timezone: 'UTC',
        categories: [{ name: 'Travel' }],
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ForbiddenException);
    expect((caught as ForbiddenException).getResponse()).toMatchObject({
      code: 'EMAIL_NOT_VERIFIED',
    });
  });

  it('returns existing state idempotently when already onboarded', async () => {
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      user: {
        findUnique: jest.fn().mockResolvedValue({
          onboarded: true,
          settings: { timezone: 'Africa/Lagos', aiEnabled: true },
          categories: [{ id: 'c1', name: 'Travel', color: '#0EA5E9' }],
        }),
        update: jest.fn(),
      },
      userSettings: { upsert: jest.fn() },
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u1',
          emailVerified: true,
          onboarded: true,
        }),
      },
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    } as unknown as PrismaService;

    const invalidateUserSessions = jest.fn().mockResolvedValue(undefined);
    const service = new UsersService(
      prisma,
      makeRedisMock(invalidateUserSessions),
    );
    const res = await service.completeOnboarding(
      'u1',
      {
        timezone: 'UTC',
        categories: [{ name: 'Other' }],
      },
      'tok-current',
    );
    expect(res.user.onboarded).toBe(true);
    expect(res.settings.timezone).toBe('Africa/Lagos');
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.userSettings.upsert).not.toHaveBeenCalled();
    expect(invalidateUserSessions).toHaveBeenCalledWith('u1', 'tok-current');
  });

  it('locks onboarding, skips duplicate categories, and delegates cache invalidation to RedisSecondaryStorage', async () => {
    const createMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      user: {
        findUnique: jest.fn().mockResolvedValue({
          onboarded: false,
          settings: null,
          categories: [],
        }),
        update: jest.fn().mockResolvedValue({ id: 'u1', onboarded: true }),
      },
      userSettings: {
        upsert: jest
          .fn()
          .mockResolvedValue({ timezone: 'UTC', aiEnabled: true }),
      },
      category: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            { id: 'c1', name: 'Travel', color: '#0EA5E9' },
          ]),
        createMany,
      },
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u1',
          emailVerified: true,
          onboarded: false,
        }),
      },
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    } as unknown as PrismaService;

    const invalidateUserSessions = jest.fn().mockResolvedValue(undefined);
    const service = new UsersService(
      prisma,
      makeRedisMock(invalidateUserSessions),
    );
    await service.completeOnboarding(
      'u1',
      { timezone: 'UTC', categories: [{ name: 'Travel' }] },
      'tok-current',
    );

    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    expect(invalidateUserSessions).toHaveBeenCalledWith('u1', 'tok-current');
  });
});
