import { NextResponse, type NextRequest } from 'next/server';
import { API, setSession } from '@/lib/session';

export async function POST(req: NextRequest) {
  if (req.headers.get('x-requested-with') !== 'maria-admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const r = await fetch(`${API}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': req.headers.get('x-forwarded-for') ?? '' },
    body: await req.text(),
    cache: 'no-store',
  });
  if (!r.ok) return NextResponse.json({ error: 'Credenciales inválidas' }, { status: r.status === 429 ? 429 : 401 });
  await setSession(await r.json());
  return NextResponse.json({ ok: true });
}
