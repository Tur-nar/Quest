import { Logger } from '@nestjs/common';
import type { BetterAuthRateLimitStorage, SecondaryStorage } from 'better-auth';
import type Redis from 'ioredis';

const MAX_SESSION_TTL_SECONDS = 300;
const WARNING_THROTTLE_MS = 60_000;
const MAX_FALLBACK_KEYS = 10_000;
const EPOCH_KEY = 'quest:ba:epoch';
const SESSION_KEY_PREFIX = 'quest:ba:v';
const RATE_LIMIT_PREFIX = 'quest:rl:';

const ATOMIC_CONSUME_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
if ttl < 0 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

const ATOMIC_GETDEL_LUA = `
local val = redis.call("GET", KEYS[1])
if val then
  redis.call("DEL", KEYS[1])
end
return val
`;

interface MemoryBucket {
  count: number;
  resetAt: number;
}

export class RedisSecondaryStorage implements SecondaryStorage {
  private readonly logger = new Logger(RedisSecondaryStorage.name);
  private lastWarningAt = 0;
  private epoch = 1;
  private needsEpochBump = false;
  private readonly tombstones = new Map<string, number>();

  constructor(private readonly redis: Redis) {
    this.redis.on('ready', () => {
      void this.handleReconnect();
    });
  }

  private sessionKey(key: string): string {
    return `${SESSION_KEY_PREFIX}${this.epoch}:${key}`;
  }

  private warnThrottled(message: string): void {
    const now = Date.now();
    if (now - this.lastWarningAt >= WARNING_THROTTLE_MS) {
      this.lastWarningAt = now;
      this.logger.warn(message);
    }
  }

  private pruneTombstones(now = Date.now()): void {
    if (this.tombstones.size === 0) return;
    for (const [k, exp] of this.tombstones) {
      if (exp <= now) this.tombstones.delete(k);
    }
  }

  private async handleReconnect(): Promise<void> {
    if (!this.needsEpochBump) {
      try {
        const stored = await this.redis.get(EPOCH_KEY);
        const parsed = stored ? Number.parseInt(stored, 10) : 1;
        if (Number.isFinite(parsed) && parsed > this.epoch) {
          this.epoch = parsed;
        }
      } catch {
        // Ignore transient sync error; next command falls back to Postgres.
      }
      return;
    }

    try {
      let nextEpoch = await this.redis.incr(EPOCH_KEY);
      // Guard against a fresh/flushed Redis returning <= our in-memory epoch.
      if (nextEpoch <= this.epoch) {
        nextEpoch = await this.redis.incrby(
          EPOCH_KEY,
          this.epoch - nextEpoch + 1,
        );
      }
      this.epoch = nextEpoch;
      this.needsEpochBump = false;
      this.tombstones.clear();
      this.logger.log(
        `Redis recovered; rotated Better Auth cache epoch to ${nextEpoch} to prevent stale sessions.`,
      );
    } catch (err) {
      this.warnThrottled(
        `Redis epoch rotation failed on reconnect: ${(err as Error).message}`,
      );
    }
  }

  async get(key: string): Promise<string | null> {
    const now = Date.now();
    this.pruneTombstones(now);
    const tombstoneExpiry = this.tombstones.get(key);
    if (tombstoneExpiry && tombstoneExpiry > now) {
      return null;
    }
    if (this.needsEpochBump) {
      return null;
    }

    try {
      return await this.redis.get(this.sessionKey(key));
    } catch (err) {
      this.warnThrottled(
        `Redis session read failed; falling back to PostgreSQL: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private isNonSessionKey(key: string): boolean {
    return (
      key.startsWith('verification:') ||
      key.startsWith('revoked-sessions-before-') ||
      key.startsWith('active-sessions-')
    );
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    this.tombstones.delete(key);
    const hasValidTtl = typeof ttl === 'number' && ttl > 0;
    const resolvedTtl = hasValidTtl
      ? this.isNonSessionKey(key)
        ? Math.ceil(ttl)
        : Math.min(Math.ceil(ttl), MAX_SESSION_TTL_SECONDS)
      : MAX_SESSION_TTL_SECONDS;

    try {
      await this.redis.set(this.sessionKey(key), value, 'EX', resolvedTtl);
    } catch (err) {
      this.warnThrottled(
        `Redis secondaryStorage write failed for ${this.isNonSessionKey(key) ? 'non-session' : 'session'} key; PostgreSQL remains the durable store: ${(err as Error).message}`,
      );
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.redis.del(this.sessionKey(key));
    } catch (err) {
      this.markDeleteFailed(key, (err as Error).message);
    }
  }

  async getAndDelete(key: string): Promise<string | null> {
    const now = Date.now();
    this.pruneTombstones(now);
    const tombstoneExpiry = this.tombstones.get(key);
    if ((tombstoneExpiry && tombstoneExpiry > now) || this.needsEpochBump) {
      this.tombstones.delete(key);
      return null;
    }

    try {
      const value = (await this.redis.eval(
        ATOMIC_GETDEL_LUA,
        1,
        this.sessionKey(key),
      )) as string | null;
      return value ?? null;
    } catch (err) {
      this.markDeleteFailed(key, (err as Error).message);
      return null;
    }
  }

  async increment(key: string, ttl: number): Promise<number> {
    const windowSeconds = Math.max(1, Math.ceil(ttl));
    try {
      const result = (await this.redis.eval(
        ATOMIC_CONSUME_LUA,
        1,
        this.sessionKey(key),
        String(windowSeconds),
      )) as [number, number];
      return Number(result?.[0] ?? 1);
    } catch (err) {
      this.warnThrottled(
        `Redis secondaryStorage increment failed: ${(err as Error).message}`,
      );
      return 1;
    }
  }

  async invalidateUserSessions(
    userId: string,
    currentToken?: string,
  ): Promise<void> {
    const tokens = new Set<string>();
    if (currentToken) {
      tokens.add(currentToken);
    }

    const activeRaw = await this.get(`active-sessions-${userId}`);
    if (activeRaw) {
      try {
        const parsed = JSON.parse(activeRaw) as unknown;
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            if (
              entry &&
              typeof entry === 'object' &&
              'token' in entry &&
              typeof (entry as { token: unknown }).token === 'string'
            ) {
              tokens.add((entry as { token: string }).token);
            }
          }
        }
      } catch {
        // Malformed cached session list; still invalidate currentToken if present.
      }
    }

    await Promise.all(Array.from(tokens, (token) => this.delete(token)));
  }

  private markDeleteFailed(key: string, reason: string): void {
    // Prevent a revoked session from resurrecting if Redis recovers with the old key.
    this.needsEpochBump = true;
    this.tombstones.set(key, Date.now() + MAX_SESSION_TTL_SECONDS * 1000);
    if (this.tombstones.size > MAX_FALLBACK_KEYS) {
      const oldest = this.tombstones.keys().next();
      if (!oldest.done) this.tombstones.delete(oldest.value);
    }
    this.warnThrottled(
      `Redis session delete failed; tombstone recorded and cache epoch will rotate on reconnect: ${reason}`,
    );
  }
}

export class ResilientRateLimitStorage implements BetterAuthRateLimitStorage {
  private readonly logger = new Logger(ResilientRateLimitStorage.name);
  private readonly fallbackBuckets = new Map<string, MemoryBucket>();
  private lastWarningAt = 0;

  constructor(private readonly redis: Redis) {}

  private warnThrottled(message: string): void {
    const now = Date.now();
    if (now - this.lastWarningAt >= WARNING_THROTTLE_MS) {
      this.lastWarningAt = now;
      this.logger.warn(message);
    }
  }

  async consume(
    key: string,
    rule: { window: number; max: number },
  ): Promise<{ allowed: boolean; retryAfter: number | null }> {
    const windowSeconds = Math.max(1, Math.ceil(rule.window));
    const max = Math.max(1, rule.max);
    try {
      const result = (await this.redis.eval(
        ATOMIC_CONSUME_LUA,
        1,
        `${RATE_LIMIT_PREFIX}${key}`,
        String(windowSeconds),
      )) as [number, number];
      const count = Number(result?.[0] ?? 1);
      const ttl = Number(result?.[1] ?? windowSeconds);
      if (count > max) {
        return { allowed: false, retryAfter: Math.max(1, ttl) };
      }
      return { allowed: true, retryAfter: null };
    } catch (err) {
      this.warnThrottled(
        `Redis rate limit unavailable; using bounded in-memory fallback: ${(err as Error).message}`,
      );
      return this.consumeMemory(key, windowSeconds, max);
    }
  }

  private consumeMemory(
    key: string,
    windowSeconds: number,
    max: number,
  ): { allowed: boolean; retryAfter: number | null } {
    const now = Date.now();
    if (this.fallbackBuckets.size >= MAX_FALLBACK_KEYS) {
      for (const [k, bucket] of this.fallbackBuckets) {
        if (bucket.resetAt <= now) this.fallbackBuckets.delete(k);
      }
      if (this.fallbackBuckets.size >= MAX_FALLBACK_KEYS) {
        const oldest = this.fallbackBuckets.keys().next();
        if (!oldest.done) this.fallbackBuckets.delete(oldest.value);
      }
    }

    const existing = this.fallbackBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.fallbackBuckets.set(key, {
        count: 1,
        resetAt: now + windowSeconds * 1000,
      });
      return { allowed: true, retryAfter: null };
    }

    existing.count += 1;
    if (existing.count > max) {
      const retryAfter = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000),
      );
      return { allowed: false, retryAfter };
    }
    return { allowed: true, retryAfter: null };
  }
}
