import { z } from 'zod';

// ───────────── Chat (contrato público estable) ─────────────
export const ChannelSchema = z.enum(['web', 'widget', 'api', 'whatsapp', 'telegram']);
export type Channel = z.infer<typeof ChannelSchema>;

export const SessionIdSchema = z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/);

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  sessionId: SessionIdSchema.optional(),
  channel: ChannelSchema.default('web'),
  mode: z.string().max(32).optional(),
  locale: z.string().max(10).default('es-CO'),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ChatResponseSchema = z.object({
  reply: z.string(),
  sessionId: SessionIdSchema,
  requestId: z.string(),
  meta: z.object({
    skillId: z.string().nullable(),
    model: z.string().nullable(),
    latencyMs: z.number(),
    tokens: z.object({ input: z.number(), output: z.number() }),
    guardrail: z.enum(['ok', 'flagged', 'blocked']),
    configVersion: z.number(),
  }),
});
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

// ───────────── Configuración del bot (versionada) ─────────────
const Unit = z.number().min(0).max(1);

export const PersonalitySchema = z.object({
  identity: z.object({
    name: z.string().min(1).max(60),
    age: z.number().int().min(18).max(99),
    nationality: z.string().max(60),
    language: z.string().max(10),
    role: z.string().max(200),
  }),
  style: z.object({ formality: Unit, humor: Unit, directness: Unit, warmth: Unit }),
  boundaries: z.array(z.string().max(300)).max(30),
  modes: z.record(z.string().max(32), z.object({ description: z.string().max(300) })),
  defaultMode: z.string().max(32),
  phrases: z.object({
    unsure: z.array(z.string().max(160)).max(10),
    clarify: z.array(z.string().max(160)).max(10),
    dontKnow: z.array(z.string().max(160)).max(10),
    blocked: z.array(z.string().max(160)).max(10),
  }),
});
export type Personality = z.infer<typeof PersonalitySchema>;

export const RoutingRuleSchema = z.object({
  when: z.object({
    skill: z.string().max(64).optional(),
    complexity: z.enum(['low', 'medium', 'high']).optional(),
    channel: ChannelSchema.optional(),
  }),
  model: z.string().max(64),
});
export type RoutingRule = z.infer<typeof RoutingRuleSchema>;

export const ModelsSchema = z.object({
  defaultModel: z.string().max(64),
  fallback: z.string().max(64),
  routingRules: z.array(RoutingRuleSchema).max(50),
  forcedModel: z.string().max(64).nullable(),
  temperature: z.number().min(0).max(1.5),
  maxOutputTokens: z.number().int().min(64).max(4096),
});

export const SkillConfigSchema = z.object({
  enabled: z.boolean(),
  params: z.record(z.unknown()).default({}),
});

export const BotConfigSchema = z.object({
  schemaVersion: z.literal(1),
  personality: PersonalitySchema,
  models: ModelsSchema,
  skills: z.record(z.string().max(64), SkillConfigSchema),
  limits: z.object({
    maxHistoryTurns: z.number().int().min(0).max(40),
    maxFacts: z.number().int().min(0).max(50),
    skillTimeoutMs: z.number().int().min(200).max(30000),
    modelTimeoutMs: z.number().int().min(1000).max(60000),
  }),
  ui: z.object({
    greeting: z.string().max(300),
    placeholder: z.string().max(80),
    avatarUrl: z.string().max(300),
  }),
});
export type BotConfig = z.infer<typeof BotConfigSchema>;

export const ConfigVersionSchema = z.object({
  version: z.number().int().positive(),
  status: z.enum(['draft', 'active', 'archived']),
  config: BotConfigSchema,
  note: z.string().max(300).default(''),
  createdBy: z.string(),
  createdAt: z.string(),
  activatedAt: z.string().nullable(),
});
export type ConfigVersion = z.infer<typeof ConfigVersionSchema>;

// ───────────── Auth ─────────────
export const RoleSchema = z.enum(['admin', 'editor', 'viewer']);
export type Role = z.infer<typeof RoleSchema>;
export const LoginSchema = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });
export const RefreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });
