# Protocolo de cómputo `compute.v1`

Contrato único para los motores **C++** (stdio, JSON‑lines) y **Python** (HTTP firmado). Ambos deben producir los mismos resultados para `vectors.json`.

## Solicitud
```json
{ "v": 1, "id": "req-1", "op": "series.summary", "values": [1, 2, 3], "params": {} }
```
| Campo | Regla |
|---|---|
| `v` | entero `1` |
| `id` | 1‑64 caracteres `[A-Za-z0-9_.-]` |
| `op` | `series.summary` · `series.anomalies` · `series.ewma` |
| `values` | 1‑100 000 números finitos, `|x| ≤ 1e15`. Vacío → `bad_request`; más de 100 000 → `too_large` |
| `params` | objeto; claves desconocidas se rechazan |
| (otros campos) | **rechazados** (`bad_request`) |

## Respuesta
```json
{ "v": 1, "id": "req-1", "ok": true,  "result": { } }
{ "v": 1, "id": "req-1", "ok": false, "error": { "code": "bad_request", "message": "..." } }
```
Códigos: `bad_request`, `unsupported_op`, `too_large`, `busy`, `timeout`, `internal`. Si la línea no es JSON válido, `id` es `null`.

## Operaciones
- **series.summary** → `{count, min, max, mean, stddev, median}`. `stddev` muestral (n‑1; `0` si n=1). Media por Welford.
- **series.anomalies** (`threshold` en (0,100], def. 3.5) → `{method, median, spread, anomalies:[{index,value,score}]}`.
  Z modificado: `0.6745·(x−mediana)/MAD`. Si `MAD = 0`: `(x−mediana)/(1.253314·MeanAD)`; si ambos son 0, puntaje 0. Anómalo si `|score| > threshold`. `method` = `mad` | `meanad`.
- **series.ewma** (`alpha` en (0,1], def. 0.3) → `{smoothed:[…]}` con `s0 = x0`, `si = α·xi + (1−α)·s(i−1)`.

## Límites
Línea/cuerpo ≤ 4 MiB · profundidad JSON ≤ 8 · tiempo por solicitud ≤ 5 s (lo impone el cliente).

## Transporte
- **C++**: una solicitud por línea (`\n`) por stdin, una respuesta por línea por stdout; sin estado entre líneas. Línea demasiado larga → `too_large` y se descarta hasta el siguiente `\n`.
- **Python (HTTP)**: `POST /v1/compute`, cuerpo = solicitud. Cabeceras `x-engine-timestamp` (segundos Unix) y `x-engine-signature` = `hex(HMAC_SHA256(secret, timestamp + "." + cuerpo))`. Se rechazan marcas fuera de ±30 s y firmas repetidas. Ver `signing-vector.json`.
