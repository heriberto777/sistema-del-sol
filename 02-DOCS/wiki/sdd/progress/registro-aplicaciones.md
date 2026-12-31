# Progress — registro-aplicaciones

Ledger append-only de la corrida ASDD de esta feature.

## 2026-12-31 — clarify

Gate pasado: spec, constitución, decisions.md y perfil leídos; las 6 entradas tipadas
originales de *Points to clarify* resueltas (2 preguntas abiertas → supuestas tomadas con
base/riesgo, 2 supuestos existentes validados/ampliados, 1 decisión diferida dejada
intacta, 1 área no formulable sin graduar). Gap checklist recorrido fila por fila; un gap
nuevo encontrado (estado activo/inactivo de una aplicación, visible en el mockup aprobado
pero no escrito en el spec) y resuelto. Respuestas horneadas en el cuerpo del spec +
`## Clarifications`. Re-lectura final: no abrió ningún gap nuevo.

## Decision queue

- [review-after] Q-nombre-unico — Supuesto tomado en autopilot: el nombre de aplicación
  es único dentro del catálogo. Registrado en `specs/registro-aplicaciones.md` →
  *Points to clarify*. Tarea: ninguna todavía (de alcance de `plan`).
- [review-after] Q-version-opcional — Supuesto tomado en autopilot: el campo de versión
  de un cambio es opcional y el historial ordena siempre por fecha. Registrado en
  `specs/registro-aplicaciones.md` → `## Clarifications`. Tarea: ninguna todavía.
- [review-after] Q-borrado-historico — Supuesto tomado en autopilot: borrar un objeto/
  conexión/documento no borra su referencia en cambios históricos; borrar una aplicación
  completa sí es definitivo. Registrado en `specs/registro-aplicaciones.md` →
  *Points to clarify*. Tarea: ninguna todavía.
- [review-after] Q-activo-inactivo — Gap encontrado y resuelto en autopilot: una
  aplicación se puede marcar inactiva sin borrarla. Registrado en
  `specs/registro-aplicaciones.md` → `## Clarifications`. Tarea: ninguna todavía.

## T001 — 2026-12-31

- status: complete
- qué: 7 tablas nuevas (`Aplicacion`, `AplicacionConexion`, `AplicacionObjetoBd`,
  `AplicacionDocumento`, `AplicacionCambio`, `AplicacionCambioObjetoBd`,
  `AplicacionCambioConexion`) en `backend/prisma/schema.prisma`.
- migración: `backend/prisma/migrations/20261231181248_registro_aplicaciones/`
- files: `backend/prisma/schema.prisma`, migración nueva.
- riesgo: tier 1 (`rsc risk` sobre `backend/prisma/schema.prisma`).
- controles: migración aplicada ✅ (`prisma migrate deploy`), estructura verificada con
  `\d aplicacion_cambio_objetos_bd` (FK nullable + snapshot confirmados) ✅.
- **hallazgo operacional real (no es un bug del código, es un gotcha de entorno)**: la
  base de datos de desarrollo compartida (`dev-postgres`, usada también por los
  contenedores `sistema-del-sol-api-1`/`web-1` en ejecución) tiene aplicado el esquema
  de OTRA rama/feature (tablas `vehiculos`, `reportes_tenant_mensajes`, enums de
  vehículo) que este checkout (cortado desde `main` local) no tiene en su código. Un
  `prisma migrate diff --from-url <BD real>` generó automáticamente `DROP TABLE`/
  `DROP TYPE` de esas tablas ajenas — **no se aplicó ese SQL**. En su lugar: se generó
  el diff, se extrajo a mano solo el bloque de las 7 tablas propias de esta feature
  (sin ningún DROP ni ALTER de `reportes_tenant`), se creó la carpeta de migración
  manualmente y se aplicó con `prisma migrate deploy` (no compara contra la BD, solo
  ejecuta el SQL de la carpeta). Ningún dato ni tabla ajena fue tocado.
- decisión: ninguna pendiente — resuelto en el momento, documentado para que el próximo
  que migre en este entorno sepa no usar `migrate diff --from-url` contra la BD
  compartida sin revisar el SQL primero.

## T002+T003 — 2026-12-31
- status: complete
- commit: 077493d (repositorio y servicio del Registro de Aplicaciones)
- tests: 13 unitarios en `plataforma-aplicaciones.service.spec.ts`, cubriendo nombre
  duplicado, rename a su propio nombre, rename a nombre ajeno, marcar inactiva sin
  tocar unicidad, pertenencia cruzada de conexion/objeto rechazada (404),
  `registrarCambio` resolviendo snapshots antes de persistir, arreglos vacíos
  aceptados, paginación de `listarHistorial` — 13/13 verde
  (`NODE_ENV=development npx jest plataforma-aplicaciones.service.spec.ts`).
- files: `plataforma-aplicaciones.repository.ts`, `.service.ts`, `.service.spec.ts`,
  7 DTOs.
- riesgo: tier 1.
- controles: tests ✅, build (tsc) ✅ (verificado junto con T006).
- decisión: ninguna pendiente.

## T005 — 2026-12-31
- status: complete
- commit: 80331a3 (permisos platform.aplicaciones.ver/gestionar)
- comando de seed anunciado y corrido antes de ejecutarlo:
  `pnpm --filter ./backend platform-roles:seed` → "Super Admin: 20 permiso(s)"
  (de 18), Ventas/Soporte sin cambio.
- files: `platform-auth/platform-roles-base.ts`.
- riesgo: tier 1 (permisos de plataforma).
- controles: seed idempotente confirmado por su propio log.
- decisión: ninguna pendiente.

## T006 — 2026-12-31
- status: complete
- commit: fa11123 (controller REST + registro del módulo)
- files: `plataforma-aplicaciones.controller.ts`, `.module.ts`, `app.module.ts`.
- riesgo: tier 1.
- controles: `npx tsc --noEmit` sin errores ✅.
- decisión: ninguna pendiente.

## T007+T008 — 2026-12-31
- status: complete
- commit: 5e41179 (e2e del camino HTTP completo)
- tests: 12 e2e en `plataforma-aplicaciones.e2e-spec.ts` contra Postgres real
  (docker-compose) — 401 sin token, 403 para admin solo-`.ver`, CRUD completo,
  **assertion central**: tras borrar el objeto de BD y la conexión usados en un
  cambio, el historial sigue devolviendo sus nombres via snapshot con
  `objetoBdId`/`conexionId` en `null` — 12/12 verde.
- controles: suite completa del backend corrida una sola vez al cerrar el lote
  (`NODE_ENV=development npx jest`, sin filtro): 179 suites / 2369 tests, todos
  verdes — sin regresión por tocar `app.module.ts`/`platform-roles-base.ts`.
- decisión: ninguna pendiente.

## T009+T010+T011+T012+T013 — 2026-12-31
- status: complete
- files:
  - `frontend/src/pages/PlataformaAplicaciones.tsx` (listado, contadores,
    búsqueda, paginación).
  - `frontend/src/pages/plataforma/AplicacionNueva.tsx` (alta, página propia).
  - `frontend/src/pages/plataforma/AplicacionVer.tsx` (detalle con edición
    inline del resumen + 5 pestañas: Resumen, Conexiones, Objetos de BD
    —filtro por tipo poblado con los valores ya cargados, nunca una lista
    fija—, Documentos, Bitácora de cambios paginada).
  - `frontend/src/components/organisms/AplicacionConexionModal/`,
    `AplicacionObjetoBdModal/`, `AplicacionDocumentoModal/`,
    `AplicacionRegistrarCambioModal/` (altas/ediciones embebidas, excepción
    válida a la regla modal-vs-página: gestión rápida dentro de un flujo ya
    abierto).
  - `frontend/src/router.tsx` (+3 rutas), `PlatformSidebar.tsx` (+1 entrada,
    ícono `Boxes`, gateada por `platform.aplicaciones.ver`).
- decisión de implementación (no estaba en el plan al pie de la letra, aplica
  un patrón ya existente): sin `AplicacionEditar.tsx` separado — edición
  inline en `AplicacionVer.tsx`, igual que el precedente `TenantVer.tsx` (que
  tampoco tiene `TenantEditar.tsx`). Registrado aquí, no en decisions.md, por
  ser una aplicación directa de un patrón ya ratificado, no un criterio nuevo.
- controles: `npx tsc --noEmit` sin errores ✅; `eslint` sobre los 9 archivos
  nuevos/tocados sin hallazgos ✅.
- prueba en vivo (navegador real, backend+frontend del worktree en puertos
  3001/5174 contra la BD compartida, admin de plataforma temporal creado y
  borrado solo para la prueba): flujo completo verificado — crear aplicación,
  abrir detalle, crear conexión/objeto de BD/documento, registrar un cambio
  marcando ambos como tocados, **borrar el objeto de BD y la conexión y
  confirmar que la Bitácora sigue mostrando "facturas (borrado)" / "Base de
  datos producción (borrada)"** (el criterio de aceptación central del
  diseño), eliminar la aplicación y confirmar el cascade. Un falso positivo
  encontrado y descartado: tras una tanda de ediciones, la pestaña "Objetos
  de BD" no mostraba el filtro/botón — era HMR de Vite desactualizado, no un
  bug; un recargado completo del navegador lo confirmó correcto.
- gotcha de entorno (no es bug): el script `dev` del backend
  (`nest start --watch`) no carga variables de entorno por sí solo —
  `JwtModule.register({ secret: obtenerSecretoJwt(...) })` se evalúa al
  importar `auth.module.ts`, antes de que `ConfigModule.forRoot()` corra.
  Hay que anteponer `dotenv -e ../.env --` (igual que los scripts de Prisma)
  al levantar el backend fuera de `pnpm dev`/Docker.
- decisión: ninguna pendiente.

## T014 — 2026-12-31 (cierre)
- status: complete
- `pnpm lint`: 0 errores (121 warnings preexistentes en plantillas de tienda,
  ajenos a esta feature).
- `pnpm test` (backend, unitarios): 179 suites / 2369 tests, todos verdes.
- `pnpm test:ui` (frontend, Vitest): el proyecto no tiene ningún archivo de
  test de frontend (preexistente en todo el repo, no introducido por esta
  feature) — Vitest sale con "No test files found". Reportado como
  limitación preexistente, no como control fallido por esta feature.
- `pnpm --filter ./backend test:e2e` (Postgres real vía docker-compose):
  8 suites / 272 tests, todos verdes — incluye las 12 de
  `plataforma-aplicaciones.e2e-spec.ts` y confirma cero regresión en el
  resto del backend (los `ERROR` logueados en Contabilidad durante la
  corrida son casos de prueba intencionales del propio diseño — nunca
  bloquean la venta que los origina, ver CLAUDE.md).
- decisión: ninguna pendiente. Todas las tareas T001-T014 completas.
