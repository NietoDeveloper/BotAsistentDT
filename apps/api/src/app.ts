import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import Fastify, { type FastifyBaseLogger } from 'fastify';
import type { Redis } from 'ioredis';
import { ZodError } from 'zod';
import type { Env } from '@maria/config';
import type { ConfigService, KeyValueStore, Orchestrator, SkillRegistry } from '@maria/core';
import { AppError } from '@maria/shared';
import { authPlugin } from './plugins/auth';
import { securityPlugin } from './plugins/security';
import { AuthService } from './services/auth';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { chatRoutes } from './routes/chat';
import { healthRoutes } from './routes/health';

export interface AppDeps {
  env: Env;
  orchestrator: Orchestrator;
  configService: ConfigService;
  skills: SkillRegistry;
  kv: KeyValueStore;
  auth: AuthService;
  redis?: Redis;
  /** Chequeos de readiness por dependencia. */
  probes: Record<string, () => Promise<boolean>>;
}

const SAFE_ID = /^[\w-]{8,64}$/;

export async function buildApp(deps: AppDeps, logger: FastifyBaseLogger | false) {
  const base = {
    bodyLimit: 32 * 1024,
    trustProxy: deps.env.NODE_ENV === 'production',
    genReqId: (req: IncomingMessage) => {
      const h = req.headers['x-request-id'];
      return typeof h === 'string' && SAFE_ID.test(h) ? h : randomUUID();
    },
  };
  const app = logger ? Fastify({ ...base, loggerInstance: logger }) : Fastify({ ...base, logger: false });

  app.addHook('onSend', async (req, reply) => { reply.header('x-request-id', req.id); });

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: { code: 'bad_request', message: 'Datos inválidos', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })), requestId: req.id } });
    }
    if (err instanceof AppError) {
      return reply.status(err.status).send({ error: { code: err.code, message: err.message, details: err.details, requestId: req.id } });
    }
    if (typeof err?.statusCode === 'number' && err.statusCode < 500) {
      return reply.status(err.statusCode).send({ error: { code: err.code ?? 'client_error', message: err.statusCode === 429 ? 'Demasiadas solicitudes, intenta en un minuto' : err.message, requestId: req.id } });
    }
    req.log.error({ err }, 'unhandled_error');
    return reply.status(500).send({ error: { code: 'internal', message: 'Error interno', requestId: req.id } });
  });
  app.setNotFoundHandler((req, reply) => reply.status(404).send({ error: { code: 'not_found', message: 'Ruta no encontrada', requestId: req.id } }));

  await securityPlugin(app, deps);
  await authPlugin(app, deps);
  await app.register(healthRoutes(deps));
  await app.register(chatRoutes(deps));
  await app.register(authRoutes(deps));
  await app.register(adminRoutes(deps));
  return app;
}
