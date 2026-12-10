import { postJson } from './http';
import { ProviderError, type GenerateRequest, type GenerateResult, type ModelProvider } from './types';

/** Google Gemini (REST). Modelo por defecto recomendado: gemini-2.0-flash */
export class GeminiProvider implements ModelProvider {
  readonly id = 'gemini';
  constructor(private readonly apiKey: string) {}
  supports(model: string) { return model.startsWith('gemini'); }
  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const system = req.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const contents = req.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    const data = await postJson(
      this.id,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:generateContent`,
      { 'x-goog-api-key': this.apiKey },
      {
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        contents,
        generationConfig: { temperature: req.temperature, maxOutputTokens: req.maxTokens },
      },
      req.timeoutMs,
    );
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
    if (!text) throw new ProviderError(this.id, 'respuesta vacía');
    return {
      text,
      model: req.model,
      usage: { inputTokens: data.usageMetadata?.promptTokenCount ?? 0, outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0 },
    };
  }
}

/** Cualquier API compatible con OpenAI (xAI Grok por defecto). */
export class OpenAICompatibleProvider implements ModelProvider {
  constructor(
    readonly id: string,
    private readonly apiKey: string,
    private readonly baseUrl: string,
    private readonly prefixes: string[],
  ) {}
  static grok(apiKey: string) { return new OpenAICompatibleProvider('xai', apiKey, 'https://api.x.ai/v1', ['grok']); }
  supports(model: string) { return this.prefixes.some((p) => model.startsWith(p)); }
  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const data = await postJson(
      this.id,
      `${this.baseUrl}/chat/completions`,
      { authorization: `Bearer ${this.apiKey}` },
      { model: req.model, messages: req.messages, temperature: req.temperature, max_tokens: req.maxTokens },
      req.timeoutMs,
    );
    const text = String(data.choices?.[0]?.message?.content ?? '').trim();
    if (!text) throw new ProviderError(this.id, 'respuesta vacía');
    return { text, model: req.model, usage: { inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 } };
  }
}

/** Anthropic Claude (Messages API). */
export class AnthropicProvider implements ModelProvider {
  readonly id = 'anthropic';
  constructor(private readonly apiKey: string) {}
  supports(model: string) { return model.startsWith('claude'); }
  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const system = req.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const data = await postJson(
      this.id,
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' },
      {
        model: req.model,
        system: system || undefined,
        max_tokens: req.maxTokens ?? 700,
        temperature: req.temperature,
        messages: req.messages.filter((m) => m.role !== 'system'),
      },
      req.timeoutMs,
    );
    const text = (data.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('').trim();
    if (!text) throw new ProviderError(this.id, 'respuesta vacía');
    return { text, model: req.model, usage: { inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 } };
  }
}

/**
 * Proveedor local determinista. Permite correr toda la plataforma sin claves
 * (desarrollo, tests, CI). Si el orquestador le pasa contexto de una skill, lo devuelve.
 */
export class MockProvider implements ModelProvider {
  readonly id = 'mock';
  supports(model: string) { return model.startsWith('mock'); }
  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const last = [...req.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const ctx = req.messages.find((m) => m.role === 'system' && m.content.includes('[CONTEXTO_SKILL]'));
    const text = ctx
      ? ctx.content.split('[CONTEXTO_SKILL]')[1]!.trim().slice(0, 600)
      : `Te escuché: "${last.slice(0, 140)}". Estoy en modo local (sin modelo conectado); configura GEMINI_API_KEY para respuestas reales.`;
    return { text, model: req.model, usage: { inputTokens: Math.ceil(last.length / 4), outputTokens: Math.ceil(text.length / 4) } };
  }
}
