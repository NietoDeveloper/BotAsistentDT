import type { ModelProvider } from './types';

export class ModelRegistry {
  private providers: ModelProvider[] = [];
  register(p: ModelProvider) { this.providers.push(p); return this; }
  resolve(model: string): ModelProvider | undefined { return this.providers.find((p) => p.supports(model)); }
  has(model: string) { return !!this.resolve(model); }
  list() { return this.providers.map((p) => p.id); }
}
