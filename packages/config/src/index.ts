import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const empty = (v: unknown) => (v === '' ? undefined : v);
const opt = <T extends z.ZodTypeAny>(s: T) => z.preprocess(empty, s.optional());

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:3001'),
  MONGODB_URI: opt(z.string()),
  MONGODB_DB: z.string().default('bot'),
  REDIS_URL: opt(z.string()),
  JWT_SECRET: opt(z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres')),
  ADMIN_EMAIL: z.string().email().default('admin@example.com'),
  ADMIN_PASSWORD_HASH: opt(z.string()),
  ADMIN_PASSWORD: opt(z.string()),
  GEMINI_API_KEY: opt(z.string()),
  XAI_API_KEY: opt(z.string()),
  ANTHROPIC_API_KEY: opt(z.string()),
  // Motores de cómputo (opcionales)
  ENGINE_CPP_BIN: opt(z.string()),
  ENGINE_PYTHON_URL: opt(z.string().url()),
  ENGINE_SECRET: opt(z.string().min(32, 'ENGINE_SECRET debe tener al menos 32 caracteres')),
  ENGINE_ORDER: z.string().default('cpp,python'),
});

export interface Env extends Omit<z.infer<typeof EnvSchema>, 'JWT_SECRET' | 'CORS_ORIGINS'> {
  JWT_SECRET: string;
  CORS_ORIGINS: string[];
}

/** Carga y valida el entorno. En producción exige secretos reales (falla rápido). */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Entorno inválido → ${msg}`);
  }
  const e = parsed.data;
  const prod = e.NODE_ENV === 'production';
  if (prod && !e.JWT_SECRET) throw new Error('JWT_SECRET es obligatorio en producción');
  if (e.ENGINE_PYTHON_URL && !e.ENGINE_SECRET) throw new Error('ENGINE_SECRET es obligatorio cuando se define ENGINE_PYTHON_URL');
  if (prod && !e.ADMIN_PASSWORD_HASH) throw new Error('ADMIN_PASSWORD_HASH es obligatorio en producción');
  return {
    ...e,
    // En dev sin secreto se genera uno efímero (los tokens mueren al reiniciar).
    JWT_SECRET: e.JWT_SECRET ?? randomBytes(32).toString('hex'),
    CORS_ORIGINS: e.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  };
}
