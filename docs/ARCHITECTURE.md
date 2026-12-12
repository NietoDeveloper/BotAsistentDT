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
  run(ctx): Promise<{ reply?: string; modelConte
| Clickjacking del admin / uso indebido del widget | `X-Frame-Options: DENY` en admin; `frame-ancestors` configurable en `/embed` |

## Motores de cómputo
`engines/spec` es la fuente de verdad (protocolo + vectores dorados). Los dos motores se mantienen en paridad con `vectors.json` y una prueba diferencial aleatoria. `-ffp-contract=off` en C++ evita FMA implícito para que los resultados no dependan de la plataforma.

## Límites conocidos de la v1
- El "sandbox" de skills es conceptual (mismo proceso). Skills de terceros no confiables requieren aislamiento (worker/contenedor).
- Detección de inyección por patrones: es una primera barrera, no una garantía.
- El motor C++ no usa seccomp; el aislamiento adicional (contenedor/seccomp) es responsabilidad del despliegue.
- Un único usuario admin definido por entorno; roles `editor`/`viewer` existen en RBAC pero aún no hay gestión de usuarios.
- Caché de configuración de 5 s por instancia (consistencia eventual entre réplicas).
