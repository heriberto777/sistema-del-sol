---
slug: aplicaciones-importar-exportar-excel
status: complete
timestamp: 2027-01-02T21:05:00Z
type: progress
---

# Progress — aplicaciones-importar-exportar-excel

Ítem 4/4 del backlog de mejoras de Aplicaciones. Spec+plan+analyze en
`02-DOCS/wiki/sdd/{specs,plans,analysis}/aplicaciones-importar-exportar-excel.md`.

## T001 — exportarDatos() + exportarAplicaciones/plantillaAplicaciones
- status: complete
- commit: `010a446`
- files: `plataforma-aplicaciones.repository.ts`, `plataforma-aplicaciones.service.ts`
- controls: `tsc --noEmit` limpio; test unitario verde (mapeo de campos)

## T002 — rutas GET exportar/plantilla
- status: complete
- commit: `010a446` (mismo commit que T001, grupo lógico)
- trace: AC1

## T003 — ImportarAplicacionesDto
- status: complete
- commit: `010a446`
- files: `dto/importar-aplicaciones.dto.ts`

## T004 — importarAplicaciones (upsert por nombre)
- status: complete
- commit: `010a446`
- tests: crea si no existe, actualiza si existe, fila con error no detiene el lote, celda vacía no pisa el valor existente — 4/4 verdes

## T005 — ruta POST importar
- status: complete
- commit: `010a446`

## T006 — e2e AC1-AC6
- status: complete
- commit: `60a4ca1`
- tests: 6 nuevos (exportar headers, plantilla headers, crea, upsert sin duplicar, fila inválida documentada como riesgo ya aceptado en el plan, RBAC) — suite completa del archivo 39/39

## T007 — lib de parseo frontend
- status: complete
- commit: `44372b3`
- tests: 6/6 verdes (primer test de frontend en todo el proyecto — no existía ninguno antes)

## T008 — ImportarAplicacionesModal
- status: complete
- commit: `44372b3`
- controls: `tsc --noEmit` limpio

## T009 — botones en el listado + verificación manual en navegador
- status: complete
- commits: `44372b3` (wiring), `f1c00a8` (fix de bug real encontrado en la verificación)
- **Bug real encontrado y corregido durante la verificación manual**: confirmar la
  importación crasheaba la app (`Failed to execute 'removeChild' on 'Node'`) — el
  backend respondía 201 correctamente, pero `onSuccess` invalidaba la query del
  listado en el mismo tick que `setResumen` (doble swap de subárbol: tabla de
  preview del modal + tabla del listado, a la vez). Mismo patrón ya documentado en
  `docs/ARCHITECTURE.md` → "Auditoría UX: modal → página". Fix: diferir la
  invalidación en un `setTimeout(..., 0)` separado. Decisión registrada en
  `02-DOCS/wiki/sdd/decisions.md` (2027-01-02).
- Verificación manual completa en navegador (admin de plataforma temporal, datos
  QA limpiados después): exportar un catálogo vacío funciona (200, headers
  correctos, confirmado vía red del navegador), importar un .xlsx de 2 filas
  nuevas crea ambas, reimportar con 1 nombre repetido + 1 nuevo actualiza la
  primera (sin duplicar, stack técnico actualizado visible) y crea la segunda —
  sin crash tras el fix, resumen `1 creado(s) 1 actualizado(s)` mostrado
  correctamente en el modal.

## T010 — cierre
- status: complete
- `pnpm lint`: 0 errores, 146 warnings pre-existentes (sin cambio)
- `pnpm test` (backend): 188 suites, 2453 tests — todos verdes
- `pnpm test:ui` (frontend): 1 suite, 6 tests — todos verdes (primeros tests de frontend del proyecto)
- `pnpm --filter ./backend test:e2e`: 9 suites, 318 tests — todos verdes
- decisions.md actualizado (2027-01-02, fix del bug de React)
- Sin migración Prisma — segundo ítem del backlog sin tocar `schema.prisma` (el
  primero fue `aplicaciones-documentacion-vencida`)

## Siguiente

Backlog de Aplicaciones (4/4) completo. Falta: abrir un único PR cubriendo los 4
ítems (health check, vínculo app-a-app, documentación vencida, exportar/importar
Excel) — decisión ya tomada por el usuario al arrancar el backlog. Después de eso,
retomar la idea diferida de exponer el plugin Proyectos en Plataforma (ver
memoria `project_proyectos_plataforma_diferido`), empezando por `specify`.
