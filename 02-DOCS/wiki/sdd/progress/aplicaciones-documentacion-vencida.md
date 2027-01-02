---
slug: aplicaciones-documentacion-vencida
status: complete
branch: feature/aplicaciones-mejoras
timestamp: 2027-01-01T00:00:00Z
type: progress
---

# Progress — Alertas de documentación vencida (Registro de Aplicaciones)

## T001 — 2027-01-01
- status: complete
- commit: `cb0a45a`
- archivos: `backend/src/plataforma-aplicaciones/documento-desactualizado.util.ts`,
  `backend/src/plataforma-aplicaciones/documento-desactualizado.util.spec.ts`
- tests: 8/8 verdes (`pnpm jest src/plataforma-aplicaciones/documento-desactualizado.util.spec.ts`)
- riesgo: tier 0 (función pura, sin BD, sin auth)
- nota: bug real encontrado por el propio test antes de comitear —
  `setMonth`/`getMonth` operan en hora LOCAL del proceso, no UTC; este
  entorno corre en `America/La_Paz` (UTC-4). Corregido a
  `setUTCMonth`/`getUTCMonth`. Ver `decisions.md`.

## T002 — 2027-01-01
- status: complete
- commit: `cfc90af`
- archivos: `backend/src/plataforma-aplicaciones/plataforma-aplicaciones.repository.ts`
- done-check: `tsc --noEmit` limpio; include agregado (`cambios: { select: { createdAt: true } }`)

## T003 — 2027-01-01
- status: complete
- commit: `7ebcac7`
- archivos: `backend/src/plataforma-aplicaciones/plataforma-aplicaciones.service.ts`,
  `backend/src/plataforma-aplicaciones/plataforma-aplicaciones.service.spec.ts`
- tests: 29/29 verdes (`pnpm jest src/plataforma-aplicaciones/plataforma-aplicaciones.service.spec.ts`)
- nota: ~9 mocks existentes de `buscarAplicacionPorId` (usados solo
  como chequeo de existencia en otros métodos) tuvieron que ganar
  `documentos: [], cambios: []` porque `obtenerAplicacion` ahora
  siempre los lee.

## T004 — 2027-01-01
- status: complete
- commit: `3bb0415`
- archivos: `backend/test/plataforma-aplicaciones.e2e-spec.ts`
- tests: 33/33 verdes (`pnpm --filter ./backend test:e2e -- plataforma-aplicaciones`),
  contra Postgres real
- cobertura: AC1, AC2, AC3, AC4, AC6 (AC5 es manual — ver T005)
- nota: confirmado antes de escribir el bloque que Prisma respeta un
  `updatedAt`/`createdAt` explícito pasado en `data` — no hizo falta
  `$executeRaw`. Una aplicación propia por escenario para que el
  conteo de `AplicacionCambio` no se mezclara entre casos.

## T005 — 2027-01-01
- status: complete
- commit: `151b229`
- archivos: `frontend/src/pages/plataforma/AplicacionVer.tsx`
- verificación: manual en navegador real (login con un admin de
  plataforma temporal, aplicación + documento sembrados vía API con
  fechas forzadas vía Prisma, luego limpiados) — el badge
  "Posiblemente desactualizado" (tono `advertencia`) aparece junto al
  documento viejo con actividad y NO aparece junto al documento
  reciente de la misma aplicación. Confirma AC5.

## T006 — 2027-01-01 (cierre)
- status: complete
- commit: `73881a8` (fix de lint) + este progress/decisions/índice
- controles: `pnpm lint` (0 errores, 146 warnings pre-existentes sin
  tocar) · `pnpm test` (188 suites / 2447 tests) · `pnpm --filter
  ./backend test:e2e` (9 suites / 312 tests) — todos verdes, corridos
  una sola vez al cierre del lote
- nota: primer ítem de este backlog SIN migración Prisma — no aplica
  el aviso de "avisar cambios de BD".

## Siguiente

Ítem 3/4 del backlog de Aplicaciones cerrado. Sigue el ítem 4
(exportar/importar el catálogo de Aplicaciones vía Excel, modelado
sobre el importador de clientes ya existente) en la misma rama
`feature/aplicaciones-mejoras`, con su propio ciclo
specify→clarify→plan→tasks→analyze→implement. El PR único de los 4
ítems del backlog se abre al cerrar ese último ítem.
