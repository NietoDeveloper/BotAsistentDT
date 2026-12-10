import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API, clearSession } from '@/lib/session';

export async function POST(req: NextRequest) {
  if (req.headers.get('x-requested-with') !== 'maria-admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const rt = (await cookies()).get('maria_rt')?.value;
  if (rt) await fetch(`${API}/v1/auth/logout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) }).catch(() => {});
  await clearSession();
  return NextResponse.json({ ok: true });
}
