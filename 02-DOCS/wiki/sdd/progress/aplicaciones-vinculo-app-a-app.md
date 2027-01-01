---
type: progress
timestamp: 2027-01-01T00:00:00Z
---

# Progress — aplicaciones-vinculo-app-a-app

Ledger append-only de la corrida ASDD de esta feature (ítem 2 de 4 del backlog de
Aplicaciones; rama `feature/aplicaciones-mejoras`).

## 2027-01-01 — implement (T001-T008)

Todas las tareas del plan completadas, en orden, cada una con su propio commit.

- **T001** — Migración Prisma (`20270101140000_vinculo_app_a_app`): modelo
  `AplicacionVinculo` (origenId/destinoId FK a `Aplicacion`, ambos `onDelete: Cascade`,
  `@@unique([origenId, destinoId])`, `nota` libre). Escrita a mano (gotcha ya conocido de
  `prisma migrate dev` colgando en este sandbox) y aplicada con `prisma:migrate:deploy`.
  Aviso explícito al usuario antes de aplicarla (cambio de schema). Commit `c5e14fc`.
- **T002** — `cascada-vinculos.util.ts`: función pura `calcularCascada` (BFS con `visitados`
  global, sin DI de Nest, mismo patrón que `conexion-healthcheck.util.ts`), dirección
  `saliente`/`entrante`. 5/5 tests verdes (cadena A-B-C en ambas direcciones, ciclo de 2
  nodos sin duplicar ni colgar, nodo aislado, el nodo de inicio nunca aparece en su propio
  resultado). Commit `d1ad6f4`.
- **T003** — Repositorio: `crearOActualizarVinculo` (upsert por el par único),
  `buscarVinculoPorId`, `actualizarNotaVinculo`, `eliminarVinculo`,
  `listarTodosLosVinculos` (todo el catálogo en una sola query, justificado por ser un
  catálogo de decenas de aplicaciones, no miles). `buscarAplicacionPorId` extendido con
  `vinculosComoOrigen`/`vinculosComoDestino`. Commit `0f4e2d5`.
- **T004** — Service: `crearVinculo` (400 autorreferencia, 404 si el destino no existe),
  `validarVinculoPertenece` (mismo patrón que `validarConexionPertenece`),
  `actualizarVinculo`/`eliminarVinculo` (404 si el vínculo pertenece a otra aplicación como
  origen), `obtenerCascada` (arma las dos direcciones a partir de un solo
  `listarTodosLosVinculos`). DTOs `CrearVinculoDto`/`ActualizarVinculoDto`. 25/25 tests
  verdes en el archivo. Commit `4e3c877`.
- **T005** — Rutas `POST/PATCH/DELETE :id/vinculos[/:vinculoId]`
  (`platform.aplicaciones.gestionar`) y `GET :id/cascada`
  (`platform.aplicaciones.ver` — lectura siempre permitida, incluso sin permiso de
  gestión). Commit `d078612`.
- **T006** — e2e: bloque autocontenido con 3 aplicaciones propias (A-B-C) contra Postgres
  real. Cubre AC1 (alta visible en ambos extremos), AC2 (autorreferencia 400), AC3 (upsert
  sin duplicar), AC4 (cascada transitiva real de extremo a extremo, no solo la función
  pura), AC6 (borrado en cascada de los vínculos), AC7 (RBAC, lectura de cascada siempre
  permitida). 28/28 verde en el archivo. Commit `c7ba333`.
- **T007** — Frontend: pestaña "Vínculos" nueva en `AplicacionVer.tsx` — alta rápida
  embebida (selector de destino del catálogo excluyendo la propia aplicación), edición/
  borrado inline vía `RowActionsMenu` + `ConfirmModal`, dos listas de cascada transitiva
  ("Depende de" / "Quién depende de esta") con saltos y camino. Verificado con un
  recorrido manual real en navegador: backend de este worktree en `:3001`
  (`VITE_API_PROXY_TARGET` en el frontend), datos QA (3 aplicaciones A-B-C) creados y
  borrados al terminar. Cadena real A→B→C confirmada en ambas direcciones ("2 saltos — vía
  B"); editar nota, borrar vínculo y el selector excluyendo la app actual funcionan contra
  Postgres real. Gotcha de entorno: un proceso en segundo plano anterior usó la variable de
  entorno equivocada (`PORT` en vez de `BACKEND_PORT`) y cayó en el puerto 3000 ocupado por
  el contenedor Docker del usuario — detectado y corregido sin tocar ese contenedor.
  Commit `157234e`.
- **T008** — Cierre: `pnpm lint` (0 errores, 146 warnings preexistentes ajenos),
  `pnpm test` (187 suites / 2435 tests verdes), `pnpm --filter ./backend test:e2e`
  (9 suites / 307 tests verdes). Sin commit propio (solo verificación).

## Decision queue

Ninguna entrada — sin hallazgos tier 2 ni contradicciones con decisiones registradas.

## Siguiente

Ítem 3 del backlog de Aplicaciones (alertas de documentación vencida) arranca en
`specify`, en la misma rama `feature/aplicaciones-mejoras`, por la decisión "una sola
rama, un PR al cierre" del usuario. Ver `[[project_registro_aplicaciones_backlog]]` en
memoria.
