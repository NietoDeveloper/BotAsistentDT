import type { FastifyBaseLogger } from 'fastify';
import type { Env } from '@maria/config';
import { createModelRegistry } from '@maria/ai';
import {
  ConfigService, InMemoryConfigRepository, InMemoryKV, InMemoryLongTerm, InMemoryShortTerm,
  MemoryService, Orchestrator, SkillRegistry, type ConfigRepository, type KeyValueStore, type LongTermPort, type ShortTermPort,
} from '@maria/core';
import { MongoConfigRepository, MongoLongTerm, RedisKV, RedisShortTerm, connectMongo, createRedis } from '@maria/database';
import { defaultSkills } from '@maria/skills';
import type { Redis } from 'ioredis';
import type { AppDeps } from './app';
import { AuthService } from './services/auth';

/** Cablea dependencias: Mongo/Redis si hay URL; si no, memoria (dev/tests). */
export async function buildDeps(env: Env, log: FastifyBaseLogger): Promise<{ deps: AppDeps; close: () => Promise<void> }> {
  let redis: Redis | undefined;
  let short: ShortTermPort = new InMemoryShortTerm();
  let kv: KeyValueStore = new InMemoryKV();
  let long: LongTermPort = new InMemoryLongTerm();
  let repo: ConfigRepository = new InMemoryConfigRepository();
  const probes: AppDeps['probes'] = {};
  const closers: Array<() => Promise<unknown>> = [];

  if (env.REDIS_URL) {
    redis = createRedis(env.REDIS_URL);
    short = new RedisShortTerm(redis);
    kv = new RedisKV(redis);
    probes.redis = async () => (await redis!.ping()) === 'PONG';
    closers.push(() => redis!.quit());
  } else log.warn('REDIS_URL no definida: memoria de sesión y rate limit en proceso (solo desarrollo)');

  if (env.MONGODB_URI) {
    const { client, db } = await connectMongo(env.MONGODB_URI, env.MONGODB_DB);
    long = new MongoLongTerm(db);
    repo = new MongoConfigRepository(db);
    probes.mongo = async () => !!(await db.command({ ping: 1 }));
    closers.push(() => client.close());
  } else log.warn('MONGODB_URI no definida: memoria larga y configuración en proceso (se pierden al reiniciar)');

  const configService = new ConfigService(repo);
  await configService.getActive(); // siembra v1 si hace falta

  const skills = new SkillRegistry();
  defaultSkills.forEach((s) => skills.register(s));
  const models = createModelRegistry({ gemini: env.GEMINI_API_KEY, xai: env.XAI_API_KEY, anthropic: env.ANTHROPIC_API_KEY });
  log.info({ providers: models.list() }, 'proveedores de IA registrados');

  const orchestrator = new Orchestrator({ config: configService, models, skills, memory: new MemoryService(short, long), logger: log });
  const auth = new AuthService(env, kv);
  return { deps: { env, orchestrator, configService, skills, kv, auth, redis, probes }, close: async () => { await Promise.allSettled(closers.map((c) => c())); } };
}
