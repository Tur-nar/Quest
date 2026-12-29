import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DEFAULT_TIMEZONE,
  STARTER_CATEGORIES,
} from '../../common/constants/starter-categories';
import { PrismaService } from '../../lib/prisma/prisma.service';
import { RedisService } from '../../lib/redis/redis.service';
import type { OnboardingInput, UpdateSettingsInput } from './dto/users.schemas';

export interface MeResponse {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    onboarded: boolean;
  };
  settings: {
    timezone: string;
    aiEnabled: boolean;
  };
  categories: { id: string; name: string; color: string }[];
  starterCategories?: { name: string; color: string }[];
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async getMe(userId: string): Promise<MeResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        image: true,
        onboarded: true,
        settings: {
          select: {
            timezone: true,
            aiEnabled: true,
          },
        },
        categories: {
          select: {
            id: true,
            name: true,
            color: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const response: MeResponse = {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        image: user.image,
        onboarded: user.onboarded,
      },
      settings: user.settings ?? {
        timezone: DEFAULT_TIMEZONE,
        aiEnabled: true,
      },
      categories: user.categories,
    };

    if (!user.onboarded) {
      response.starterCategories = STARTER_CATEGORIES.map((c) => ({ ...c }));
    }

    return response;
  }

  async completeOnboarding(
    userId: string,
    input: OnboardingInput,
    sessionToken?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, emailVerified: true, onboarded: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (!user.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before finishing setup.',
      });
    }

    const dedupedCategories = deduplicateCategories(input.categories);

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}::text, 0::bigint))`;

      const fresh = await tx.user.findUnique({
        where: { id: userId },
        select: {
          onboarded: true,
          settings: { select: { timezone: true, aiEnabled: true } },
          categories: {
            select: { id: true, name: true, color: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (fresh?.onboarded) {
        return {
          user: { onboarded: true as const },
          settings: fresh.settings ?? {
            timezone: DEFAULT_TIMEZONE,
            aiEnabled: true,
          },
          categories: fresh.categories,
        };
      }

      const settings = await tx.userSettings.upsert({
        where: { userId },
        update: { timezone: input.timezone },
        create: {
          userId,
          timezone: input.timezone,
          aiEnabled: true,
        },
        select: { timezone: true, aiEnabled: true },
      });

      const existing = await tx.category.findMany({
        where: { userId },
        select: { name: true },
      });
      const existingLower = new Set(existing.map((c) => c.name.toLowerCase()));

      const toCreate = dedupedCategories.filter(
        (cat) => !existingLower.has(cat.name.toLowerCase()),
      );

      if (toCreate.length > 0) {
        await tx.category.createMany({
          data: toCreate.map((cat) => ({
            userId,
            name: cat.name,
            color: cat.color,
          })),
          skipDuplicates: true,
        });
      }

      await tx.user.update({
        where: { id: userId },
        data: { onboarded: true },
      });

      const categories = await tx.category.findMany({
        where: { userId },
        select: { id: true, name: true, color: true },
        orderBy: { createdAt: 'asc' },
      });

      return {
        user: { onboarded: true as const },
        settings,
        categories,
      };
    });

    await this.redisService
      .getSessionStorage()
      .invalidateUserSessions(userId, sessionToken);

    return result;
  }

  async updateSettings(userId: string, input: UpdateSettingsInput) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, emailVerified: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (!user.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before updating settings.',
      });
    }

    return this.prisma.userSettings.upsert({
      where: { userId },
      update: {
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.aiEnabled !== undefined
          ? { aiEnabled: input.aiEnabled }
          : {}),
      },
      create: {
        userId,
        timezone: input.timezone ?? DEFAULT_TIMEZONE,
        aiEnabled: input.aiEnabled ?? true,
      },
      select: { timezone: true, aiEnabled: true },
    });
  }
}

export function deduplicateCategories(
  categories: OnboardingInput['categories'],
): { name: string; color: string }[] {
  const seen = new Set<string>();
  const result: { name: string; color: string }[] = [];

  for (const item of categories) {
    const name = item.name.trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);

    const starterMatch = STARTER_CATEGORIES.find(
      (s) => s.name.toLowerCase() === key,
    );
    const color =
      item.color?.toUpperCase() ??
      starterMatch?.color ??
      STARTER_CATEGORIES[result.length % STARTER_CATEGORIES.length].color;

    result.push({ name, color });
  }

  return result;
}
