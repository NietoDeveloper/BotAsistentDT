import type { Skill } from '@maria/core';

const REMEMBER = /\b(recuerda|acu[eé]rdate|anota|guarda)\b[^.?!]*?\bque\b\s+(.+)/i;
const RECALL = /(qu[eé]\s+(recuerdas|sabes)\s+(de|sobre)\s+m[ií]|qu[eé]\s+recuerdas)/i;
const FORGET = /(olvida|borra)\s+(todo|lo\s+que\s+sabes)/i;

/** Memoria explícita: el usuario decide qué recordar. Persistente por org:user. */
export const memorySkill: Skill = {
  id: 'memory',
  name: 'Memoria del usuario',
  description: 'Guarda, lista y borra hechos que el usuario pide recordar.',
  version: '1.0.0',
  permissions: ['memory:read', 'memory:write'],
  match: ({ text }) => (REMEMBER.test(text) || RECALL.test(text) || FORGET.test(text) ? 0.9 : 0),
  async run({ input, memory }) {
    if (FORGET.test(input.text)) {
      const n = await memory.forgetAll();
      return { reply: n ? `Listo, borré ${n} cosa${n === 1 ? '' : 's'} que tenía anotada${n === 1 ? '' : 's'}.` : 'No tenía nada guardado sobre ti.' };
    }
    const m = input.text.match(REMEMBER);
    if (m?.[2]) {
      await memory.remember(m[2].trim());
      return { reply: 'Anotado. Lo tendré presente.' };
    }
    const facts = await memory.list(10);
    if (!facts.length) return { reply: 'Aún no me has pedido recordar nada. Dime "recuerda que…" y lo guardo.' };
    return { reply: `Esto es lo que tengo anotado:\n${facts.map((f) => `• ${f.text}`).join('\n')}` };
  },
};
