import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  clean: true,
  sourcemap: true,
  // Los paquetes internos (TS fuente) se empaquetan; las dependencias externas quedan en node_modules.
  noExternal: [/^@maria\//],
  external: ['mongodb', 'ioredis', 'pino', 'fastify'],
});
