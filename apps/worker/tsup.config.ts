import { defineConfig } from 'tsup';
export default defineConfig({ entry: ['src/worker.ts'], format: ['esm'], target: 'node20', platform: 'node', clean: true, noExternal: [/^@maria\//], external: ['bullmq', 'ioredis', 'pino'] });
