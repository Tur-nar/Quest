import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { PrismaService } from '../../lib/prisma/prisma.service';

jest.mock('../../lib/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { VerifiedEmailGuard } from './verified-email.guard';

function makeContext(userId?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        session: userId ? { user: { id: userId } } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('VerifiedEmailGuard', () => {
  it('throws 401 when session is missing', async () => {
    const prisma = {
      user: { findUnique: jest.fn() },
    } as unknown as PrismaService;
    const guard = new VerifiedEmailGuard(prisma);
    await expect(guard.canActivate(makeContext())).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws 403 with EMAIL_NOT_VERIFIED when user email is unverified', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ emailVerified: false }),
      },
    } as unknown as PrismaService;
    const guard = new VerifiedEmailGuard(prisma);

    try {
      await guard.canActivate(makeContext('user-1'));
      fail('Expected ForbiddenException');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: 'EMAIL_NOT_VERIFIED',
      });
    }
  });

  it('allows verified users through', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ emailVerified: true }),
      },
    } as unknown as PrismaService;
    const guard = new VerifiedEmailGuard(prisma);
    await expect(guard.canActivate(makeContext('user-1'))).resolves.toBe(true);
  });
});
