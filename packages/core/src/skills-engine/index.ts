import { AppError, forbidden, type BotConfig, type Channel } from '@bot/shared';
import type { ComputePort } from '../compute';
import type { Fact, MemoryService, MemoryScope } from '../memory';

export type SkillPermission = 'memory:read' | 'memory:write' | 'data:read' | 'engine:compute';

export interface SkillInput { text: string; locale: string; channel: Channel }
export interface SkillMemory {
  remember(text: string): Promise<Fact>;
  list(limit?: number): Promise<Fact[]>;
  forgetAll(): Promise<number>;
}
export interface SkillContext {
  input: SkillInput;
  params: Record<string, unknown>;
  memory: SkillMemory;
  /** Motores de cálculo. Solo disponible con el permiso `engine:compute`. */
  compute: ComputePort;
  now: () => Date;
  signal: AbortSignal;
}
/** `reply`: respuesta final determinista. `modelContext`: datos verificados para que el modelo redacte. */
export interface SkillResult { reply?: string; modelContext?: string }

export interface Skill {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly permissions: SkillPermission[];
  readonly preferredModel?: string;
  /** 0..1 — qué tan bien encaja el mensaje. Umbral de activación: 0.6 */
  match(input: SkillInput): number;
  run(ctx: SkillContext): Promise<SkillResult>;
}

export class SkillRegistry {
  private skills = new Map<string, Skill>();
  register(skill: Skill) {
    if (this.skills.has(skill.id)) throw new Error(`Skill duplicada: ${skill.id}`);
    this.skills.set(skill.id, skill);
    return this;
  }
  get(id: string) { return this.skills.get(id); }
  list() { return [...this.skills.values()]; }

  select(input: SkillInput, config: BotConfig): Skill | null {
    let best: { s: Skill; score: number } | null = null;
    for (const s of this.skills.values()) {
      if (!config.skills[s.id]?.enabled) continue;
      const score = s.match(input);
      if (score >= 0.6 && (!best || score > best.score)) best = { s, score };
    }
    return best?.s ?? null;
  }
}

/** Ejecuta skills con memoria acotada por permisos y timeout duro (sandbox conceptual). */
export class SkillRunner {
  constructor(private readonly memory: MemoryService, private readonly computePort?: ComputePort) {}

  async run(skill: Skill, input: SkillInput, config: BotConfig, scope: MemoryScope): Promise<SkillResult> {
    const has = (p: SkillPermission) => skill.permissions.includes(p);
    const who = { orgId: scope.orgId, userId: scope.userId };
    const facade: SkillMemory = {
      remember: async (text) => {
        if (!has('memory:write')) throw forbidden(`La skill ${skill.id} no tiene memory:write`);
        return this.memory.long.addFact(who, { text: text.slice(0, 500), skillId: skill.id });
      },
      list: async (limit = 20) => {
        if (!has('memory:read')) throw forbidden(`La skill ${skill.id} no tiene memory:read`);
        return this.memory.long.listFacts(who, { limit });
      },
      forgetAll: async () => {
        if (!has('memory:write')) throw forbidden(`La skill ${skill.id} no tiene memory:write`);
        return this.memory.long.deleteFacts(who);
      },
    };
    const compute: ComputePort = {
      call: async (op, values, params) => {
        if (!has('engine:compute')) throw forbidden(`La skill ${skill.id} no tiene engine:compute`);
        if (!this.computePort) throw new AppError('engine_unavailable', 'Motor de cálculo no configurado', 503);
        return this.computePort.call(op, values, params);
      },
    };
    const ctrl = new AbortController();
    const timeoutMs = config.limits.skillTimeoutMs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, rej) => {
      timer = setTimeout(() => { ctrl.abort(); rej(new AppError('skill_timeout', `La skill ${skill.id} excedió ${timeoutMs}ms`, 504)); }, timeoutMs);
    });
    try {
      return await Promise.race([
        skill.run({ input, params: config.skills[skill.id]?.params ?? {}, memory: facade, compute, now: () => new Date(), signal: ctrl.signal }),
        timeout,
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}
