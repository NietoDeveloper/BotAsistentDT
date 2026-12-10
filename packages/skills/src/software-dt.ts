import type { Skill } from '@maria/core';

/** Conocimiento de dominio configurable desde admin (params.products / params.site). */
export const softwareDtSkill: Skill = {
  id: 'software-dt',
  name: 'Ecosistema Software DT',
  description: 'Responde sobre los productos del ecosistema Software DT con datos verificados.',
  version: '1.0.0',
  permissions: ['dt:read'],
  preferredModel: 'gemini-2.0-flash',
  match: ({ text }) => (/(software\s*dt|digital\s*twin|drone\s*dt|emerald|radar|education\s*dt|softwaredt|gemelo\s+digital)/i.test(text) ? 0.75 : 0),
  async run({ params }) {
    const products = Array.isArray(params.products) ? params.products.map(String) : [];
    const site = typeof params.site === 'string' ? params.site : '';
    return { modelContext: `Productos del ecosistema Software DT:\n${products.map((p) => `- ${p}`).join('\n')}${site ? `\nSitio oficial: ${site}` : ''}` };
  },
};
