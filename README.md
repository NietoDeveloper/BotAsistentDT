<div align="center">

# 🤖 Bot Asistente

**Asistente conversacional de código abierto: personalidad configurable, skills con permisos, multi-modelo y motores de cálculo en C++ y Python.**

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![C++20](https://img.shields.io/badge/C%2B%2B-20-00599C?logo=cplusplus&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

</div>

> **English TL;DR** — A modular, security-first AI assistant monorepo (pnpm + Turborepo). Fastify API, Next.js widget and admin panel, a deterministic orchestrator with a mandatory guardrails pipeline, permissioned skills, multi-model routing with fallback (Gemini / Grok / Claude / local mock), versioned config (`draft → active → archived`, rollback), and two hardened compute engines — **C++20** (stdio, ASan/UBSan-clean, fuzzed) and **Python** (HMAC-signed HTTP, `mypy --strict`, property-tested) — verified against shared golden vectors and a differential test. Runs fully offline with no API keys. Documentation below is in Spanish; code identifiers are in English.

---

## ¿Qué es?

Un sistema de razonamiento conversacional pensado para crecer sin reescribir el núcleo:

- 🧠 **Orquestador determinista**: un único camino para cada turno; los *guardrails* siempre envuelven entrada y salida.
- 🎭 **Personalidad configurable** (identidad, estilo, límites, modos) y **versionada** con rollback.
- 🧩 **Skills** como plugins con **permisos mínimos** y timeout duro.
- 🔀 **Multi-modelo** con reglas de enrutamiento y fallback automático (Gemini, Grok, Claude o `mock-bot` local).
- 💾 **Memoria**: sesión en Redis y hechos persistentes en MongoDB (o en memoria si no los configuras).
- ⚙️ **Motores C++ y Python** para cómputo pesado, aislados detrás de un contrato (`compute.v1`) y probados de forma cruzada.
- 💬 **Widget web** de un renglón (se incrusta con una línea de HTML) y **panel admin** seguro.

## Estado de la v1

| Incluido y probado | Fuera de la v1 (ideas para contribuir) |
|---|---|
| API Fastify, auth JWT + refresh rotado, RBAC | Streaming SSE |
| Orquestador + Guardrails + router multi-modelo | Adapters WhatsApp / Telegram (el contrato ya existe) |
| Memoria Redis + MongoDB, config versionada | Resumen automático de memoria (worker) |
| Widget (`/embed.js`) y panel admin | Editor visual de configuración (hoy JSON validado) |
| Motores C++ y Python + cliente con circuit breaker | Más operaciones de cómputo (ver `engines/spec`) |
| Docker, compose, CI (Node, C++, Python, diferencial, CodeQL) | Gestión de usuarios admin / multi-organización |

## Arranque rápido

```bash
corepack enable                 # activa pnpm (versión fijada en package.json)
pnpm install
cp .env.example .env            # opcional: sin claves usa el modelo mock y memoria en proceso
pnpm dev                        # api :4000 · web :3000 · admin :3001
```

- Widget de demostración: <http://localhost:3000> · Panel admin: <http://localhost:3001> (`ADMIN_EMAIL` / `ADMIN_PASSWORD` de tu `.env`; solo en desarrollo)
- Respuestas reales de un modelo: define `GEMINI_API_KEY`.
- Stack completo con Mongo, Redis y motor Python: define `ENGINE_SECRET` (≥ 32 caracteres) y ejecuta `docker compose up --build`.

### Activar los motores de cálculo (opcional)

```bash
# C++ (requiere cmake ≥ 3.25 y g++/clang++ con C++20; descarga nlohmann/json con hash fijado)
cmake -S engines/cpp -B engines/cpp/build && cmake --build engines/cpp/build -j
echo "ENGINE_CPP_BIN=$PWD/engines/cpp/build/bot-engine" >> .env

# Python (≥ 3.11)
pip install -e engines/python
ENGINE_SECRET=<32+ caracteres> python -m botengine        # escucha en 127.0.0.1:8100
# en .env: ENGINE_PYTHON_URL=http://127.0.0.1:8100  y el mismo ENGINE_SECRET
```

Pruébalo escribiéndole al bot: **`analiza 10 12 11 13 95 12`** → resumen estadístico + valores atípicos.

## Mapa del repositorio

```
bot-asistente/
├── apps/
│   ├── api/        Fastify: rutas, auth, seguridad, cableado (container.ts)
│   ├── web/        Next.js 15 · widget (AssistantWidget) · /embed · public/embed.js
│   ├── admin/      Next.js 15 · panel + BFF con cookies httpOnly
│   └── worker/     BullMQ · ESQUELETO (solo system.ping)
├── packages/
│   ├── shared/     Esquemas Zod, tipos, errores, config por defecto  ← contratos
│   ├── config/     Variables de entorno validadas
│   ├── ai/         Proveedores de modelos (Gemini, xAI/Grok, Anthropic, Mock)
│   ├── core/       guardrails · personality · memory · router · skills-engine · config · orchestrator
│   ├── skills/     memory, clock, knowledge, analytics
│   ├── engines/    Clientes TS de los motores (C++ stdio, Python HTTP) + circuit breaker + failover
│   ├── adapters/   Contrato de canales + adapter web
│   └── database/   Implementaciones MongoDB y Redis de los puertos de core
├── engines/
│   ├── spec/       PROTOCOL.md · vectors.json · signing-vector.json   ← fuente de verdad
│   ├── cpp/        Motor C++20 (CMake, tests, sanitizers)
│   ├── python/     Motor Python (Starlette, mypy strict, pytest + hypothesis)
│   └── tests/      Prueba diferencial C++ ↔ Python
├── docker/  docs/  .github/  AGENTS.md  llms.txt  docker-compose.yml  turbo.json
```

Dependencias: `shared ← ai, config ← core ← skills, engines, adapters, database ← apps`. **`core` no conoce Mongo, Redis, Fastify ni los motores**: define puertos que otros paquetes implementan.

## Un turno de conversación

```
Cliente → POST /v1/chat → rate limit · helmet · CORS · Zod · requestId/traceId
  Orchestrator.handle()            ← único camino; nadie se salta los guardrails
   1. Config activa (versionada)
   2. Guardrails de ENTRADA (normaliza, limita, detecta prompt-injection) → si bloquea: sin modelo ni memoria
   3. Skill determinista (match ≥ 0.6) con permisos + timeout
        ├─ `reply`        → respuesta final, sin modelo
        └─ `modelContext` → datos verificados para que el modelo redacte
   4. Memoria: historial corto + hechos del usuario
   5. Personalidad → prompt de sistema determinista
   6. Router: forzado › regla (skill/complejidad/canal) › preferido › default › fallback
   7. Modelo (timeout por candidato; si falla, el siguiente)
   8. Guardrails de SALIDA (redacta claves/tokens, bloquea fuga del prompt)
   9. Persistir → log estructurado → respuesta
```

## Motores de cálculo C++ y Python

Las skills pueden delegar cálculo pesado (`ctx.compute.call(op, values, params)`, permiso `engine:compute`). Ambos motores implementan **el mismo contrato** [`engines/spec/PROTOCOL.md`](./engines/spec/PROTOCOL.md): `series.summary`, `series.anomalies` (z‑score modificado por MAD) y `series.ewma`.

| | C++20 (`engines/cpp`) | Python (`engines/python`) |
|---|---|---|
| Transporte | stdio, JSON‑lines (sin red) | HTTP `POST /v1/compute` |
| Autenticación | proceso hijo del API | HMAC‑SHA256 + marca de tiempo (±30 s) + anti‑replay acotado |
| Validación | parser estricto: campos desconocidos, tipos, rangos, `NaN/Inf`, profundidad ≤ 8 | idéntica (espejo del C++) |
| Límites | línea ≤ 4 MiB con resincronización, ≤ 100 000 valores | cuerpo ≤ 4 MiB (también en streaming), concurrencia acotada → `503 busy`, timeout → `504` |
| Endurecimiento | `-Wall -Wextra -Wconversion … -Werror`, `-fstack-protector-strong`, FORTIFY, PIE + RELRO, sin core dumps, `NO_NEW_PRIVS`, tope de memoria 1 GiB | usuario sin privilegios, sin `/docs`, `mypy --strict`, `ruff` (incl. reglas de seguridad) |
| Garantías | `handle_line` es `noexcept`, nunca devuelve JSON inválido; resultados siempre finitos | `handle()` nunca lanza; mismas respuestas de error |
| Pruebas | vectores dorados · límites y entrada hostil · **40 000 líneas mutadas + 5 000 de bytes aleatorios** · propiedades numéricas · **AddressSanitizer + UBSan** | vectores dorados · **Hypothesis** (propiedades y JSON arbitrario) · firma/replay · límites HTTP · timeout/busy |

El cliente TypeScript (`packages/engines`) trata las respuestas como **no confiables**: las valida con Zod, aplica timeout por solicitud (si el C++ se cuelga, **se mata y reinicia**), acota la salida, limita solicitudes en vuelo, reintenta solo errores transitorios con firma nueva, abre un *circuit breaker* ante fallos repetidos y hace *failover* entre motores (`ENGINE_ORDER`).

**Paridad verificada**: los dos motores pasan los mismos 29 vectores y una **prueba diferencial** con 3 000 solicitudes aleatorias (`engines/tests/differential.py`) debe dar 0 diferencias. Si añades una operación: spec → C++ → Python → vectores → cliente TS (ver [`AGENTS.md`](./AGENTS.md)).

## API

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/v1/chat` | — (30/min/IP) | `{message, sessionId?, channel?, mode?, locale?}` → `{reply, sessionId, requestId, meta}` |
| GET | `/v1/public/persona` | — | Nombre, saludo, placeholder y avatar del widget |
| GET | `/health` · `/ready` | — | Liveness · estado de Mongo/Redis |
| POST | `/v1/auth/login` · `/refresh` · `/logout` | — | Access 15 min + refresh de un solo uso |
| GET | `/v1/admin/config/active` · `/versions` · `/skills` | admin/editor/viewer | Lectura |
| POST | `/v1/admin/config/draft` | admin/editor | Guarda borrador (Zod + reglas semánticas) |
| POST | `/v1/admin/config/activate` · `/rollback` | admin | Activa / vuelve a la versión anterior |

Errores: `{ error: { code, message, requestId } }`. Contratos en [`packages/shared/src/schemas.ts`](./packages/shared/src/schemas.ts).

## Variables de entorno

Validadas con Zod al arrancar; en producción faltar `JWT_SECRET` o `ADMIN_PASSWORD_HASH` **impide el arranque**. Lista completa en [`.env.example`](./.env.example).

| Variable | Obligatoria | Notas |
|---|---|---|
| `MONGODB_URI`, `REDIS_URL` | prod | Sin ellas: memoria en proceso (se pierde al reiniciar) |
| `JWT_SECRET` | prod | ≥ 32 caracteres |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | prod | `pnpm --filter @bot/api hash-password "clave larga"` |
| `ADMIN_PASSWORD` | solo dev | Ignorada en producción |
| `GEMINI_API_KEY`, `XAI_API_KEY`, `ANTHROPIC_API_KEY` | no | Cada clave registra su proveedor |
| `ENGINE_CPP_BIN` | no | Ruta al binario C++ |
| `ENGINE_PYTHON_URL`, `ENGINE_SECRET` | no | URL **interna** y secreto HMAC (≥ 32); el secreto es obligatorio si hay URL |
| `ENGINE_ORDER` | no | Orden y failover (`cpp,python`) |
| `CORS_ORIGINS`, `FRAME_ANCESTORS` | no | Orígenes del API y dominios que pueden incrustar el widget |

## Widget web

Un renglón + avatar en formato pasaporte (7:9). Incrusta en cualquier sitio:

```html
<script src="https://TU-WEB/embed.js" defer></script>
```

Cambia nombre, saludo y avatar desde el panel (`personality.identity.name`, `ui.greeting`, `ui.avatarUrl`). El avatar por defecto es `apps/web/public/avatar.svg`: reemplázalo por tu imagen.

## Seguridad

Zod en todos los bordes · JWT corto + refresh de un solo uso · RBAC · scrypt · comparación en tiempo constante · admin con cookies **httpOnly + SameSite=Strict**, BFF con lista de rutas y header anti‑CSRF · rate limit por ruta · helmet + CORS por lista · body ≤ 32 KB · guardrails de entrada/salida · skills con permisos mínimos · logs con `redact` · 5xx sin detalles internos · motores con firma HMAC, límites y validación estricta. Modelo de amenazas en [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md). Reporte de vulnerabilidades: [`SECURITY.md`](./SECURITY.md).

## Observabilidad

Pino JSON. Cada turno emite `msg:"turn"` con `requestId`, `traceId`, `skillId`, `modelUsed`, `latencyMs`, `tokens`, `guardrail`, `configVersion`, `channel`. Cambios de admin y logins llevan `audit:true`. El motor Python registra eventos JSON **sin** los valores numéricos de la solicitud.

## Pruebas

```bash
pnpm typecheck && pnpm test && pnpm build      # TypeScript: core 15 · api 9 · engines 21
make -C engines all                            # C++ (Release + ASan/UBSan), Python, diferencial
# Integración de clientes TS contra motores reales:
ENGINE_CPP_BIN=$PWD/engines/cpp/build/bot-engine ENGINE_PY_URL=http://127.0.0.1:8100 ENGINE_SECRET=... \
  pnpm --filter @bot/engines --filter @bot/api test
```

CI (`.github/workflows`): Node (typecheck, tests, build, `pnpm audit`), C++ (Release + sanitizers), Python (3.11–3.13: ruff, mypy, pytest), diferencial, integración y CodeQL.

## Despliegue

- **API / worker**: `docker/Dockerfile.api` (incluye el binario C++). **Motor Python**: `docker/Dockerfile.engine-python` **sin puerto público**. **Web y admin**: `docker/Dockerfile.next` (`APP=web|admin`) o Vercel.
- Detrás de un proxy/WAF (p. ej. Cloudflare); la API activa `trustProxy` en producción.
- Los Dockerfiles y el compose están escritos con las mismas pautas que el resto del repo, pero revísalos en tu entorno antes de producción.

## Contribuir y licencia

Lee [`CONTRIBUTING.md`](./CONTRIBUTING.md) y [`AGENTS.md`](./AGENTS.md). Licencia [MIT](./LICENSE).
