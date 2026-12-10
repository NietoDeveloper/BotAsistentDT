import type { FastifyPluginAsync } from 'fastify';
import { LoginSchema, RefreshSchema, unauthorized } from '@maria/shared';
import type { AppDeps } from '../app';

export const authRoutes = (deps: AppDeps): FastifyPluginAsync => async (app) => {
  const tokens = async (user: { sub: string; role: 'admin' | 'editor' | 'viewer' }) => ({
    accessToken: app.jwt.sign(user),
    refreshToken: await deps.auth.issueRefresh(user),
    expiresIn: 900,
  });

  app.post('/v1/auth/login', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req) => {
    const { email, password } = LoginSchema.parse(req.body);
    const user = deps.auth.verifyAdmin(email, password);
    if (!user) { req.log.warn({ audit: true, event: 'login_failed' }, 'auth'); throw unauthorized('Credenciales inválidas'); }
    req.log.info({ audit: true, event: 'login_ok', sub: user.sub }, 'auth');
    return tokens(user);
  });

  app.post('/v1/auth/refresh', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const { refreshToken } = RefreshSchema.parse(req.body);
    const user = await deps.auth.rotate(refreshToken);
    if (!user) throw unauthorized('Refresh token inválido o ya usado');
    return tokens(user);
  });

  app.post('/v1/auth/logout', async (req, reply) => {
    const { refreshToken } = RefreshSchema.parse(req.body);
    await deps.auth.revoke(refreshToken);
    return reply.status(204).send();
  });
};
