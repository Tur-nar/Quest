import { EventEmitter } from 'node:events';
import type Redis from 'ioredis';
import {
  RedisSecondaryStorage,
  ResilientRateLimitStorage,
} from './redis-secondary-storage';

class FakeRedis extends EventEmitter {
  fail = false;
  store = new Map<string, string>();
  epoch = 0;

  get(key: string): Promise<string | null> {
    if (this.fail) return Promise.reject(new Error('redis down'));
    if (key === 'quest:ba:epoch') return Promise.resolve(String(this.epoch));
    return Promise.resolve(this.store.get(key) ?? null);
  }

  set(key: string, value: string): Promise<'OK'> {
    if (this.fail) return Promise.reject(new Error('redis down'));
    this.store.set(key, value);
    return Promise.resolve('OK');
  }

  del(key: string): Promise<number> {
    if (this.fail) return Promise.reject(new Error('redis down'));
    return Promise.resolve(this.store.delete(key) ? 1 : 0);
  }

  incr(): Promise<number> {
    if (this.fail) return Promise.reject(new Error('redis down'));
    this.epoch += 1;
    return Promise.resolve(this.epoch);
  }

  incrby(_key: string, amount: number): Promise<number> {
    if (this.fail) return Promise.reject(new Error('redis down'));
    this.epoch += amount;
    return Promise.resolve(this.epoch);
  }

  eval(): Promise<unknown> {
    if (this.fail) return Promise.reject(new Error('redis down'));
    return Promise.resolve([1, 60]);
  }
}

describe('RedisSecondaryStorage', () => {
  it('returns null on read failure so Better Auth falls back to PostgreSQL', async () => {
    const fake = new FakeRedis();
    fake.fail = true;
    const storage = new RedisSecondaryStorage(fake as unknown as Redis);

    await expect(storage.get('tok-1')).resolves.toBeNull();
  });

  it('tombstones failed deletes and rotates epoch on reconnect so revoked sessions stay gone', async () => {
    const fake = new FakeRedis();
    const storage = new RedisSecondaryStorage(fake as unknown as Redis);

    await storage.set('tok-1', '{"session":{"token":"tok-1"}}', 300);
    expect(await storage.get('tok-1')).not.toBeNull();

    fake.fail = true;
    await storage.delete('tok-1');

    // Even immediately after Redis returns before reconnect event, tombstone blocks resurrection.
    fake.fail = false;
    expect(await storage.get('tok-1')).toBeNull();

    fake.emit('ready');
    await new Promise((r) => setTimeout(r, 10));
    expect(fake.epoch).toBeGreaterThan(1);
    expect(await storage.get('tok-1')).toBeNull();
  });
});

describe('ResilientRateLimitStorage', () => {
  it('falls back to bounded in-memory limiter when Redis fails', async () => {
    const fake = new FakeRedis();
    fake.fail = true;
    const limiter = new ResilientRateLimitStorage(fake as unknown as Redis);

    expect(
      (await limiter.consume('ip:1', { window: 60, max: 2 })).allowed,
    ).toBe(true);
    expect(
      (await limiter.consume('ip:1', { window: 60, max: 2 })).allowed,
    ).toBe(true);
    const blocked = await limiter.consume('ip:1', { window: 60, max: 2 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThanOrEqual(1);
  });
});
