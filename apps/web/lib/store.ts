'use client';
import { create } from 'zustand';
import { fetchPersona, sendChat, type Persona } from './api';

export interface Msg { id: number; role: 'user' | 'assistant' | 'error'; text: string }

interface ChatState {
  open: boolean;
  sending: boolean;
  messages: Msg[];
  sessionId: string | null;
  persona: Persona | null;
  setOpen: (v: boolean) => void;
  init: () => Promise<void>;
  send: (text: string) => Promise<void>;
}

const KEY = 'maria:session';
let seq = 0;
const read = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
const write = (v: string) => { try { sessionStorage.setItem(KEY, v); } catch { /* storage bloqueado: la sesión vive en memoria */ } };

export const useChat = create<ChatState>((set, get) => ({
  open: false,
  sending: false,
  messages: [],
  sessionId: null,
  persona: null,
  setOpen: (open) => set({ open }),
  async init() {
    if (get().persona) return;
    set({ sessionId: read() });
    try { set({ persona: await fetchPersona() }); }
    catch { set({ persona: { name: 'María Saenz', greeting: 'Hola, soy María de Software DT. ¿En qué te ayudo?', placeholder: 'Pregúntale a María…', avatarUrl: '/maria.png' } }); }
  },
  async send(text) {
    const t = text.trim();
    if (!t || get().sending) return;
    set((s) => ({ open: true, sending: true, messages: [...s.messages, { id: ++seq, role: 'user', text: t }] }));
    try {
      const res = await sendChat(t, get().sessionId);
      write(res.sessionId);
      set((s) => ({ sessionId: res.sessionId, messages: [...s.messages, { id: ++seq, role: 'assistant', text: res.reply }] }));
    } catch (e) {
      set((s) => ({ messages: [...s.messages, { id: ++seq, role: 'error', text: e instanceof Error ? e.message : 'Algo salió mal.' }] }));
    } finally {
      set({ sending: false });
    }
  },
}));
