/** Almacén clave-valor con TTL (tokens de refresh, flags efímeros). Redis en prod, memoria en dev. */
export interface KeyValueStore {
  set(key: string, value: string, ttlSec: number): Promise<void>;
  get(key: string): Promise<string | null>;
  del(key: string): Promise<void>;
}
export class InMemoryKV implements KeyValueStore {
  private m = new Map<string, { v: string; exp: number }>();
  async set(key: string, value: string, ttlSec: number) { this.m.set(key, { v: value, exp: Date.now() + ttlSec * 1000 }); }
  async get(key: string) {
    const e = this.m.get(key);
    if (!e) return null;
    if (e.exp < Date.now()) { this.m.delete(key); return null; }
    return e.v;
  }
  async del(key: string) { this.m.delete(key); }
}
