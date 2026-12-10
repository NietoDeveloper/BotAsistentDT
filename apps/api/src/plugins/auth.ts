import jwt from '@fastify/jwt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { forbidden, unauthorized, type Role } from '@maria/shared';
import type { AppDeps } from '../app';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; role: Role };
    user: { sub: string; role: Role };
  }
}

export async function authPlugin(app: FastifyInstance, deps: AppDeps) {
  await app.register(jwt, { secret: deps.env.JWT_SECRET, sign: { expiresIn: '15m', iss: 'maria-api' }, verify: { allowedIss: 'maria-api' } });
}

/** preHandler de RBAC: verifica JWT y que el rol esté permitido. */
export const requireRole = (...roles: Role[]) => async (req: FastifyRequest, _reply: FastifyReply) => {
  try { await req.jwtVerify(); } catch { throw unauthorized(); }
  if (!roles.includes(req.user.role)) throw forbidden();
};
