import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API, setSession } from '@/lib/session';

/** BFF: reenvía SOLO /v1/admin/* a la API, agrega el Bearer desde la cookie y renueva el token si expiró. */
async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const target = (await ctx.params).path.join('/');
  if (!/^v1\/admin\/[a-z0-9/_-]+$/i.test(target)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (req.method !== 'GET' && req.headers.get('x-requested-with') !== 'maria-admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const jar = await cookies();
  const body = req.method === 'GET' ? undefined : await req.text();
  const call = (token?: string) =>
    fetch(`${API}/${target}`, { method: req.method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body, cache: 'no-store' });

  let res = await call(jar.get('maria_at')?.value);
  if (res.status === 401) {
    const rt = jar.get('maria_rt')?.value;
    if (rt) {
      const r = await fetch(`${API}/v1/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }), cache: 'no-store' });
      if (r.ok) { const t = await r.json(); await setSession(t); res = await call(t.accessToken); }
    }
  }
  return new NextResponse(await res.text(), { status: res.status, headers: { 'content-type': 'application/json' } });
}
export { proxy as GET, proxy as POST };
