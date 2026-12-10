import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import type { ComputeOp, ComputeResults, Logger } from '@bot/core';
import { noopLogger } from '@bot/core';
import { CircuitBreaker } from './breaker';
import { EngineError, MAX_MESSAGE_BYTES, ResponseSchema, ResultSchemas, asEngineCode, validateInput, type Engine } from './protocol';

export interface CppEngineOptions {
  command: string;
  args?: string[];
  timeoutMs?: number;
  /** Solicitudes simultáneas en vuelo (el motor las atiende en orden). */
  maxInflight?: number;
  breaker?: CircuitBreaker;
  logger?: Logger;
}

type Child = ChildProcessByStdio<Writable, Readable, null>;
interface Pending { op: ComputeOp; resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }

/**
 * Cliente del motor C++ (JSON-lines por stdio). Garantías:
 *  - timeout por solicitud; si vence se MATA el proceso (un motor colgado bloquearía la cola) y se reinicia al siguiente uso
 *  - si el proceso muere, todas las solicitudes pendientes fallan de inmediato y se reinicia perezosamente
 *  - líneas de salida acotadas (un motor defectuoso no puede agotar la memoria de la API)
 *  - circuit breaker para no martillar un binario roto
 */
export class CppEngine implements Engine {
  readonly name = 'cpp';
  private child: Child | null = null;
  private buf = '';
  private seq = 0;
  private closed = false;
  private readonly pending = new Map<string, Pending>();
  private readonly timeoutMs: number;
  private readonly maxInflight: number;
  private readonly breaker: CircuitBreaker;
  private readonly log: Logger;

  constructor(private readonly opts: CppEngineOptions) {
    this.timeoutMs = opts.timeoutMs ?? 5000;
    this.maxInflight = opts.maxInflight ?? 8;
    this.breaker = opts.breaker ?? new CircuitBreaker();
    this.log = opts.logger ?? noopLogger;
  }

  available() { return !this.closed && !this.breaker.isOpen; }

  async call<O extends ComputeOp>(op: O, values: number[], params?: Record<string, number>): Promise<ComputeResults[O]> {
    validateInput(this.name, values, params);
    if (!this.available()) throw new EngineError(this.name, 'engine_unavailable', 'motor no disponible');
    if (this.pending.size >= this.maxInflight) throw new EngineError(this.name, 'busy', 'demasiadas solicitudes en vuelo');

    const id = `c${++this.seq}`;
    const line = JSON.stringify({ v: 1, id, op, values, ...(params ? { params } : {}) });
    if (Buffer.byteLength(line) >= MAX_MESSAGE_BYTES) throw new EngineError(this.name, 'too_large', 'solicitud demasiado grande');

    const child = this.ensureChild();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.breaker.failure();
        reject(new EngineError(this.name, 'timeout', `sin respuesta en ${this.timeoutMs}ms`));
        this.killChild('timeout'); // desbloquea la cola
      }, this.timeoutMs);
      this.pending.set(id, { op, resolve, reject, timer });
      child.stdin.write(line + '\n', (err) => {
        if (err) this.failPending(id, new EngineError(this.name, 'engine_unavailable', 'no se pudo escribir al motor'));
      });
    });

    const parsed = ResultSchemas[op].safeParse(raw);
    if (!parsed.success) {
      this.breaker.failure();
      throw new EngineError(this.name, 'protocol_violation', `resultado inválido para ${op}`);
    }
    return parsed.data as ComputeResults[O];
  }

  async close(): Promise<void> {
    this.closed = true;
    this.killChild('close');
  }

  // ───────── internos ─────────
  private ensureChild(): Child {
    if (this.child) return this.child;
    const child = spawn(this.opts.command, this.opts.args ?? [], { stdio: ['pipe', 'pipe', 'inherit'], env: {}, windowsHide: true });
    this.child = child;
    this.buf = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => this.onData(child, chunk));
    child.stdin.on('error', () => { /* EPIPE: lo gestiona 'exit' */ });
    child.on('error', (err) => {
      this.log.error({ err: err.message, command: this.opts.command }, 'engine_cpp_spawn_error');
      this.onExit(child, 'spawn_error');
    });
    child.on('exit', (code, signal) => {
      this.log.warn({ code, signal }, 'engine_cpp_exit');
      this.onExit(child, 'exit');
    });
    return child;
  }

  private onData(child: Child, chunk: string) {
    if (child !== this.child) return;
    this.buf += chunk;
    for (let nl = this.buf.indexOf('\n'); nl !== -1; nl = this.buf.indexOf('\n')) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      this.onLine(line);
    }
    if (this.buf.length > MAX_MESSAGE_BYTES) {
      this.log.error({}, 'engine_cpp_line_too_long');
      this.breaker.failure();
      this.killChild('protocol_violation');
    }
  }

  private onLine(line: string) {
    let json: unknown;
    try { json = JSON.parse(line); } catch { this.violation('salida no JSON'); return; }
    const res = ResponseSchema.safeParse(json);
    if (!res.success) { this.violation('respuesta con forma inválida'); return; }
    const body = res.data;
    const id = body.id;
    if (id === null) { // error global del motor (p. ej. línea demasiado larga): sin correlación posible
      this.log.warn({ code: body.ok ? undefined : body.error.code }, 'engine_cpp_uncorrelated');
      return;
    }
    const p = this.pending.get(id);
    if (!p) return; // respuesta tardía de una solicitud ya vencida
    clearTimeout(p.timer);
    this.pending.delete(id);
    if (body.ok) { this.breaker.success(); p.resolve(body.result); return; }
    const code = asEngineCode(body.error.code);
    if (code !== 'bad_request' && code !== 'unsupported_op' && code !== 'too_large') this.breaker.failure(); else this.breaker.success();
    p.reject(new EngineError(this.name, code, body.error.message));
  }

  private violation(msg: string) {
    this.log.error({ msg }, 'engine_cpp_protocol_violation');
    this.breaker.failure();
    this.killChild('protocol_violation');
  }

  private failPending(id: string, err: EngineError) {
    const p = this.pending.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(id);
    p.reject(err);
  }

  private onExit(child: Child, reason: string) {
    if (child !== this.child) return;
    this.child = null;
    if (!this.closed && this.pending.size > 0) this.breaker.failure();
    this.failAll(new EngineError(this.name, 'engine_unavailable', `motor terminado (${reason})`));
  }

  private failAll(err: EngineError) {
    for (const [id, p] of [...this.pending]) { clearTimeout(p.timer); this.pending.delete(id); p.reject(err); }
  }

  private killChild(reason: string) {
    const child = this.child;
    if (!child) return;
    this.child = null;
    this.failAll(new EngineError(this.name, 'engine_unavailable', `motor reiniciado (${reason})`));
    child.stdin.end();
    child.kill('SIGKILL');
  }
}
