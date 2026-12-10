import { randomUUID } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { webAdapter } from '@maria/adapters';
import { ChatRequestSchema, type ChatResponse } from '@maria/shared';
import type { AppDeps } from '../app';

const TRACE = /^[\w-]{8,64}$/;

export const chatRoutes = (deps: AppDeps): FastifyPluginAsync => async (app) => {
  /** Conversación. Público (anónimo por sesión) con rate limit estricto. */
  app.post('/v1/chat', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req): Promise<ChatResponse> => {
    const body = ChatRequestSchema.parse(req.body);
    const header = req.headers['x-session-id'];
    const sessionId = body.sessionId ?? (typeof header === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(header) ? header : randomUUID().replace(/-/g, ''));
    const inbound = webAdapter.toInbound(body, { sessionId });
    const t = req.headers['x-trace-id'];
    const traceId = typeof t === 'string' && TRACE.test(t) ? t : req.id;

    const out = await deps.orchestrator.handle({
      text: inbound.text,
      channel: inbound.channel,
      mode: inbound.mode,
      locale: inbound.locale,
      scope: { orgId: inbound.orgId, userId: inbound.userId, sessionId: inbound.sessionId },
      requestId: req.id,
      traceId,
    });

    return {
      reply: out.reply,
      sessionId,
      requestId: req.id,
      meta: { skillId: out.skillId, model: out.model, latencyMs: out.latencyMs, tokens: out.tokens, guardrail: out.guardrail, configVersion: out.configVersion },
    };
  });

  /** Datos mínimos para pintar el widget (nombre, saludo, avatar). */
  app.get('/v1/public/persona', async (_req, reply) => {
    const { config } = await deps.configService.getActive();
    reply.header('cache-control', 'public, max-age=60');
    return { name: config.personality.identity.name, greeting: config.ui.greeting, placeholder: config.ui.placeholder, avatarUrl: config.ui.avatarUrl };
  });
};
