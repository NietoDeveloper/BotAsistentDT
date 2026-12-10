export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface Persona { name: string; greeting: string; placeholder: string; avatarUrl: string }
export interface ChatReply { reply: string; sessionId: string; requestId: string }

export async function fetchPersona(signal?: AbortSignal): Promise<Persona> {
  const r = await fetch(`${API_URL}/v1/public/persona`, { signal });
  if (!r.ok) throw new Error('persona');
  return r.json();
}

export async function sendChat(message: string, sessionId: string | null, signal?: AbortSignal): Promise<ChatReply> {
  const r = await fetch(`${API_URL}/v1/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message, sessionId: sessionId ?? undefined, channel: 'widget' }),
    signal,
  });
  if (r.status === 429) throw new Error('Estás escribiendo muy rápido. Dame un minuto.');
  if (!r.ok) throw new Error('No pude responder ahora mismo. Intenta de nuevo.');
  return r.json();
}
