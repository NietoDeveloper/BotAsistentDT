import { z } from 'zod';
import type { ComputeOp, ComputeResults } from '@bot/core';

export const MAX_MESSAGE_BYTES = 4 * 1024 * 1024;
export const MAX_VALUES = 100_000;

export type EngineErrorCode =
  | 'bad_request' | 'unsupported_op' | 'too_large' | 'busy' | 'timeout' | 'internal'
  | 'unauthorized' | 'engine_unavailable' | 'protocol_violation';

/** Errores "del cliente": no se reintentan ni se prueba otro motor (fallarían igual). */
const CLIENT_ERRORS = new Set<EngineErrorCode>(['bad_request', 'unsupported_op', 'too_large']);

export class EngineError extends Error {
  constructor(public readonly engine: string, public readonly code: EngineErrorCode, message: string) {
    super(`[${engine}] ${code}: ${message}`);
    this.name = 'EngineError';
  }
  get isClientError() { return CLIENT_ERRORS.has(this.code); }
  get retryable() { return this.code === 'busy' || this.code === 'timeout' || this.code === 'engine_unavailable'; }
}

const finite = z.number().refine(Number.isFinite);
const ErrorBody = z.object({
  v: z.literal(1),
  id: z.string().nullable(),
  ok: z.literal(false),
  error: z.object({ code: z.string(), message: z.string() }),
});
const OkBody = z.object({ v: z.literal(1), id: z.string(), ok: z.literal(true), result: z.unknown() });
export const ResponseSchema = z.union([OkBody, ErrorBody]);

/** Las respuestas de los motores NO son de confianza: se validan antes de llegar a una skill. */
export const ResultSchemas: { [O in ComputeOp]: z.ZodType<ComputeResults[O]> } = {
  'series.summary': z.object({ count: z.number().int().nonnegative(), min: finite, max: finite, mean: finite, stddev: finite, median: finite }).strict(),
  'series.anomalies': z.object({
    method: z.enum(['mad', 'meanad']),
    median: finite,
    spread: finite,
    anomalies: z.array(z.object({ index: z.number().int().nonnegative(), value: finite, score: finite }).strict()).max(MAX_VALUES),
  }).strict(),
  'series.ewma': z.object({ smoothed: z.array(finite).max(MAX_VALUES) }).strict(),
};

const KNOWN: ReadonlySet<string> = new Set(['bad_request', 'unsupported_op', 'too_large', 'busy', 'timeout', 'internal', 'unauthorized']);
export const asEngineCode = (c: string): EngineErrorCode => (KNOWN.has(c) ? (c as EngineErrorCode) : 'internal');

export interface Engine {
  readonly name: string;
  /** false si el circuit breaker está abierto. */
  available(): boolean;
  call<O extends ComputeOp>(op: O, values: number[], params?: Record<string, number>): Promise<ComputeResults[O]>;
  close(): Promise<void>;
}

export function validateInput(engine: string, values: number[], params: Record<string, number> | undefined) {
  if (values.length === 0) throw new EngineError(engine, 'bad_request', 'values vacío');
  if (values.length > MAX_VALUES) throw new EngineError(engine, 'too_large', 'demasiados valores');
  if (!values.every((x) => Number.isFinite(x))) throw new EngineError(engine, 'bad_request', 'values contiene valores no finitos');
  if (params && !Object.values(params).every((x) => Number.isFinite(x))) throw new EngineError(engine, 'bad_request', 'params no finito');
}
