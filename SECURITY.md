# Política de seguridad

## Reportar una vulnerabilidad
**No abras un issue público.** Usa *Security → Report a vulnerability* (aviso privado de GitHub) en este repositorio. Incluye pasos para reproducir, versión/commit y el impacto que estimas. Responderemos lo antes posible y coordinaremos la divulgación.

## Alcance
Se consideran vulnerabilidades, entre otras: evasión de guardrails o de permisos de skills, fuga de secretos o del prompt de sistema, bypass de autenticación/RBAC/firma HMAC, corrupción de memoria o denegación de servicio en los motores C++/Python, y SSRF/inyección en la API.

## Versiones con soporte
Solo la rama `main` y la última versión publicada.

## Para quien despliega
- Define `JWT_SECRET`, `ADMIN_PASSWORD_HASH` y `ENGINE_SECRET` (≥ 32 caracteres) y **nunca** los subas al repositorio.
- Mantén el motor Python en una red privada (sin puerto público) y detrás de TLS si cruza hosts.
- Pon la API detrás de un proxy/WAF (p. ej. Cloudflare) y limita `CORS_ORIGINS` y `FRAME_ANCESTORS`.
- El "sandbox" de skills es conceptual (permisos + timeout en el mismo proceso): no cargues skills de terceros que no hayas revisado.
