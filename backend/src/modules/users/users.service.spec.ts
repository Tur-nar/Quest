import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../lib/prisma/prisma.service';

jest.mock('../../lib/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { isValidIanaTimezone } from './dto/users.schemas';
import { deduplicateCategories, UsersService } from './users.service';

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
  it('blocks unverified users from onboarding with 403', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u1',
          emailVerified: false,
          onboarded: false,
        }),
      },
    } as unknown as PrismaService;

    const service = new UsersService(prisma);
    await expect(
      service.completeOnboarding('u1', {
        timezone: 'UTC',
        categories: [{ name: 'Travel' }],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('returns existing state idempotently when already onboarded', async () => {
    const tx = {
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

    const service = new UsersService(prisma);
    const res = await service.completeOnboarding('u1', {
      timezone: 'UTC',
      categories: [{ name: 'Other' }],
    });
    expect(res.user.onboarded).toBe(true);
    expect(res.settings.timezone).toBe('Africa/Lagos');
    expect(tx.userSettings.upsert).not.toHaveBeenCalled();
  });
});
