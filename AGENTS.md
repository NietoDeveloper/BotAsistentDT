# AGENTS.md — guía para agentes de IA y contribuyentes

Contexto: monorepo de **María Saenz**, bot asistente de Software DT. Lee primero `README.md`. Idioma de producto y comentarios: **español (es-CO)**; identificadores en inglés.

## Comandos
```bash
pnpm install · pnpm dev · pnpm typecheck · pnpm test · pnpm build
pnpm --filter @maria/api hash-password "clave larga"
```
Antes de dar algo por terminado: `pnpm typecheck && pnpm test && pnpm build` en verde.

## Invariantes (no romper)
1. **Todo turno pasa por `Orchestrator.handle()`**. No llames a modelos ni a skills desde rutas, adapters o skills.
2. **Guardrails siempre envuelven** entrada y salida. No agregues caminos que devuelvan texto sin `sanitizeOutput`.
3. **Todo dato externo se valida con Zod** (`packages/shared`). Los contratos se cambian primero ahí.
4. **`packages/core` no importa** Mongo, Redis, Fastify ni Next. Usa puertos (`ShortTermPort`, `LongTermPort`, `ConfigRepository`, `KeyValueStore`) e impleméntalos en `packages/database`.
5. **La configuración activa es inmutable**: cambios vía `ConfigService` (`saveDraft → activate`). Nunca escribas config directo en la base.
6. **Skills con mínimo privilegio**: declara solo los permisos que usas. No pases clientes de DB a una skill.
7. **Nada de secretos en código, logs ni respuestas.** Variables de entorno validadas en `packages/config`.
8. Sin dependencias nuevas sin motivo; TypeScript estricto, sin `any` salvo en parseo de respuestas de proveedores.

## Dónde está cada cosa
| Necesito… | Archivo |
|---|---|
| Contratos de API y config | `packages/shared/src/schemas.ts` |
| Config por defecto (semilla) | `packages/shared/src/default-config.ts` |
| Flujo de un turno | `packages/core/src/orchestrator/index.ts` |
| Reglas anti prompt-injection / redacción | `packages/core/src/guardrails/index.ts` |
| Elegir modelo | `packages/core/src/router/index.ts` |
| Contrato y runner de skills | `packages/core/src/skills-engine/index.ts` |
| Proveedores de IA | `packages/ai/src/providers.ts` |
| Rutas HTTP | `apps/api/src/routes/*.ts` |
| Cableado de dependencias | `apps/api/src/container.ts` |
| Widget | `apps/web/components/MariaWidget.tsx` |

## Recetas

**Agregar una skill**
1. Crea `packages/skills/src/<id>.ts` exportando un `Skill` (`id`, `permissions`, `match()` 0‑1, `run()`).
2. Devuelve `reply` (determinista) o `modelContext` (datos verificados para el modelo).
3. Regístrala en `packages/skills/src/index.ts` (`defaultSkills`).
4. Añade `skills.<id> = { enabled, params }` a `DEFAULT_BOT_CONFIG` (y/o crea un borrador desde admin).
5. Agrega pruebas en `packages/core/test` o `apps/api/test`.

**Agregar un proveedor de IA**: implementa `ModelProvider` en `packages/ai/src/providers.ts` (`supports(model)` por prefijo + `generate()`), regístralo en `createModelRegistry`, añade su clave en `packages/config` y `.env.example`. Úsalo en `models.routingRules`.

**Agregar un canal**: implementa `ChannelAdapter` en `packages/adapters`; monta su webhook en `apps/api/src/routes` (verifica firma), normaliza a `InboundMessage` y llama al orquestador.

**Agregar un campo a la configuración**: `BotConfigSchema` → `DEFAULT_BOT_CONFIG` → consumo en `core` → pruebas. Si el cambio no es compatible con versiones archivadas, sube `schemaVersion` y escribe migración.

**Agregar un job al worker**: función en `handlers` de `apps/worker/src/worker.ts`; encólalo desde la API con BullMQ (`maria-jobs`).

## Estilo
Funciones pequeñas, errores de dominio con `AppError`, logs con objeto + mensaje corto, comentarios que explican el *porqué*. Respuestas de María: concretas, sin relleno.
