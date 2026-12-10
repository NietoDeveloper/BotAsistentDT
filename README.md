# María Saenz — Bot Asistente (v1)

> Producto de [softwaredt.com](https://www.softwaredt.com) · Monorepo TypeScript · Node 20+ · pnpm + Turborepo

María es un **sistema de razonamiento conversacional** (no un chatbot de plantillas): una personalidad configurable, skills expandibles, multi-modelo con fallback, memoria real y guardrails que envuelven todo el ciclo. La v1 entrega **un núcleo determinista estrecho con contratos estables**, para crecer durante años sin reescribir.

**¿Eres una persona técnica o un agente/bot?** Lee este README y luego [`AGENTS.md`](./AGENTS.md) (reglas, invariantes y recetas de extensión) y [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) (flujo, datos y amenazas). Índice máquina-legible: [`llms.txt`](./llms.txt).

---

## 1. Qué incluye la v1 (y qué no)

| Incluido y probado | Deliberadamente fuera (v1.1+) |
|---|---|
| API Fastify (`/v1/chat`, auth, admin, health) | Streaming SSE |
| Orquestador con pipeline único + Guardrails | Adapters WhatsApp / Telegram (el contrato ya existe) |
| Personalidad configurable (modos, estilo, límites) | Memoria de resumen automática (worker) |
| Skills Engine con permisos + timeout (3 skills de ejemplo) | Integraciones reales con APIs de Software DT / Digital Twin DT / Radar Drones DT |
| Router multi-modelo (reglas, forzado, fallback) · Gemini, Grok, Claude, Mock | Servicios Python / C++ detrás de colas |
| Memoria: corto plazo (Redis) + largo plazo (MongoDB) | Tests E2E con Playwright |
| Config versionada `draft → active → archived` + rollback | Editor visual de la configuración (hoy es JSON validado) |
| Widget web (foto tipo pasaporte + 1 renglón) + snippet `<script>` | Multi-organización con RBAC por tenant |
| Panel admin (login seguro, borradores, activar, rollback, skills) | |
| Docker, compose, CI, logs estructurados | |

Sin ninguna clave configurada **todo corre en local** con el modelo `mock-maria` y almacenamiento en memoria.

## 2. Arranque rápido

```bash
corepack enable                 # activa pnpm (versión fijada en package.json)
pnpm install
cp .env.example .env            # opcional: sin claves usa modelo mock y memoria en proceso
pnpm dev                        # api :4000 · web :3000 · admin :3001
```

- Widget de demostración: <http://localhost:3000>
- Panel admin: <http://localhost:3001> (usuario `ADMIN_EMAIL`, clave `ADMIN_PASSWORD` de tu `.env`)
- Salud de la API: <http://localhost:4000/health> · dependencias: `/ready`
- Respuestas reales: define `GEMINI_API_KEY` (modelo por defecto `gemini-2.0-flash`).

Stack completo con Mongo + Redis: `docker compose up --build`.

```bash
pnpm typecheck     # TypeScript estricto en todos los paquetes
pnpm test          # Vitest: núcleo (12) + API (9)
pnpm build         # compila api, worker, web y admin
```

## 3. Mapa del repositorio

```
bot-asistente/
├── apps/
│   ├── api/        Fastify: rutas, auth JWT, seguridad, cableado (container.ts)
│   ├── web/        Next.js 15 · widget (components/MariaWidget.tsx) · /embed · public/embed.js
│   ├── admin/      Next.js 15 · panel + BFF con cookies httpOnly
│   └── worker/     BullMQ · ESQUELETO (solo system.ping)
├── packages/
│   ├── shared/     Zod schemas + tipos + errores + DEFAULT_BOT_CONFIG  ← contratos
│   ├── config/     Carga/validación de variables de entorno
│   ├── ai/         Capa de abstracción de modelos (Gemini, xAI/Grok, Anthropic, Mock)
│   ├── core/       El cerebro: guardrails · personality · memory · router · skills-engine · config · orchestrator
│   ├── skills/     Skills (plugins): memory, clock, software-dt
│   ├── adapters/   Contrato de canales + adapter web
│   └── database/   Implementaciones MongoDB y Redis de los puertos de core
├── docker/         Dockerfile.api (api/worker) · Dockerfile.next (web/admin)
├── docs/           ARCHITECTURE.md
├── AGENTS.md  llms.txt  docker-compose.yml  turbo.json  .github/workflows/ci.yml
```

Regla de dependencias: `shared ← ai, config ← core ← skills, adapters, database ← apps`. **`core` no conoce Mongo, Redis ni Fastify**: solo define puertos (interfaces) que `database` implementa.

## 4. Cómo funciona un turno de conversación

```
Cliente (widget / API)
   │  POST /v1/chat {message, sessionId?}
   ▼
apps/api  ── rate limit · helmet · CORS · Zod · requestId/traceId
   ▼
Orchestrator.handle()   ← ÚNICO camino; nadie puede saltarse los guardrails
   1. Config activa (versionada)                   ConfigService
   2. Guardrails de ENTRADA: normaliza, limita, detecta prompt-injection
        └─ bloqueado → respuesta en personaje, sin modelo, sin escribir memoria
   3. Skill determinista (si encaja ≥ 0.6) con permisos + timeout
        ├─ devuelve `reply`        → respuesta final, SIN llamar al modelo
        └─ devuelve `modelContext` → datos verificados para que el modelo redacte
   4. Memoria: historial corto (Redis) + hechos del usuario (MongoDB)
   5. Personalidad → system prompt determinista
   6. Router: forzado › regla (skill/complejidad/canal) › preferido › default › fallback
   7. Modelo (cada candidato con timeout; si falla, el siguiente)
   8. Guardrails de SALIDA: redacta claves/tokens, bloquea fuga del prompt
   9. Persistir turno → log estructurado → respuesta
```

## 5. API pública

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/v1/chat` | — (30/min/IP) | `{message, sessionId?, channel?, mode?, locale?}` → `{reply, sessionId, requestId, meta}` |
| GET | `/v1/public/persona` | — | Nombre, saludo, placeholder y avatar para el widget |
| GET | `/health` · `/ready` | — | Liveness · estado de Mongo/Redis |
| POST | `/v1/auth/login` | — (5/min) | `{email, password}` → access (15 min) + refresh (7 d, rota en cada uso) |
| POST | `/v1/auth/refresh` · `/logout` | refresh token | Rotación de un solo uso |
| GET | `/v1/admin/config/active` · `/versions` · `/skills` | admin/editor/viewer | Lectura |
| POST | `/v1/admin/config/draft` | admin/editor | Guarda borrador (valida con Zod + reglas semánticas) |
| POST | `/v1/admin/config/activate` · `/rollback` | admin | Activa versión / vuelve a la anterior |

Todos los errores tienen forma `{ error: { code, message, requestId } }`. Los contratos exactos viven en [`packages/shared/src/schemas.ts`](./packages/shared/src/schemas.ts).

Ejemplo:

```bash
curl -X POST localhost:4000/v1/chat -H 'content-type: application/json' \
  -d '{"message":"¿Qué productos tiene Software DT?"}'
```

## 6. Variables de entorno

Validadas con Zod al arrancar ([`packages/config`](./packages/config/src/index.ts)); en producción faltar `JWT_SECRET` o `ADMIN_PASSWORD_HASH` **impide el arranque**.

| Variable | Obligatoria | Notas |
|---|---|---|
| `NODE_ENV`, `PORT`, `HOST`, `LOG_LEVEL` | no | `PORT=4000` |
| `CORS_ORIGINS` | no | Lista separada por comas (orígenes que pueden llamar a la API) |
| `MONGODB_URI`, `MONGODB_DB` | prod | Sin URI → memoria en proceso (se pierde al reiniciar) |
| `REDIS_URL` | prod | Sin URL → sesiones y rate limit en proceso |
| `JWT_SECRET` | prod | ≥ 32 caracteres. En dev se genera uno efímero |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | prod | Hash: `pnpm --filter @maria/api hash-password "clave larga"` |
| `ADMIN_PASSWORD` | solo dev | Ignorada en producción |
| `GEMINI_API_KEY`, `XAI_API_KEY`, `ANTHROPIC_API_KEY` | no | Cada clave registra su proveedor |
| `NEXT_PUBLIC_API_URL` (web) · `API_URL` (admin) | sí | URL de la API |
| `FRAME_ANCESTORS` (web) | no | Dominios que pueden incrustar `/embed` |

## 7. Personalidad, skills, modelos y memoria

**Configuración única y versionada** (`BotConfig`). Contiene personalidad, modelos/routing, skills (activa + parámetros), límites y textos de UI. Ciclo: `draft → active → archived`. Nunca se edita lo activo: se crea un borrador, se valida y se activa; `rollback` reactiva la última versión archivada. El orquestador lee la versión activa en cada turno (caché de 5 s).

**Personalidad** ([`packages/core/src/personality`](./packages/core/src/personality/index.ts)): identidad, estilo (formalidad/humor/directividad/calidez 0‑1), límites, modos (`cercana`, `profesional`, `tecnica`, `mentora`) y frases características. Se compila a un prompt de sistema determinista.

**Skills**: módulos independientes con contrato `Skill` (`id`, `permissions`, `match()`, `run()`). Reciben **solo** lo que su permiso permite (`memory:read`, `memory:write`, `dt:read`) y corren con timeout duro. Incluidas: `memory` ("recuerda que…", "qué recuerdas de mí", "olvida todo"), `clock`, `software-dt` (conocimiento configurable desde admin).

**Multi-modelo**: `forcedModel` › primera regla que coincida (`skill`, `complexity`, `channel`) › preferencia de la skill › `defaultModel` › `fallback`. Se filtran los modelos sin proveedor registrado. Si un modelo falla o expira, se prueba el siguiente.

**Memoria**: corto plazo (turnos de la sesión, Redis, TTL 24 h) y largo plazo (hechos por `orgId:userId`, MongoDB, etiquetados con `skillId`). Una sola fachada (`MemoryService`) y una sola clave lógica, para evitar contradicciones entre almacenes.

## 8. Widget web (versión para sitios)

Un renglón de entrada + foto de María en formato pasaporte (7:9). El historial se despliega hacia arriba solo cuando hay conversación.

- Componente React: `apps/web/components/MariaWidget.tsx` (Zustand, accesible, respeta `prefers-reduced-motion`).
- Incrustar en **cualquier** web:

```html
<script src="https://TU-WEB/embed.js" defer></script>
```

Inserta un `<iframe>` hacia `/embed` y lo redimensiona por `postMessage`. Los dominios permitidos se controlan con `FRAME_ANCESTORS` (CSP `frame-ancestors`). La foto vive en `apps/web/public/maria.png` y su URL se cambia desde el admin (`ui.avatarUrl`).

## 9. Seguridad (resumen)

Zod en todos los bordes · JWT corto + refresh de un solo uso (hash SHA‑256 en el almacén) · RBAC (`admin`/`editor`/`viewer`) · scrypt para claves · comparación en tiempo constante · admin con cookies **httpOnly + SameSite=Strict** y BFF que solo reenvía `/v1/admin/*` · header anti‑CSRF · rate limit por ruta (Redis en prod) · helmet + CORS por lista · límite de body 32 KB · guardrails de entrada/salida · skills con permisos mínimos · logs con `redact` de credenciales · errores 5xx sin detalles internos. Detalle y modelo de amenazas en [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

## 10. Observabilidad

Pino JSON. Cada turno emite `msg:"turn"` con: `requestId`, `traceId` (header `x-trace-id` o el `requestId`), `skillId`, `modelUsed`, `latencyMs`, `tokens {input,output}`, `guardrail`, `configVersion`, `channel`. Los cambios de admin y los logins emiten `audit:true`. Cada respuesta incluye `x-request-id`.

## 11. Despliegue

- **API / worker**: `docker/Dockerfile.api` → Railway o AWS (ECS/EC2). Necesitan `MONGODB_URI` (Atlas) y `REDIS_URL`.
- **Web y admin**: `docker/Dockerfile.next` (`APP=web|admin`) o Vercel (root `apps/web` / `apps/admin`).
- **Cloudflare** delante: WAF, rate limiting perimetral y caché de `/embed.js` y `/maria.png`. Con proxy activo, la API usa `trustProxy` en producción.
- Orden recomendado en producción: Atlas + Redis → API → web → admin → apuntar el snippet del widget.

## 12. Cómo se alinea con las observaciones del spec

| Observación | Decisión en v1 |
|---|---|
| Riesgo de sobreingeniería | Núcleo determinista estrecho; memoria en 2 almacenes (no 5); router por reglas; worker solo esqueleto |
| Guardrails desacoplados | `Orchestrator` es el único camino; entrada y salida envuelven todo el ciclo; los skills solo ven fachadas con permisos |
| Memoria sin duplicación | Una fachada, clave `orgId:userId(:skillId)`; Redis efímero, MongoDB persistente |
| Admin "100 %" con trampa | Todo validado con Zod + reglas semánticas, versionado `draft/active/archived`, rollback y auditoría |
| Ecosistema DT | Skills y adapters son los puntos de integración; `software-dt` ya consume parámetros editables. Siguiente paso: contratos HTTP firmados |
| Puente a Python/C++ | Se expondrán como servicios o jobs del `worker` detrás de colas, nunca en el hilo de Fastify |
| Docker / edge | Dockerfiles, compose y guía Cloudflare incluidos |
| Observabilidad desde el día 1 | Ver sección 10 |

## 13. Ruta sugerida hacia el MVP

1. Conectar `GEMINI_API_KEY` y ajustar personalidad desde el admin.
2. Skills de dominio con datos reales (contratos HTTP firmados hacia Software DT / Digital Twin DT).
3. Streaming SSE + adapters WhatsApp/Telegram.
4. Worker: resumen de memoria y jobs hacia servicios Python/C++ (visión, radar).
5. E2E con Playwright, métricas de costo por modelo, editor visual de configuración.

---
Licencia: propietaria · © Software DT
