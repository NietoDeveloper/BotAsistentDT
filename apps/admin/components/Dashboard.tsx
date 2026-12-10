'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, call } from '@/lib/client';

interface Version { version: number; status: 'draft' | 'active' | 'archived'; note: string; createdBy: string; createdAt: string; activatedAt: string | null; config: unknown }
interface SkillRow { id: string; name: string; description: string; version: string; permissions: string[]; enabled: boolean }
type Tab = 'config' | 'versions' | 'skills';

const btn = 'rounded-lg px-3.5 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-40';
 divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {versions.map((v) "truncate text-xs text-slate2">{v.note || 'Sin nota'} · {v.createdBy} · {new Date(v.createdAt).toLocaleString('es-CO')}</p>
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
