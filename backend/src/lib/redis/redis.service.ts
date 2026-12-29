import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { AppEnv } from '../env';
import { RedisSecondaryStorage } from '../redis-secondary-storage';

const WARNING_THROTTLE_MS = 60_000;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private readonly sessionStorage: RedisSecondaryStorage;
  private lastWarningAt = 0;

  constructor(config: ConfigService<AppEnv, true>) {
    const redisUrl = config.get('REDIS_URL', { infer: true });
    this.client = createFailFastRedisClient(redisUrl, (err) => {
      this.warnThrottled(`Redis error: ${err.message}`);
    });
    this.sessionStorage = new RedisSecondaryStorage(this.client);
  }

  getClient(): Redis {
    return this.client;
  }

  getSessionStorage(): RedisSecondaryStorage {
    return this.sessionStorage;
  }

  warnThrottled(message: string): void {
    const now = Date.now();
    if (now - this.lastWarningAt >= WARNING_THROTTLE_MS) {
      this.lastWarningAt = now;
      this.logger.warn(message);
    }
  }

  async pingWithTimeout(timeoutMs = 2000): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const result = await Promise.race([
        this.client.ping(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Redis ping timeout')),
            timeoutMs,
          );
        }),
      ]);
      return result === 'PONG';
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}

export function createFailFastRedisClient(
  redisUrl: string,
  onError?: (err: Error) => void,
): Redis {
  const client = new Redis(redisUrl, {
    enableOfflineQueue: false,
    commandTimeout: 500,
    connectTimeout: 1000,
    maxRetriesPerRequest: 1,
    retryStrategy: (times) => Math.min(times * 500, 5000),
  });
  client.on('error', (err) => {
    onError?.(err);
  });
  return client;
}
