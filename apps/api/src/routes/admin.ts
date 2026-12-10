import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { requireRole } from '../plugins/auth';
import type { AppDeps } from '../app';

const DraftSchema = z.object({ config: z.unknown(), note: z.string().max(300).default('') });
const ActivateSchema = z.object({ version: z.number().int().positive() });

export const adminRoutes = (deps: AppDeps): FastifyPluginAsync => async (app) => {
  const reader = requireRole('admin', 'editor', 'viewer');
  const editor = requireRole('admin', 'editor');
  const admin = requireRole('admin');

  app.get('/v1/admin/config/active', { preHandler: reader }, async () => deps.configService.getActive());
  app.get('/v1/admin/config/versions', { preHandler: reader }, async () => ({ versions: await deps.configService.list() }));

  app.post('/v1/admin/config/draft', { preHandler: editor }, async (req) => {
    const { config, note } = DraftSchema.parse(req.body);
    const v = await deps.configService.saveDraft(config, req.user.sub, note);
    req.log.info({ audit: true, event: 'config_draft', version: v.version, by: req.user.sub }, 'admin');
    return v;
  });

  app.post('/v1/admin/config/activate', { preHandler: admin }, async (req) => {
    const { version } = ActivateSchema.parse(req.body);
    const v = await deps.configService.activate(version);
    req.log.info({ audit: true, event: 'config_activate', version, by: req.user.sub }, 'admin');
    return v;
  });

  app.post('/v1/admin/config/rollback', { preHandler: admin }, async (req) => {
    const v = await deps.configService.rollback();
    req.log.info({ audit: true, event: 'config_rollback', version: v.version, by: req.user.sub }, 'admin');
    return v;
  });

  app.get('/v1/admin/skills', { preHandler: reader }, async () => {
    const { config } = await deps.configService.getActive();
    return {
      skills: deps.skills.list().map((s) => ({ id: s.id, name: s.name, description: s.description, version: s.version, permissions: s.permissions, enabled: !!config.skills[s.id]?.enabled })),
    };
  });
};
