import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API, setSession } from '@/lib/session';

/** BFF: reenvía SOLO /v1/admin/* a la API, agrega el Bearer desde la cookie y renueva el token si expiró. */
async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const target = (await ctx.params).path.join('/');
  if (!/^v1\/admin\/[a-z0-9/_-]+$/i.test(target)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (req.method !== 'Gria_rt')?.value;
    if (rt) {
      const r = await fetch(`${API}/v1/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }), cache: 'no-store' });
      if (r.ok) { const t = await r.json(); await setSession(t); res = await call(t.accessToken); }
    }
  }
  return new NextResponse(await res.text(), { status: res.status, headers: { 'content-type': 'application/json' } });
}
export { proxy as GET, proxy as POST };
