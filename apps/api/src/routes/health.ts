import type { FastifyPluginAsync } from 'fastify';
import type { AppDeps } from '../app';

export const healthRoutes = (deps: AppDeps): FastifyPluginAsync => async (app) => {
  app.get('/health', { config: { rateLimit: false } }, async () => ({ status: 'ok', uptime: Math.round(process.uptime()) }));
  app.get('/ready', { config: { rateLimit: false } }, async (_req, reply) => {
    const entries = await Promise.all(Object.entries(deps.probes).map(async ([k, fn]) => [k, await fn().catch(() => false)] as const));
    const checks = Object.fromEntries(entries.map(([k, ok]) => [k, ok ? 'up' : 'down']));
    const ok = entries.every(([, v]) => v);
    return reply.status(ok ? 200 : 503).send({ status: ok ? 'ready' : 'degraded', checks });
  });
};
