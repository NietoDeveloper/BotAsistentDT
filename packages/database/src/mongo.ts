import { randomUUID } from 'node:crypto';
import { MongoClient, type Db } from 'mongodb';
import type { ConfigRepository, Fact, LongTermPort, MemoryScope } from '@maria/core';
import type { ConfigVersion } from '@maria/shared';

export async function connectMongo(uri: string, dbName: string): Promise<{ client: MongoClient; db: Db }> {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(dbName);
  await db.collection('config_versions').createIndex({ version: 1 }, { unique: true });
  await db.collection('facts').createIndex({ orgId: 1, userId: 1, createdAt: 1 });
  return { client, db };
}

type Scope = Pick<MemoryScope, 'orgId' | 'userId'>;

export class MongoLongTerm implements LongTermPort {
  constructor(private readonly db: Db) {}
  private c = () => this.db.collection<Fact & Scope>('facts');
  async addFact(scope: Scope, f: { text: string; skillId: string | null }) {
    const fact = { id: randomUUID(), text: f.text, skillId: f.skillId, createdAt: new Date().toISOString(), ...scope };
    await this.c().insertOne(fact);
    return { id: fact.id, text: fact.text, skillId: fact.skillId, createdAt: fact.createdAt };
  }
  async listFacts(scope: Scope, o: { skillId?: string | null; limit: number }) {
    const q: Record<string, unknown> = { orgId: scope.orgId, userId: scope.userId };
    if (o.skillId !== undefined) q.skillId = o.skillId;
    const rows = await this.c().find(q, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(o.limit).toArray();
    return rows.reverse().map(({ id, text, skillId, createdAt }) => ({ id, text, skillId, createdAt }));
  }
  async deleteFacts(scope: Scope) {
    return (await this.c().deleteMany({ orgId: scope.orgId, userId: scope.userId })).deletedCount;
  }
}

export class MongoConfigRepository implements ConfigRepository {
  constructor(private readonly db: Db) {}
  private c = () => this.db.collection<ConfigVersion>('config_versions');
  async list() { return this.c().find({}, { projection: { _id: 0 } }).sort({ version: -1 }).toArray() as Promise<ConfigVersion[]>; }
  async get(version: number) { return (await this.c().findOne({ version }, { projection: { _id: 0 } })) as ConfigVersion | null; }
  async insert(v: ConfigVersion) { await this.c().insertOne({ ...v }); }
  async update(version: number, patch: Partial<ConfigVersion>) { await this.c().updateOne({ version }, { $set: patch }); }
}
