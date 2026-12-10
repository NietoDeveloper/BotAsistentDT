'use client';
import { useEffect, useRef, useState } from 'react';
import { useChat } from '@/lib/store';

/** Widget compacto: foto tipo pasaporte + buscador de un renglón. El historial se despliega hacia arriba. */
export default function AssistantWidget({ embedded = false }: { embedded?: boolean }) {
  const { open, sending, messages, persona, setOpen, init, send } = useChat();
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { void init(); }, [init]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [messages, sending, open]);
  useEffect(() => {
    if (embedded) window.parent.postMessage({ type: 'bot:state', open }, '*');
  }, [embedded, open]);

  const name = persona?.name ?? 'Asistente';
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = text;
    setText('');
    void send(v);
  };

  return (
    <section
      aria-label={`Chat con ${name}`}
      className={embedded ? 'flex h-full w-full flex-col justify-end p-3' : 'fixed inset-x-0 bottom-5 z-50 mx-auto flex w-[min(440px,calc(100vw-24px))] flex-col gap-2'}
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
    >
      {open && (
        <div className="flex max-h-[min(440px,60vh)] min-h-0 flex-1 animate-rise flex-col overflow-hidden rounded-[22px] border border-ink/10 bg-white/[.98] shadow-bar backdrop-blur-xl">
          <header className="flex items-center justify-between border-b border-ink/10 px-4 py-2.5">
            <div className="leading-tight">
              <p className="text-[14px] font-semibold">{name}</p>
              <p className="text-[12px] text-slate2">Asistente virtual</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar conversación" className="grid h-8 w-8 place-items-center rounded-full text-slate2 hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
          </header>
          <div ref={listRef} role="log" aria-live="polite" className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
            {persona && <Bubble role="assistant" text={persona.greeting} />}
            {messages.map((m) => <Bubble key={m.id} role={m.role} text={m.text} />)}
            {sending && (
              <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-mist px-3.5 py-3" aria-label="El asistente está escribiendo">
                {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-dot rounded-full bg-slate2" style={{ animationDelay: `${i * 0.16}s` }} />)}
              </div>
            )}
          </div>
        </div>
      )}

      <form onSubmit={submit} className="flex items-center gap-3 rounded-[22px] border border-ink/10 bg-white/85 p-2 pr-2.5 shadow-bar backdrop-blur-xl">
        <button type="button" onClick={() => { setOpen(!open); inputRef.current?.focus(); }} aria-label={open ? 'Ocultar conversación' : 'Abrir conversación'} aria-expanded={open}
          className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md ring-1 ring-ink/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
          {/* Foto tipo pasaporte (relación 7:9) */}
          <img src={persona?.avatarUrl ?? '/avatar.svg'} alt={name} width={44} height={56} className="h-full w-full object-cover object-top" />
          <span className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full bg-sodium ring-2 ring-white" aria-hidden />
        </button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Escribe tu mensaje</span>
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            autoComplete="off"
            placeholder={persona?.placeholder ?? 'Pregúntale a el asistente…'}
            className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-slate2/80"
          />
        </label>
        <button type="submit" disabled={!text.trim() || sending} aria-label="Enviar mensaje"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-sodium transition-opacity disabled:opacity-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </form>
    </section>
  );
}

function Bubble({ role, text }: { role: 'user' | 'assistant' | 'error'; text: string }) {
  const base = 'max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[14.5px] leading-[1.45] animate-rise';
  if (role === 'user') return <div className={`${base} ml-auto rounded-br-md bg-ink text-white`}>{text}</div>;
  if (role === 'error') return <div role="alert" className={`${base} rounded-bl-md border border-sodium bg-sodium/15`}>{text}</div>;
  return <div className={`${base} rounded-bl-md bg-mist`}>{text}</div>;
}
