import type { Skill } from '@bot/core';

/**
 * Conocimiento de dominio configurable desde el panel (params.title / items / site).
 * Es el punto de partida para skills que consulten tu catálogo, FAQ o API interna.
 */
export const knowledgeSkill: Skill = {
  id: 'knowledge',
  name: 'Base de conocimiento',
  description: 'Responde sobre los productos o servicios de la organización con datos verificados.',
  version: '1.0.0',
  permissions: ['data:read'],
  match: ({ text }) => (/(productos?|servicios?|cat[aá]logo|qu[eé]\s+(ofrecen|hacen|venden)|acerca\s+de)/i.test(text) ? 0.75 : 0),
  async run({ params }) {
    const items = Array.isArray(params.items) ? params.items.map(String) : [];
    const title = typeof params.title === 'string' ? params.title : 'Información';
    const site = typeof params.site === 'string' ? params.site : '';
    return { modelContext: `${title}:\n${items.map((p) => `- ${p}`).join('\n')}${site ? `\nSitio: ${site}` : ''}` };
  },
};
