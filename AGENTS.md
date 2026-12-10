# AGENTS.md — guía para agentes de IA y contribuyentes

Monorepo de **Bot Asistente** (asistente conversacional de código abierto). Lee primero `README.md`. Idioma de producto y comentarios: español; identificadores en inglés.

## Comandos
```bash
pnpm install · pnpm dev · pnpm typecheck · pnpm test · pnpm build
make -C engines all            # C++ (Release + ASan/UBSan) + Python + diferencial
pnpm --filter @bot/api hash-password "clave larga"
```
Antes de dar algo por terminado: `pnpm typecheck && pnpm test && pnpm build` y, si tocaste `engines/` o `packages/engines`, `make -C engines all`.

## Invariantes (no romper)
1. **Todo turno pasa por `Orchestrator.handle()`**. No llames a modelos, skills ni motores desde rutas o adapters.
2. **Guardrails siempre envuelven** entrada y salida. Ningún camino devuelve texto sin `sanitizeOutput`.
3. **Todo dato externo se valida con Zod** (`packages/shared`). Los contratos se cambian primero ahí.
4. **`packages/core` no importa** Mongo, Redis, Fastify, Next ni los motores. Usa puertos (`ShortTermPort`, `LongTermPort`, `ConfigRepository`, `KeyValueStore`, `ComputePort`) e impleméntalos fuera.
5. **La configuración activa es inmutable**: cambios vía `ConfigService` (`saveDraft → activate`).
6. **Skills con mínimo privilegio**: declara solo los permisos que usas (`memory:read|write`, `data:read`, `engine:compute`).
7. **Nada de secretos, datos personales ni marcas propietarias** en código, logs, tests o respuestas.
8. **Los motores son un contrato, no una implementación**: `engines/spec/` es la fuente de verdad. C++ y Python deben dar los mismos resultados (vectores + diferencial en 0 diferencias).
9. **Las respuestas de un motor no son de confianza**: siempre se validan con Zod en `packages/engines` antes de llegar a una skill.
10. **C++**: sin warnings (`-Werror`), sin `new/delete` manuales, nada de excepciones que crucen `handle_line` (es `noexcept`), sin recursión sobre entrada externa. **Python**: `mypy --strict` y `ruff` limpios, `handle()` nunca lanza.

## Dónde está cada cosa
| Necesito… | Archivo |
|---|---|
| Contratos de API y config | `packages/shared/src/schemas.ts` |
| Config por defecto | `packages/shared/src/default-config.ts` |
| Flujo de un turno | `packages/core/src/orchestrator/index.ts` |
| Guardrails | `packages/core/src/guardrails/index.ts` |
| Router de modelos | `packages/core/src/router/index.ts` |
| Contrato de skills y permisos | `packages/core/src/skills-engine/index.ts` |
| Proveedores de IA | `packages/ai/src/providers.ts` |
| Clientes de motores (timeout, breaker, validación) | `packages/engines/src/` |
| Protocolo de motores | `engines/spec/PROTOCOL.md`, `vectors.json` |
| Motor C++ | `engines/cpp/src/protocol.cpp`, `ops.cpp`, `main.cpp` |
| Motor Python | `engines/python/src/botengine/` |
| Rutas HTTP | `apps/api/src/routes/*.ts` |
| Cableado | `apps/api/src/container.ts` |
| Widget | `apps/web/components/AssistantWidget.tsx` |

## Recetas

**Agregar una skill**: `packages/skills/src/<id>.ts` (`Skill`: `id`, `permissions`, `match()` 0‑1, `run()`), regístrala en `packages/skills/src/index.ts`, añade `skills.<id>` a `DEFAULT_BOT_CONFIG` y pruebas. Devuelve `reply` (determinista) o `modelContext` (datos verificados para el modelo).

**Agregar una operación a los motores** (en este orden):
1. `engines/spec/PROTOCOL.md` + casos en `vectors.json` (incluye errores).
2. C++: `ops.hpp/.cpp` y `execute()` en `protocol.cpp`.
3. Python: `ops.py` y `_execute()` en `protocol.py` (mismo orden de operaciones en coma flotante).
4. `packages/core/src/compute.ts` (tipos) y `packages/engines/src/protocol.ts` (`ResultSchemas`).
5. Amplía `engines/tests/differential.py`. Verifica: `make -C engines all`.

**Agregar un proveedor de IA**: implementa `ModelProvider` en `packages/ai/src/providers.ts`, regístralo en `createModelRegistry`, añade su clave en `packages/config` y `.env.example`.

**Agregar un canal**: `ChannelAdapter` en `packages/adapters` + webhook firmado en `apps/api/src/routes`; normaliza a `InboundMessage` y llama al orquestador.

**Agregar un campo a la configuración**: `BotConfigSchema` → `DEFAULT_BOT_CONFIG` → consumo en `core` → pruebas. Si rompe versiones archivadas, sube `schemaVersion` y migra.

## Estilo
Funciones pequeñas, errores de dominio con `AppError`, logs con objeto + mensaje corto, comentarios que expliquen el *porqué*. Respuestas del bot: concretas, sin relleno.
