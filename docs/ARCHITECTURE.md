# Arquitectura — María Saenz v1

## Capas

```
Adapters (web/widget/api · WhatsApp, Telegram = v1.1)
        │  InboundMessage normalizado
        ▼
apps/api  (Fastify: seguridad perimetral, auth, validación)
        ▼
packages/core
  Orchestrator ─┬─ Guardrails (entrada/salida)
                ├─ Skills Engine ── packages/skills
                ├─ Memory (puertos) ── packages/database (Redis + MongoDB)
                ├─ Personality
                ├─ Router ── packages/ai (Gemini · Grok · Claude · Mock)
                └─ ConfigService (draft/active/archived)
```

El código manda: el modelo solo razona y redacta. Decisiones deterministas (qué skill, qué modelo, qué permisos, qué se bloquea) las toma código.

## Datos

| Almacén | Clave / colección | Contenido |
|---|---|---|
| Redis | `maria:st:{org}:{user}:{session}` | Turnos recientes (lista, TTL 24 h) |
| Redis | `maria:kv:rt:{sha256}` | Refresh tokens (7 d, un solo uso) |
| Redis | `maria:rl:*` | Contadores de rate limit |
| MongoDB | `config_versions` | `{version, status, config, note, createdBy, createdAt, activatedAt}` (índice único por `version`) |
| MongoDB | `facts` | `{id, orgId, userId, skillId, text, createdAt}` |

Sin `REDIS_URL`/`MONGODB_URI` se usan implementaciones en memoria con la misma interfaz.

## Contrato de skill

```ts
interface Skill {
  id; name; description; version;
  permissions: ('memory:read' | 'memory:write' | 'dt:read')[];
  preferredModel?: string;
  match(input): number;                 // 0..1, umbral 0.6
  run(ctx): Promise<{ reply?: string; modelContext?: string }>;
}
```
`ctx.memory` solo expone lo permitido; `ctx.signal` se aborta por timeout (`limits.skillTimeoutMs`).

## Amenazas y mitigaciones

| Amenaza | Mitigación |
|---|---|
| Prompt injection / extracción del prompt | Patrones de bloqueo en entrada, aviso al modelo si hay sospecha, marcador secreto de prompt detectado en salida |
| Fuga de secretos en respuestas | Redacción de claves, JWT y URIs de Mongo en `sanitizeOutput` |
| Skill que se sale de su rol | Fachada de memoria por permisos, timeout, sin acceso a DB |
| Robo de tokens de admin | Cookies httpOnly + SameSite Strict, JWT de 15 min, refresh rotado, BFF con allowlist de rutas |
| CSRF en admin | SameSite Strict + header `x-requested-with` obligatorio en métodos que mutan |
| Fuerza bruta | 5 logins/min/IP, scrypt, comparación en tiempo constante (también con correo inexistente) |
| Abuso del chat | 30 req/min/IP (Redis en prod), body ≤ 32 KB, entrada ≤ 4000 caracteres |
| Configuración rota desde el admin | Zod + validación semántica, borrador antes de activar, rollback |
| Clickjacking del admin / uso indebido del widget | `X-Frame-Options: DENY` en admin; `frame-ancestors` configurable en `/embed` |

## Límites conocidos de la v1
- El "sandbox" de skills es conceptual (mismo proceso). Skills de terceros no confiables requieren aislamiento (worker/contenedor).
- Detección de inyección por patrones: es una primera barrera, no una garantía.
- Un único usuario admin definido por entorno; roles `editor`/`viewer` existen en RBAC pero aún no hay gestión de usuarios.
- Caché de configuración de 5 s por instancia (consistencia eventual entre réplicas).
