import { randomUUID } from 'node:crypto';

export interface MemoryScope { orgId: string; userId: string; sessionId: string }
export interface Turn { role: 'user' | 'assistant'; content: string; at: string; skillId?: string | null }
export interface Fact { id: string; text: string; skillId: string | null; createdAt: string }

/** Memoria efímera de conversación (Redis en producción). Clave: org:user:session */
export interface ShortTermPort {
  append(scope: MemoryScope, turn: Turn, maxTurns: number): Promise<void>;
  recent(scope: MemoryScope, limit: number): Promise<Turn[]>;
}
/** Memoria persistente por org:user(:skill) (MongoDB en producción). */
export interface LongTermPort {
  addFact(scope: Pick<MemoryScope, 'orgId' | 'userId'>, fact: { text: string; skillId: string | null }): Promise<Fact>;
  listFacts(scope: Pick<MemoryScope, 'orgId' | 'userId'>, opts: { skillId?: string | null; limit: number }): Promise<Fact[]>;
  deleteFacts(scope: Pick<MemoryScope, 'orgId' | 'userId'>): Promise<number>;
}

export class InMemoryShortTerm implements ShortTermPort {
  private m = new Map<string, Turn[]>();
  private k = (s: MemoryScope) => `${s.orgId}:${s.userId}:${s.sessionId}`;
  async append(scope: MemoryScope, turn: Turn, maxTurns: number) {
    const arr = this.m.get(this.k(scope)) ?? [];
    arr.push(turn);
    this.m.set(this.k(scope), arr.slice(-maxTurns));
  }
  async recent(scope: MemoryScope, limit: number) { return (this.m.get(this.k(scope)) ?? []).slice(-limit); }
}

export class InMemoryLongTerm implements LongTermPort {
  private m = new Map<string, Fact[]>();
  private k = (s: Pick<MemoryScope, 'orgId' | 'userId'>) => `${s.orgId}:${s.userId}`;
  async addFact(scope: Pick<MemoryScope, 'orgId' | 'userId'>, f: { text: string; skillId: string | null }) {
    const fact: Fact = { id: randomUUID(), text: f.text, skillId: f.skillId, createdAt: new Date().toISOString() };
    this.m.set(this.k(scope), [...(this.m.get(this.k(scope)) ?? []), fact]);
    return fact;
  }
  async listFacts(scope: Pick<MemoryScope, 'orgId' | 'userId'>, o: { skillId?: string | null; limit: number }) {
    const all = this.m.get(this.k(scope)) ?? [];
    const f = o.skillId === undefined ? all : all.filter((x) => x.skillId === o.skillId);
    return f.slice(-o.limit);
  }
  async deleteFacts(scope: Pick<MemoryScope, 'orgId' | 'userId'>) {
    const n = (this.m.get(this.k(scope)) ?? []).length;
    this.m.delete(this.k(scope));
    return n;
  }
}

/** Fachada única: toda la memoria pasa por aquí, con la misma clave (orgId + userId + skillId). */
export class MemoryService {
  constructor(readonly short: ShortTermPort, readonly long: LongTermPort) {}
}
