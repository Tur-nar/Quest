import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '../../lib/prisma/prisma.service';
import { RedisService } from '../../lib/redis/redis.service';

const HEALTH_TIMEOUT_MS = 2000;

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @AllowAnonymous()
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @AllowAnonymous()
  @Get('ready')
  ready() {
    return this.checkDependencies();
  }

  @AllowAnonymous()
  @Get()
  check() {
    return this.checkDependencies();
  }

  private async checkDependencies() {
    const [postgresUp, redisUp] = await Promise.all([
      this.checkPostgres(),
      this.redis.pingWithTimeout(HEALTH_TIMEOUT_MS),
    ]);

    const payload = {
      status: postgresUp && redisUp ? ('ok' as const) : ('error' as const),
      postgres: postgresUp ? ('up' as const) : ('down' as const),
      redis: redisUp ? ('up' as const) : ('down' as const),
    };

    if (!postgresUp || !redisUp) {
      throw new ServiceUnavailableException({
        code: 'SERVICE_UNAVAILABLE',
        message: 'One or more dependencies are unavailable.',
        details: payload,
      });
    }

    return payload;
  }

  private async checkPostgres(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Postgres ping timeout')),
            HEALTH_TIMEOUT_MS,
          );
        }),
      ]);
      return true;
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
