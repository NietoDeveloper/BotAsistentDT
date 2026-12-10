import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { loadEnv } from '@maria/config';
import { buildDeps } from '../src/container';
import { buildApp } from '../src/app';

const env = loadEnv({ NODE_ENV: 'test', ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'clave-de-prueba-123', JWT_SECRET: 'x'.repeat(40) });
const quiet = { info() {}, warn() {}, error() {}, debug() {}, trace() {}, fatal() {}, child() { return quiet; }, level: 'silent' } as any;

let app: Awaited<ReturnType<typeof buildApp>>;
let close: () => Promise<void>;
beforeAll(async () => {
  const built = await buildDeps(env, quiet);
  close = built.close;
  app = await buildApp(built.deps, quiet);
  await app.ready();
});
afterAll(async () => { await app.close(); await close(); });

const login = async () => {
  const r = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'admin@test.com', password: 'clave-de-prueba-123' } });
  return r.json() as { accessToken: string; refreshToken: string };
};

describe('API', () => {
  it('GET /health', async () => {
    const r = await app.inject({ url: '/health' });
    expect(r.statusCode).toBe(200);
    expect(r.headers['x-request-id']).toBeTruthy();
  });

  it('POST /v1/chat responde y crea sesión', async () => {
    const r = await app.inject({ method: 'POST', url: '/v1/chat', payload: { message: 'Hola María' } });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.reply).toBeTruthy();
    expect(b.sessionId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(b.meta.configVersion).toBe(1);
  });

  it('valida el body con Zod', async () => {
    const r = await app.inject({ method: 'POST', url: '/v1/chat', payload: { message: '' } });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe('bad_request');
  });

  it('skill de dominio: Software DT', async () => {
    const r = await app.inject({ method: 'POST', url: '/v1/chat', payload: { message: '¿Qué es Digital Twin DT?' } });
    expect(r.json().meta.skillId).toBe('software-dt');
  });

  it('persona pública', async () => {
    const r = await app.inject({ url: '/v1/public/persona' });
    expect(r.json().name).toBe('María Saenz');
  });

  it('admin exige JWT', async () => {
    expect((await app.inject({ url: '/v1/admin/config/active' })).statusCode).toBe(401);
  });

  it('login incorrecto → 401', async () => {
    const r = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'admin@test.com', password: 'mala' } });
    expect(r.statusCode).toBe(401);
  });

  it('flujo admin: draft → activate → rollback', async () => {
    const { accessToken } = await login();
    const h = { authorization: `Bearer ${accessToken}` };
    const active = (await app.inject({ url: '/v1/admin/config/active', headers: h })).json();
    const cfg = structuredClone(active.config);
    cfg.ui.greeting = 'Hola desde v2';
    const d = await app.inject({ method: 'POST', url: '/v1/admin/config/draft', headers: h, payload: { config: cfg, note: 'test' } });
    expect(d.statusCode).toBe(200);
    const bad = await app.inject({ method: 'POST', url: '/v1/admin/config/draft', headers: h, payload: { config: { nope: true } } });
    expect(bad.statusCode).toBe(422);
    await app.inject({ method: 'POST', url: '/v1/admin/config/activate', headers: h, payload: { version: d.json().version } });
    const persona = await app.inject({ url: '/v1/public/persona' });
    expect(persona.json().greeting).toBe('Hola desde v2');
    const rb = await app.inject({ method: 'POST', url: '/v1/admin/config/rollback', headers: h });
    expect(rb.json().version).toBe(active.version);
  });

  it('refresh token rota y no se puede reusar', async () => {
    const { refreshToken } = await login();
    const a = await app.inject({ method: 'POST', url: '/v1/auth/refresh', payload: { refreshToken } });
    expect(a.statusCode).toBe(200);
    const b = await app.inject({ method: 'POST', url: '/v1/auth/refresh', payload: { refreshToken } });
    expect(b.statusCode).toBe(401);
  });
});
