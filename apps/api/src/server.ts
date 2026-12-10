import { pino } from 'pino';
import { loadEnv } from '@maria/config';
import { buildApp } from './app';
import { buildDeps } from './container';

const env = loadEnv();
const log = pino({
  level: env.LOG_LEVEL,
  base: { service: 'maria-api' },
  redact: { paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.refreshToken', '*.accessToken'], censor: '[redacted]' },
});

const { deps, close } = await buildDeps(env, log);
const app = await buildApp(deps, log);

const shutdown = async (signal: string) => {
  log.info({ signal }, 'apagando');
  await app.close();
  await close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ host: env.HOST, port: env.PORT });
