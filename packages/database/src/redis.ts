import { Redis } from 'ioredis';
import type { KeyValueStore, MemoryScope, ShortTermPort, Turn } from '@maria/core';

export const createRedis = (url: string) => new Redis(url, { maxRetriesPerRequest: 2, enableReadyCheck: true });

const TTL_SEC = 60 * 60 * 24; // la sesión vive 24h sin actividad

export class RedisShortTerm implements ShortTermPort {
  constructor(private readonly r: Redis) {}
  private k = (s: MemoryScope) => `maria:st:${s.orgId}:${s.userId}:${s.sessionId}`;
  async append(scope: MemoryScope, turn: Turn, maxTurns: number) {
    const key = this.k(scope);
    await this.r.multi().rpush(key, JSON.stringify(turn)).ltrim(key, -maxTurns, -1).expire(key, TTL_SEC).exec();
  }
  async recent(scope: MemoryScope, limit: number) {
    const rows = await this.r.lrange(this.k(scope), -limit, -1);
    return rows.map((x) => JSON.parse(x) as Turn);
  }
}

export class RedisKV implements KeyValueStore {
  constructor(private readonly r: Redis) {}
  async set(key: string, value: string, ttlSec: number) { await this.r.set(`maria:kv:${key}`, value, 'EX', ttlSec); }
  async get(key: string) { return this.r.get(`maria:kv:${key}`); }
  async del(key: string) { await this.r.del(`maria:kv:${key}`); }
}
