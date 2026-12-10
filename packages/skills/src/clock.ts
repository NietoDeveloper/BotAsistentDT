import type { Skill } from '@maria/core';

export const clockSkill: Skill = {
  id: 'clock',
  name: 'Fecha y hora',
  description: 'Responde la hora y fecha actuales en la zona horaria configurada.',
  version: '1.0.0',
  permissions: [],
  match: ({ text }) => (/(qu[eé]\s+hora\s+es|qu[eé]\s+d[ií]a\s+es|fecha\s+de\s+hoy|hora\s+actual)/i.test(text) ? 0.95 : 0),
  async run({ params, now }) {
    const timeZone = typeof params.timezone === 'string' ? params.timezone : 'America/Bogota';
    const d = now();
    const fecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'full', timeZone }).format(d);
    const hora = new Intl.DateTimeFormat('es-CO', { timeStyle: 'short', timeZone }).format(d);
    return { reply: `Hoy es ${fecha} y son las ${hora} (${timeZone}).` };
  },
};
