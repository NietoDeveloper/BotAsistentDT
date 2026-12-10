import { AppError } from '@bot/shared';
import type { Skill } from '@bot/core';

const WANTS_ANALYSIS = /(analiza|an[aá]lisis|estad[ií]stic|resumen|anomal[ií]|at[ií]pic|promedio|desviaci[oó]n)/i;
const NUMBER = /-?\d+(?:\.\d+)?/g;
const fmt = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 4 });

/**
 * Ejemplo de skill que delega cálculo a los motores C++/Python:
 * "analiza: 10 12 11 13 95 12" → resumen estadístico + valores atípicos.
 */
export const analyticsSkill: Skill = {
  id: 'analytics',
  name: 'Análisis de series numéricas',
  description: 'Calcula estadísticas y detecta valores atípicos usando los motores de cómputo.',
  version: '1.0.0',
  permissions: ['engine:compute'],
  match: ({ text }) => (WANTS_ANALYSIS.test(text) && (text.match(NUMBER)?.length ?? 0) >= 3 ? 0.9 : 0),
  async run({ input, params, compute }) {
    const max = typeof params.maxValues === 'number' ? Math.min(Math.max(params.maxValues, 3), 5000) : 500;
    const values = (input.text.match(NUMBER) ?? []).map(Number).filter(Number.isFinite);
    if (values.length < 3) return { reply: 'Necesito al menos 3 números para analizarlos. Ejemplo: "analiza 10 12 11 95 12".' };
    if (values.length > max) return { reply: `Son demasiados valores (${values.length}). El máximo por mensaje es ${max}.` };
    try {
      const [s, a] = await Promise.all([compute.call('series.summary', values), compute.call('series.anomalies', values)]);
      const head = `Analicé ${s.count} valores: media ${fmt(s.mean)}, mediana ${fmt(s.median)}, desviación ${fmt(s.stddev)}, rango ${fmt(s.min)} a ${fmt(s.max)}.`;
      const tail = a.anomalies.length
        ? `Valores atípicos: ${a.anomalies.slice(0, 10).map((x) => `posición ${x.index + 1} (${fmt(x.value)})`).join(', ')}.`
        : 'No encontré valores atípicos.';
      return { reply: `${head}\n${tail}` };
    } catch (err) {
      if (err instanceof AppError && err.code === 'engine_unavailable') return { reply: 'El motor de cálculo no está disponible ahora mismo. Intenta de nuevo en un momento.' };
      throw err;
    }
  },
};
