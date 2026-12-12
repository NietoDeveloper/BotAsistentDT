# Arquitectura — Bot Asistente v1

## Capas

```
Adapters (web/widget/api · WhatsApp, Telegram = v1.1)
        │  InboundMessage normalizado
        ▼
apps/api  (Fastify: seguridad perimetral, auth, validación)
        ▼
packages/core
  Orchestrator ─┬─ Guardrails (entradlimial 0.6
  run(ctx): Promise<{ reply?: string; mod

## Límites conocidos de la v1
- El "sandbox" de skills es conceptual (mismo proceso). Skills 