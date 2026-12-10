import { AppError, BotConfigSchema, DEFAULT_BOT_CONFIG, notFound, type BotConfig, type ConfigVersion } from '@maria/shared';

export interface ConfigRepository {
  list(): Promise<ConfigVersion[]>;
  get(version: number): Promise<ConfigVersion | null>;
  insert(v: ConfigVersion): Promise<void>;
  update(version: number, patch: Partial<ConfigVersion>): Promise<void>;
}

export class InMemoryConfigRepository implements ConfigRepository {
  private rows = new Map<number, ConfigVersion>();
  async list() { return [...this.rows.values()].sort((a, b) => b.version - a.version); }
  async get(version: number) { return this.rows.get(version) ?? null; }
  async insert(v: ConfigVersion) { this.rows.set(v.version, structuredClone(v)); }
  async update(version: number, patch: Partial<ConfigVersion>) {
    const cur = this.rows.get(version);
    if (cur) this.rows.set(version, { ...cur, ...patch });
  }
}

/** Reglas que Zod por sí solo no puede expresar (coherencia entre campos). */
export function validateSemantics(c: BotConfig) {
  const p = c.personality;
  if (!p.modes[p.defaultMode]) throw new AppError('invalid_config', `defaultMode "${p.defaultMode}" no existe en modes`, 422);
  if (!c.models.defaultModel || !c.models.fallback) throw new AppError('invalid_config', 'defaultModel y fallback son obligatorios', 422);
}

/**
 * Configuración versionada: draft → active → archived. Nunca se edita una versión activa;
 * se crea un draft, se valida y se activa. Rollback reactiva la última versión archivada.
 */
export class ConfigService {
  private cache: { value: ConfigVersion; exp: number } | null = null;
  constructor(private readonly repo: ConfigRepository, private readonly opts: { ttlMs?: number } = {}) {}

  async getActive(): Promise<ConfigVersion> {
    if (this.cache && this.cache.exp > Date.now()) return this.cache.value;
    let active = (await this.repo.list()).find((v) => v.status === 'active');
    if (!active) active = await this.seed();
    this.cache = { value: active, exp: Date.now() + (this.opts.ttlMs ?? 5000) };
    return active;
  }

  async list() { return this.repo.list(); }

  async saveDraft(input: unknown, by: string, note = ''): Promise<ConfigVersion> {
    const parsed = BotConfigSchema.safeParse(input);
    if (!parsed.success) throw new AppError('invalid_config', 'Configuración inválida', 422, parsed.error.flatten());
    validateSemantics(parsed.data);
    const next = ((await this.repo.list())[0]?.version ?? 0) + 1;
    const v: ConfigVersion = { version: next, status: 'draft', config: parsed.data, note, createdBy: by, createdAt: new Date().toISOString(), activatedAt: null };
    await this.repo.insert(v);
    return v;
  }

  async activate(version: number): Promise<ConfigVersion> {
    const target = await this.repo.get(version);
    if (!target) throw notFound(`Versión ${version}`);
    if (target.status === 'active') return target;
    validateSemantics(target.config);
    const current = (await this.repo.list()).find((v) => v.status === 'active');
    if (current) await this.repo.update(current.version, { status: 'archived' });
    const activatedAt = new Date().toISOString();
    await this.repo.update(version, { status: 'active', activatedAt });
    this.cache = null;
    return { ...target, status: 'active', activatedAt };
  }

  async rollback(): Promise<ConfigVersion> {
    const archived = (await this.repo.list())
      .filter((v) => v.status === 'archived' && v.activatedAt)
      .sort((a, b) => (b.activatedAt! > a.activatedAt! ? 1 : -1));
    if (!archived[0]) throw new AppError('no_rollback', 'No hay versión anterior a la cual volver', 409);
    return this.activate(archived[0].version);
  }

  private async seed(): Promise<ConfigVersion> {
    const now = new Date().toISOString();
    const v: ConfigVersion = { version: 1, status: 'active', config: DEFAULT_BOT_CONFIG, note: 'Semilla inicial', createdBy: 'system', createdAt: now, activatedAt: now };
    const existing = await this.repo.get(1);
    if (existing) { await this.repo.update(1, { status: 'active', activatedAt: now }); return { ...existing, status: 'active', activatedAt: now }; }
    await this.repo.insert(v);
    return v;
  }
}
