import { cookies } from 'next/headers';

export const API = process.env.API_URL ?? 'http://localhost:4000';
const secure = process.env.NODE_ENV === 'production';

export interface Tokens { accessToken: string; refreshToken: string }

/** Los tokens viven en cookies httpOnly: el JavaScript del navegador nunca los ve. */
export async function setSession(t: Tokens) {
  const jar = await cookies();
  jar.set('maria_at', t.accessToken, { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 60 * 15 });
  jar.set('maria_rt', t.refreshToken, { httpOnly: true, secure, sameSite: 'strict', path: '/api', maxAge: 60 * 60 * 24 * 7 });
}
export async function clearSession() {
  const jar = await cookies();
  jar.delete('maria_at');
  jar.delete({ name: 'maria_rt', path: '/api' });
}
