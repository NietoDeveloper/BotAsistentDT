import { AppError } from '@bot/shared';
import type { ComputeOp, ComputePort, ComputeResults, Logger } from '@bot/core';
import { noopLogger } from '@bot/core';
import { EngineError, type Engine } from './protocol';

/** Prueba los motores en orden de preferencia; ante fallo de infraestructura pasa al siguiente. */
export class ComputeService implements ComputePort {
  constructor(private readonly engines: Engine[], private readonly log: Logger = noopLogger) {}

  async call<O extends ComputeOp>(op: O, values: number[], params?: Record<string, number>): Promise<ComputeResults[O]> {
    for (const engine of this.engines) {
      if (!engine.available()) continue;
      try {
        return await engine.call(op, values, params);
      } catch (err) {
        if (err instanceof EngineError && err.isClientError) throw new AppError('bad_request', 'Datos no válidos para el cálculo', 400);
        this.log.warn({ engine: engine.name, err: err instanceof Error ? err.message : String(err) }, 'engine_failed');
      }
    }
    throw new AppError('engine_unavailable', 'Motor de cálculo no disponible', 503);
  }

  async close() { await Promise.allSettled(this.engines.map((e) => e.close())); }
}
