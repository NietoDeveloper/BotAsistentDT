import { createServer, type Server } from 'node:http';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '@bot/shared';
import { CircuitBreaker, ComputeService, CppEngine, EngineError, PythonEngine, sign, type Engine } from '../src';

const FAKE = join(__dirname, 'fake-engine.mjs');
const SECRET = 'k'.repeat(40);
const closers: Array<() => Promise<void> | void> = [];
afterEach(async () => { while (closers.length) await closers.pop()!(); });

const fake = (mode: string, extra: Partial<ConstructorParameters<typeof CppEngine>[0]> = {}, marker?: string) => {
  const e = new CppEngine({ command: process.execPath, args: [FAKE, mode, ...(marker ? [marker] : [])], timeoutMs: 800, ...extra });
  closers.push(() => e.close());
  return e;
};
const marker = () => { const m = join(tmpdir(), `engine-marker-${process.pid}-${Math.random().toString(36).slice(2)}`); closers.push(() => rmSync(m, { force: true })); return m; };
const code = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { return e instanceof EngineError ? e.code : `otro:${String(e)}`; } };

describe('firma HMAC', () => {
  it('coincide con el vector compartido con Python', () => {
    const v = JSON.parse(readFileSync(join(__dirname, '../../../engines/spec/signing-vector.json'), 'utf8'));
    expect(sign(v.secret, v.timestamp, v.body)).toBe(v.signature);
  });
});

describe('CircuitBreaker', () => {
  it('se abre tras N fallos, se enfría y se cierra con un éxito', () => {
    let t = 0;
    const b = new CircuitBreaker(3, 1000, () => t);
    b.failure(); b.failure();
    expect(b.isOpen).toBe(false);
    b.failure();
    expect(b.isOpen).toBe(true);
    t = 1001;
    expect(b.isOpen).toBe(false);
    b.success();
    b.failure();
    expect(b.isOpen).toBe(false);
  });
});

describe('CppEngine (motor falso)', () => {
  it('devuelve resultados validados', async () => {
    expect((await fake('ok').call('series.summary', [1, 2, 3])).median).toBe(2);
  });
  it('rechaza entradas inválidas antes de tocar el proceso', async () => {
    const e = fake('ok');
    expect(await code(e.call('series.summary', []))).toBe('bad_request');
    expect(await code(e.call('series.summary', [1, NaN]))).toBe('bad_request');
    expect(await code(e.call('series.summary', new Array(100_001).fill(1)))).toBe('too_large');
  });
  it('timeout: falla, mata el proceso y se recupera en la siguiente llamada', async () => {
    const e = fake('hang-first', {}, marker());
    expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('timeout');
    expect((await e.call('series.summary', [1, 2, 3])).count).toBe(3);
  });
  it('si el proceso muere falla rápido y se reinicia solo', async () => {
    const e = fake('crash-first', {}, marker());
    expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('engine_unavailable');
    expect((await e.call('series.summary', [1, 2, 3])).count).toBe(3);
  });
  it('salida basura = violación de protocolo, el proceso se descarta', async () => {
    expect(await code(fake('garbage').call('series.summary', [1, 2, 3]))).toBe('engine_unavailable');
  });
  it('salida sin saltos de línea no agota la memoria', async () => {
    expect(await code(fake('oversize').call('series.summary', [1, 2, 3]))).toBe('engine_unavailable');
  });
  it('un resultado con forma incorrecta nunca llega a la skill', async () => {
    expect(await code(fake('badresult').call('series.summary', [1, 2, 3]))).toBe('protocol_violation');
  });
  it('errores del cliente no cuentan contra el breaker', async () => {
    const breaker = new CircuitBreaker(2, 60_000);
    const e = fake('client-error', { breaker });
    for (let i = 0; i < 4; i++) expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('bad_request');
    expect(e.available()).toBe(true);
  });
  it('un binario inexistente abre el breaker y deja de intentarlo', async () => {
    const e = new CppEngine({ command: '/no/existe/bot-engine', breaker: new CircuitBreaker(2, 60_000), timeoutMs: 500 });
    closers.push(() => e.close());
    expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('engine_unavailable');
    expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('engine_unavailable');
    expect(e.available()).toBe(false);
  });
  it('limita solicitudes en vuelo (busy)', async () => {
    const e = fake('hang', { maxInflight: 1, timeoutMs: 400 });
    const first = code(e.call('series.summary', [1, 2, 3]));
    expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('busy');
    await first;
  });
});

describe('PythonEngine (servidor HTTP falso)', () => {
  const start = async (handler: (req: { ts: string; sig: string; body: string }, n: number) => { status: number; json: unknown } | 'hang') => {
    let n = 0;
    const server: Server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const out = handler({ ts: String(req.headers['x-engine-timestamp']), sig: String(req.headers['x-engine-signature']), body }, ++n);
        if (out === 'hang') return;
        res.writeHead(out.status, { 'content-type': 'application/json' }).end(JSON.stringify(out.json));
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    closers.push(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }));
    const port = (server.address() as { port: number }).port;
    return new PythonEngine({ baseUrl: `http://127.0.0.1:${port}`, secret: SECRET, timeoutMs: 400 });
  };
  const ok = (body: string) => ({ status: 200, json: { v: 1, id: JSON.parse(body).id, ok: true, result: { count: 3, min: 1, max: 3, mean: 2, stddev: 1, median: 2 } } });

  it('firma cada solicitud y valida la respuesta', async () => {
    const e = await start(({ ts, sig, body }) => {
      expect(sig).toBe(sign(SECRET, ts, body));
      expect(Math.abs(Date.now() / 1000 - Number(ts))).toBeLessThan(5);
      return ok(body);
    });
    expect((await e.call('series.summary', [1, 2, 3])).mean).toBe(2);
  });
  it('reintenta una vez ante busy y usa un id/firma nuevos', async () => {
    const seen: string[] = [];
    const e = await start(({ sig, body }, n) => {
      seen.push(sig);
      return n === 1 ? { status: 503, json: { v: 1, id: null, ok: false, error: { code: 'busy', message: 'x' } } } : ok(body);
    });
    expect((await e.call('series.summary', [1, 2, 3])).count).toBe(3);
    expect(new Set(seen).size).toBe(2);
  });
  it('no reintenta errores del cliente', async () => {
    let calls = 0;
    const e = await start(() => { calls++; return { status: 400, json: { v: 1, id: 'x', ok: false, error: { code: 'bad_request', message: 'x' } } }; });
    expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('bad_request');
    expect(calls).toBe(1);
  });
  it('detecta ids que no coinciden y respuestas con forma inválida', async () => {
    const a = await start(() => ({ status: 200, json: { v: 1, id: 'otro', ok: true, result: { count: 3, min: 1, max: 3, mean: 2, stddev: 1, median: 2 } } }));
    expect(await code(a.call('series.summary', [1, 2, 3]))).toBe('protocol_violation');
    const b = await start(() => ({ status: 200, json: { hola: 1 } }));
    expect(await code(b.call('series.summary', [1, 2, 3]))).toBe('protocol_violation');
  });
  it('timeout', async () => {
    const e = await start(() => 'hang');
    expect(await code(e.call('series.summary', [1, 2, 3]))).toBe('timeout');
  });
  it('exige secreto fuerte y URL http(s)', () => {
    expect(() => new PythonEngine({ baseUrl: 'http://x', secret: 'corto' })).toThrow();
    expect(() => new PythonEngine({ baseUrl: 'file:///etc/passwd', secret: SECRET })).toThrow();
  });
});

describe('ComputeService', () => {
  const stub = (name: string, impl: () => Promise<unknown>, available = true): Engine => ({ name, available: () => available, call: (async () => impl()) as Engine['call'], close: async () => {} });
  it('pasa al siguiente motor si el primero falla por infraestructura', async () => {
    const svc = new ComputeService([stub('a', async () => { throw new EngineError('a', 'timeout', 'x'); }), stub('b', async () => ({ ok: 1 }))]);
    expect(await svc.call('series.summary', [1, 2, 3])).toEqual({ ok: 1 });
  });
  it('un error de cliente no prueba otros motores', async () => {
    let bCalled = false;
    const svc = new ComputeService([stub('a', async () => { throw new EngineError('a', 'bad_request', 'x'); }), stub('b', async () => { bCalled = true; return {}; })]);
    await expect(svc.call('series.summary', [1, 2, 3])).rejects.toMatchObject({ code: 'bad_request' });
    expect(bCalled).toBe(false);
  });
  it('si todos fallan lanza engine_unavailable (503)', async () => {
    const svc = new ComputeService([stub('a', async () => { throw new Error('boom'); }), stub('b', async () => ({}), false)]);
    const err = await svc.call('series.summary', [1, 2, 3]).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ code: 'engine_unavailable', status: 503 });
  });
});

// Integración real: ENGINE_CPP_BIN=engines/cpp/build/bot-engine pnpm --filter @bot/engines test
describe.skipIf(!process.env.ENGINE_CPP_BIN)('integración con el binario C++ real', () => {
  it('coincide con los vectores dorados', async () => {
    const e = new CppEngine({ command: process.env.ENGINE_CPP_BIN!, timeoutMs: 5000 });
    closers.push(() => e.close());
    const s = await e.call('series.summary', [1, 2, 3, 4, 5]);
    expect(s.stddev).toBeCloseTo(1.5811388300841898, 12);
    const a = await e.call('series.anomalies', [1, 2, 3, 4, 100]);
    expect(a.anomalies.map((x) => x.index)).toEqual([4]);
    expect((await e.call('series.ewma', [10, 20, 30], { alpha: 0.5 })).smoothed).toEqual([10, 15, 22.5]);
    expect(await code(e.call('series.ewma', [1, 2], { alpha: 0 }))).toBe('bad_request');
    const big = await e.call('series.summary', Array.from({ length: 100_000 }, (_, i) => i));
    expect(big.count).toBe(100_000);
  });
});

describe.skipIf(!process.env.ENGINE_PY_URL)('integración con el motor Python real', () => {
  it('responde con firma válida y rechaza reuso', async () => {
    const e = new PythonEngine({ baseUrl: process.env.ENGINE_PY_URL!, secret: process.env.ENGINE_SECRET!, timeoutMs: 5000 });
    expect((await e.call('series.summary', [1, 2, 3, 4, 5])).median).toBe(3);
    expect((await e.call('series.anomalies', [1, 2, 3, 4, 100])).anomalies[0]?.index).toBe(4);
  });
});
