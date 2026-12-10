import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import type { AppDeps } from '../app';

export async function securityPlugin(app: FastifyInstance, deps: AppDeps) {
  await app.register(helmet, { crossOriginResourcePolicy: { policy: 'cross-origin' } });
  await app.register(cors, {
    origin: deps.env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['content-type', 'authorization', 'x-session-id', 'x-trace-id', 'x-request-id'],
    maxAge: 600,
  });
  await app.register(rateLimit, {
    global: true,
    max: 120,
    timeWindow: '1 minute',
    redis: deps.redis,
    nameSpace: 'maria:rl:',
    // Detrás de Cloudflare/proxy: confía en el header del proxy solo si trustProxy está activo.
    keyGenerator: (req) => req.ip,
  });
}
