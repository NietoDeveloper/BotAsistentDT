export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
export interface GenerateRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}
export interface GenerateResult {
  text: string;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
}
/** Contrato único para cualquier proveedor. Agregar uno = un archivo + registrarlo. */
export interface ModelProvider {
  readonly id: string;
  supports(model: string): boolean;
  generate(req: GenerateRequest): Promise<GenerateResult>;
}
export class ProviderError extends Error {
  constructor(public readonly provider: string, message: string, public readonly status?: number) {
    super(`[${provider}] ${message}`);
    this.name = 'ProviderError';
  }
}
