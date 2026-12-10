'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, call } from '@/lib/client';

interface Version { version: number; status: 'draft' | 'active' | 'archived'; note: string; createdBy: string; createdAt: string; activatedAt: string | null; config: unknown }
interface SkillRow { id: string; name: string; description: string; version: string; permissions: string[]; enabled: boolean }
type Tab = 'config' | 'versions' | 'skills';

const btn = 'rounded-lg px-3.5 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-40';

export default function Dashboard() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  useEffect(() => { call('v1/admin/config/active').then(() => setAuthed(true)).catch(() => setAuthed(false)); }, []);
  if (authed === null) return <p className="p-10 text-slate2">Cargando…</p>;
  return authed ? <Panel onLogout={() => setAuthed(false)} /> : <Login onOk={() => setAuthed(true)} />;
}

function Login({ onOk }: { onOk: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'maria-admin' }, body: JSON.stringify({ email, password }) });
    if (r.ok) onOk(); else setErr(r.status === 429 ? 'Demasiados intentos. Espera un minuto.' : 'Correo o clave incorrectos.');
  };
  return (
    <main className="mx-auto mt-[18vh] w-[min(380px,92vw)]">
      <h1 className="text-2xl font-semibold">Panel de María</h1>
      <p className="mt-1 text-slate2">Acceso para administradores de Software DT.</p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <label className="block text-sm">Correo
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2.5 outline-none focus:border-ink" />
        </label>
        <label className="block text-sm">Clave
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2.5 outline-none focus:border-ink" />
        </label>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button className={`${btn} w-full bg-ink text-white`}>Entrar</button>
      </form>
    </main>
  );
}

function Panel({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('config');
  const [versions, setVersions] = useState<Version[]>([]);
  const [skills, setSkills] = useState<SkillRow[]>([]);
  const [editor, setEditor] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [v, s] = await Promise.all([call<{ versions: Version[] }>('v1/admin/config/versions'), call<{ skills: SkillRow[] }>('v1/admin/skills')]);
    setVersions(v.versions); setSkills(s.skills);
    const active = v.versions.find((x) => x.status === 'active');
    setEditor((cur) => cur || JSON.stringify(active?.config ?? {}, null, 2));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); setMsg({ ok: true, text: ok }); await load(); }
    catch (e) {
      const d = e instanceof ApiError && e.details ? ` — ${JSON.stringify(e.details).slice(0, 400)}` : '';
      setMsg({ ok: false, text: `${e instanceof Error ? e.message : 'Error'}${d}` });
    }
  };
  const saveDraft = () => {
    let parsed: unknown;
    try { parsed = JSON.parse(editor); } catch { return setMsg({ ok: false, text: 'El JSON no es válido.' }); }
    void run(() => call('v1/admin/config/draft', 'POST', { config: parsed, note }), 'Borrador guardado. Actívalo en Versiones.');
  };
  const logout = async () => { await fetch('/api/auth/logout', { method: 'POST', headers: { 'x-requested-with': 'maria-admin' } }); onLogout(); };

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <header className="flex items-center justify-between">
        <div><h1 className="text-xl font-semibold">Panel de María</h1><p className="text-sm text-slate2">Versión activa: v{versions.find((v) => v.status === 'active')?.version ?? '—'}</p></div>
        <button onClick={logout} className={`${btn} border border-ink/15 bg-white`}>Salir</button>
      </header>
      <nav className="mt-6 flex gap-1 border-b border-ink/10" aria-label="Secciones">
        {([['config', 'Configuración'], ['versions', 'Versiones'], ['skills', 'Skills']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k} className={`-mb-px border-b-2 px-4 py-2.5 text-sm ${tab === k ? 'border-ink font-semibold' : 'border-transparent text-slate2'}`}>{l}</button>
        ))}
      </nav>
      {msg && <p role="status" className={`mt-4 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'}`}>{msg.text}</p>}

      {tab === 'config' && (
        <section className="mt-5">
          <p className="mb-2 text-sm text-slate2">Edita la configuración (personalidad, modelos, skills, límites, UI). Se valida con Zod y se guarda como borrador; nada cambia hasta activarla.</p>
          <textarea value={editor} onChange={(e) => setEditor(e.target.value)} spellCheck={false} aria-label="Configuración en JSON" className="h-[460px] w-full rounded-lg border border-ink/15 bg-white p-3 font-mono text-[13px] leading-5 outline-none focus:border-ink" />
          <div className="mt-3 flex gap-3">
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Nota del cambio" className="flex-1 rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-ink" />
            <button onClick={saveDraft} className={`${btn} bg-ink text-white`}>Guardar borrador</button>
          </div>
        </section>
      )}

      {tab === 'versions' && (
        <section className="mt-5">
          <div className="mb-3 flex justify-end"><button onClick={() => run(() => call('v1/admin/config/rollback', 'POST'), 'Rollback aplicado.')} className={`${btn} border border-ink/15 bg-white`}>Rollback a la anterior</button></div>
          <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {versions.map((v) => (
              <li key={v.version} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">v{v.version} · <span className={v.status === 'active' ? 'text-emerald-700' : 'text-slate2'}>{v.status === 'active' ? 'activa' : v.status === 'draft' ? 'borrador' : 'archivada'}</span></p>
                  <p className="truncate text-xs text-slate2">{v.note || 'Sin nota'} · {v.createdBy} · {new Date(v.createdAt).toLocaleString('es-CO')}</p>
                </div>
                {v.status !== 'active' && <button onClick={() => run(() => call('v1/admin/config/activate', 'POST', { version: v.version }), `Versión ${v.version} activada.`)} className={`${btn} bg-ink text-white`}>Activar</button>}
                <button onClick={() => { setEditor(JSON.stringify(v.config, null, 2)); setTab('config'); }} className={`${btn} border border-ink/15`}>Editar copia</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'skills' && (
        <ul className="mt-5 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
          {skills.map((s) => (
            <li key={s.id} className="px-4 py-3">
              <p className="text-sm font-medium">{s.name} <span className="font-normal text-slate2">({s.id} · v{s.version})</span> — {s.enabled ? 'activa' : 'inactiva'}</p>
              <p className="text-sm text-slate2">{s.description}</p>
              <p className="mt-1 text-xs text-slate2">Permisos: {s.permissions.length ? s.permissions.join(', ') : 'ninguno'}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
