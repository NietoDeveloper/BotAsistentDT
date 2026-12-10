import { createHash, randomBytes } from 'node:crypto';
import type { Env } from '@maria/config';
import type { KeyValueStore } from '@maria/core';
import type { Role } from '@maria/shared';
import { hashPassword, verifyPassword } from './password';

const REFRESH_TTL = 60 * 60 * 24 * 7;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export class AuthService {
  private readonly dummy = hashPassword('dummy-password-for-timing');
  constructor(private readonly env: Env, private readonly kv: KeyValueStore) {}

  /** Un único admin definido por entorno en v1. Compara en tiempo constante aunque el email no coincida. */
  verifyAdmin(email: string, password: string): { sub: string; role: Role } | null {
    const stored = this.env.ADMIN_PASSWORD_HASH ?? (this.env.NODE_ENV !== 'production' && this.env.ADMIN_PASSWORD ? hashPassword(this.env.ADMIN_PASSWORD) : null);
    const emailOk = email.toLowerCase() === this.env.ADMIN_EMAIL.toLowerCase();
    const passOk = verifyPassword(password, stored ?? this.dummy);
    return emailOk && passOk && stored ? { sub: this.env.ADMIN_EMAIL, role: 'admin' } : null;
  }

  async issueRefresh(user: { sub: string; role: Role }): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.kv.set(`rt:${sha(token)}`, JSON.stringify(user), REFRESH_TTL);
    return token;
  }

  /** Rotación: el refresh token se consume una sola vez. Reusarlo devuelve null. */
  async rotate(token: string): Promise<{ sub: string; role: Role } | null> {
    const key = `rt:${sha(token)}`;
    const raw = await this.kv.get(key);
    if (!raw) return null;
    await this.kv.del(key);
    return JSON.parse(raw) as { sub: string; role: Role };
  }

  async revoke(token: string) { await this.kv.del(`rt:${sha(token)}`); }
}
