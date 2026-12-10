import type { ComputeOp, ComputeResults, Logger } from '@bot/core';
import { noopLogger } from '@bot/core';
import { CircuitBreaker } from './breaker';
import { EngineError, MAX_MESSAGE_BYTES, ResponseSchema, ResultSchemas, asEngineCode, validateInput, type Engine } from './protocol';
import { sign } from './signing';

export interface PythonEngineOptions {
  baseUrl: string;
  secret: string;
  timeoutMs?: number;
  /** Reintentos solo ante errores transitorios (busy / timeout / red). Las operaciones son idempotentes. */
  retries?: number;
  breaker?: CircuitBreaker;
  logger?: Logger;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

/** Cliente HTTP del motor Python: cada solicitud lleva firma HMAC + marca de tiempo y un id nuevo (nunca reenvía una firma usada). */
export class PythonEngine implements Engine {
  readonly name = 'python';
  private seq = 0;
  private readonly timeoutMs: number;
  private readonly retries: number;
  private readonly breaker: CircuitBreaker;
  private readonly log: Logger;
  private readonly doFetch: typeof fetch;
  private readonly now: () => number;
  private readonly url: string;

  constructor(private readonly opts: PythonEngineOptions) {
    if (opts.secret.length < 32) throw new Error('ENGINE_SECRET debe tener al menos 32 caracteres');
    const u = new URL(opts.baseUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('ENGINE_PYTHON_URL debe ser http(s)');
    this.url = `${u.origin}/v1/compute`;
    this.timeoutMs = opts.timeoutMs ?? 5000;
    this.retries = opts.retries ?? 1;
    this.breaker = opts.breaker ?? new CircuitBreaker();
    this.log = opts.logger ?? noopLogger;
    this.doFetch = opts.fetchImpl ?? fetch;
    this.now = opts.now ?? Date.now;
  }

  available() { return !this.breaker.isOpen; }
  async close() { /* sin recursos persistentes */ }

  async call<O extends ComputeOp>(op: O, values: number[], params?: Record<string, number>): Promise<ComputeResults[O]> {
    validateInput(this.name, values, params);
    let last: EngineError | undefined;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      if (!this.available()) throw new EngineError(this.name, 'engine_unavailable', 'motor no disponible');
      try {
        const raw = await this.once(op, values, params);
        const parsed = ResultSchemas[op].safeParse(raw);
        if (!parsed.success) { this.breaker.failure(); throw new EngineError(this.name, 'protocol_violation', `resultado inválido para ${op}`); }
        this.breaker.success();
        return parsed.data as ComputeResults[O];
      } catch (err) {
        const e = err instanceof EngineError ? err : new EngineError(this.name, 'engine_unavailable', err instanceof Error ? err.message : 'error de red');
        last = e;
        if (!e.isClientError && e.code !== 'protocol_violation') this.breaker.failure();
        if (!e.retryable || attempt === this.retries) break;
        await new Promise((r) => setTimeout(r, 100 + Math.random() * 150));
      }
    }
    throw last!;
  }

  private async once(op: ComputeOp, values: number[], params?: Record<string, number>): Promise<unknown> {
    const id = `p${this.now().toString(36)}${(++this.seq).toString(36)}`;
    const body = JSON.stringify({ v: 1, id, op, values, ...(params ? { params } : {}) });
    if (Buffer.byteLength(body) >= MAX_MESSAGE_BYTES) throw new EngineError(this.name, 'too_large', 'solicitud demasiado grande');
    const ts = Math.floor(this.now() / 1000).toString();

    let res: Response;
    try {
      res = await this.doFetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-engine-timestamp': ts, 'x-engine-signature': sign(this.opts.secret, ts, body) },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new EngineError(this.name, timedOut ? 'timeout' : 'engine_unavailable', timedOut ? `sin respuesta en ${this.timeoutMs}ms` : 'error de red');
    }

    const text = await res.text();
    if (text.length > MAX_MESSAGE_BYTES) throw new EngineError(this.name, 'protocol_violation', 'respuesta demasiado grande');
    let json: unknown;
    try { json = JSON.parse(text); } catch { throw new EngineError(this.name, 'protocol_violation', `respuesta no JSON (HTTP ${res.status})`); }
    const parsed = ResponseSchema.safeParse(json);
    if (!parsed.success) throw new EngineError(this.name, 'protocol_violation', `forma inválida (HTTP ${res.status})`);
    if (!parsed.data.ok) throw new EngineError(this.name, asEngineCode(parsed.data.error.code), parsed.data.error.message);
    if (parsed.data.id !== id) throw new EngineError(this.name, 'protocol_violation', 'id de respuesta no coincide');
    return parsed.data.result;
  }
}
