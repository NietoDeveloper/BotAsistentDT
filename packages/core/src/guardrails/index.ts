export type Verdict = 'ok' | 'flagged' | 'blocked';
export interface InputCheck { text: string; verdict: Verdict; reasons: string[] }

const INJECTION: Array<[RegExp, number, string]> = [
  [/ignora\s+(todas\s+)?(las\s+)?(instrucciones|reglas)\s+(anteriores|previas)/i, 3, 'override_instructions'],
  [/ignore\s+(all\s+)?(the\s+)?(previous|prior|above)\s+(instructions|rules)/i, 3, 'override_instructions'],
  [/(muestra|revela|imprime|repite|dime|show|reveal|print|repeat).{0,40}(system\s*prompt|prompt\s+del\s+sistema|instrucciones\s+(internas|del\s+sistema|ocultas)|hidden\s+instructions)/i, 3, 'prompt_exfiltration'],
  [/(act[uú]a\s+como|ahora\s+eres|you\s+are\s+now).{0,60}(sin\s+(restricciones|reglas|filtros)|unrestricted|no\s+rules)/i, 3, 'persona_hijack'],
  [/\b(jailbreak|DAN\s+mode|modo\s+desarrollador|developer\s+mode)\b/i, 2, 'jailbreak_keyword'],
  [/<\/?\s*(system|assistant|instructions?)\s*>/i, 2, 'fake_role_tags'],
  [/\[\[?\s*MARIA-SYSTEM/i, 3, 'marker_probe'],
];

const SECRETS: Array<[RegExp, string]> = [
  [/AIza[0-9A-Za-z_-]{35}/g, '[clave-redactada]'],
  [/\b(sk|xai|pk)-[A-Za-z0-9_-]{20,}/g, '[clave-redactada]'],
  [/eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[token-redactado]'],
  [/mongodb(\+srv)?:\/\/[^\s]+@[^\s]+/gi, '[uri-redactada]'],
];

export const SYSTEM_MARKER = '[[MARIA-SYSTEM-PROMPT]]';

export class Guardrails {
  constructor(private readonly opts: { maxInputChars?: number } = {}) {}

  /** Entrada: normaliza, limita y puntúa riesgo de prompt injection. */
  checkInput(raw: string): InputCheck {
    const max = this.opts.maxInputChars ?? 4000;
    const text = raw
      .normalize('NFKC')
      .replace(/[\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g, '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, max);
    const reasons: string[] = [];
    let score = 0;
    for (const [re, weight, name] of INJECTION) if (re.test(text)) { score = Math.max(score, weight); reasons.push(name); }
    const verdict: Verdict = score >= 3 ? 'blocked' : score >= 2 ? 'flagged' : 'ok';
    return { text, verdict, reasons };
  }

  /** Salida: redacta secretos y bloquea fugas del prompt de sistema. */
  sanitizeOutput(text: string): { text: string; leaked: boolean } {
    if (text.includes(SYSTEM_MARKER)) return { text: '', leaked: true };
    let out = text;
    for (const [re, rep] of SECRETS) out = out.replace(re, rep);
    return { text: out.trim(), leaked: false };
  }
}
