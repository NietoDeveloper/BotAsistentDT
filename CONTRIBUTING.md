# Contribuir

¡Gracias por ayudar! Antes de abrir un PR:

1. Lee `README.md` y `AGENTS.md` (invariantes del proyecto y recetas para extenderlo).
2. Instala y verifica:
   ```bash
   corepack enable && pnpm install
   pnpm typecheck && pnpm test && pnpm build
   make -C engines all        # si tocaste C++/Python/protocolo (cmake, g++ y Python ≥ 3.11)
   ```
3. Cambios de protocolo de los motores: primero `engines/spec/` (documento + `vectors.json`), luego C++, Python y `packages/engines`. La prueba diferencial debe quedar en 0 diferencias.
4. Añade pruebas para lo que cambies (incluye casos hostiles en código que procesa entrada externa).
5. Un PR = un propósito. Commits en imperativo y mensaje claro ("Agrega…", "Corrige…").

## Reglas de código
- TypeScript estricto; validación con Zod en todo borde; sin `any` salvo parseo de respuestas externas.
- C++20 sin warnings (`-Werror`), sin `new/delete` manuales, sin excepciones que escapen de la frontera del protocolo.
- Python con `mypy --strict` y `ruff` limpios.
- Nada de secretos, datos personales ni nombres de marcas propietarias en el código, los tests o los logs.
