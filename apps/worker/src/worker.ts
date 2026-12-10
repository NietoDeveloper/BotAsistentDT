/**
 * ESQUELETO v1 — procesa trabajos en background vía BullMQ (Redis).
 * Hoy solo registra "system.ping". Aquí vivirán (v1.1+):
 *   - memory.summarize  → resumir conversaciones largas hacia memoria persistente
 *   - dt.sync           → sincronizar datos desde Software DT / Digital Twin DT / Radar Drones DT
 *   - dt.python-job / dt.cpp-job → delegar cargas pesadas (visión, radar) a servicios Python/C++
 * Agregar un job = añadir una función a `handlers`.
 */
import { Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { pino } from 'pino';
import { loadEnv } from '@maria/config';

const env = loadEnv();
const log = pino({ level: env.LOG_LEVEL, base: { service: 'maria-worker' } });

if (!env.REDIS_URL) {
  log.warn('REDIS_URL no definida: el worker no tiene cola que procesar. Saliendo.');
  process.exit(0);
}

type Handler = (data: any, job: Job) => Promise<unknown>;
const handlers: Record<string, Handler> = {
  'system.ping': async () => ({ pong: new Date().toISOString() }),
};

const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const worker = new Worker(
  'maria-jobs',
  async (job) => {
    const h = handlers[job.name];
    if (!h) throw new Error(`Job desconocido: ${job.name}`);
    return h(job.data, job);
  },
  { connection, concurrency: 4 },
);
worker.on('completed', (job) => log.info({ jobId: job.id, name: job.name }, 'job_ok'));
worker.on('failed', (job, err) => log.error({ jobId: job?.id, name: job?.name, err: err.message }, 'job_failed'));

const stop = async () => { await worker.close(); await connection.quit(); process.exit(0); };
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
log.info('worker listo');
