import type { BotConfig, Channel } from '@maria/shared';

export type Complexity = 'low' | 'medium' | 'high';

/** Clasificación determinista y barata (sin llamar a ningún modelo). */
export function classifyComplexity(text: string): Complexity {
  const t = text.toLowerCase();
  const hard = /(analiza|compara|arquitectura|diseña|estrategia|por qué|paso a paso|optimiza|depura|refactor|trade-?off)/.test(t);
  if (text.length > 600 || (hard && text.length > 120)) return 'high';
  if (text.length > 200 || hard) return 'medium';
  return 'low';
}

export interface RouteContext { skillId: string | null; complexity: Complexity; channel: Channel; skillPreferred?: string }

/** Devuelve la lista ordenada de modelos a intentar (con fallback automático). */
export function selectModels(models: BotConfig['models'], ctx: RouteContext, isAvailable: (m: string) => boolean): string[] {
  const ordered: string[] = [];
  if (models.forcedModel) ordered.push(models.forcedModel);
  else {
    const rule = models.routingRules.find(
      (r) =>
        (r.when.skill === undefined || r.when.skill === ctx.skillId) &&
        (r.when.complexity === undefined || r.when.complexity === ctx.complexity) &&
        (r.when.channel === undefined || r.when.channel === ctx.channel),
    );
    if (rule) ordered.push(rule.model);
    if (ctx.skillPreferred) ordered.push(ctx.skillPreferred);
    ordered.push(models.defaultModel);
  }
  ordered.push(models.fallback);
  return [...new Set(ordered)].filter(isAvailable);
}
