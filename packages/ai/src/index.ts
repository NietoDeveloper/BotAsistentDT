export * from './types';
export * from './providers';
export * from './registry';
import { ModelRegistry } from './registry';
import { AnthropicProvider, GeminiProvider, MockProvider, OpenAICompatibleProvider } from './providers';

/** Construye el registro según las claves disponibles. Mock siempre está registrado. */
export function createModelRegistry(keys: { gemini?: string; xai?: string; anthropic?: string }) {
  const r = new ModelRegistry();
  if (keys.gemini) r.register(new GeminiProvider(keys.gemini));
  if (keys.xai) r.register(OpenAICompatibleProvider.grok(keys.xai));
  if (keys.anthropic) r.register(new AnthropicProvider(keys.anthropic));
  r.register(new MockProvider());
  return r;
}
