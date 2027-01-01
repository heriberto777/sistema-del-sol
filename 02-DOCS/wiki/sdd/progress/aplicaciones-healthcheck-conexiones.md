---
type: progress
timestamp: 2027-01-01T00:00:00Z
---

# Progress — aplicaciones-healthcheck-conexiones

Ledger append-only de la corrida ASDD de esta feature (ítem 1 de 4 del backlog de
Aplicaciones; rama `feature/aplicaciones-mejoras`).

## 2027-01-01 — implement (T001-T008)

Todas las tareas del plan completadas, en orden, cada una con su propio commit.

- **T001** — Migración Prisma (`20270101130000_healthcheck_conexiones`): enum
  `EstadoVerificacionConexion` (SIN_VERIFICAR/OK/FALLO/MANUAL) + 3 columnas nuevas en
  `AplicacionConexion`. Escrita a mano (`prisma migrate dev` cuelga de forma no
  interactiva en este sandbox, gotcha ya conocido) y aplicada con `prisma:migrate:deploy`.
  Verificada con una query real vía Prisma Client. Commit `560fb14`.
- **T002+T003** — `actualizarVerificacionConexion` en el repositorio (fecha siempre fijada
  por el propio repositorio, nunca recibida como parámetro) + `conexion-healthcheck.util.ts`
  (parseo URL/`host:puerto`/no reconocible, HTTP HEAD con fallback GET, TCP crudo, timeout
  5000ms fijo). 6/6 tests verdes contra servidores locales efímeros reales (sin mocks de
  red). Commit `6913ad9`.
- **T004** — `verificarConexion` + `marcarConexionVerificadaManual` en el service, con
  `conexion-healthcheck.util` mockeado (frontera externa ya probada en T002+T003). 18/18
  tests verdes en el archivo. Commit `07b5d93`.
- **T005** — Rutas `POST :id/conexiones/:conexionId/verificar` y `.../verificar-manual`,
  `@HttpCode(200)` explícito (son acciones sobre un recurso existente, no creación).
  Commits `e56fa56` + `db2c2f4` (fix del código HTTP).
- **T006** — e2e: bloque propio y autocontenido (aplicación + servidor HTTP local
  efímero), sin depender del flujo compartido del describe anterior (que borra su propia
  conexión/aplicación a mitad de camino). Cubre AC1-AC6. 22/22 verde en el archivo,
  27s con Postgres real. Commit `3217e49`.
- **T007** — Frontend: columna "Verificación" (badge + fecha), tono `info` nuevo en
  `Badge` para MANUAL, acciones "Verificar ahora" (solo con `host`) y "Marcar verificada"
  (siempre). Verificado con un recorrido manual real en navegador: backend de este
  worktree en `:3001` (el `:3000` lo ocupaba el contenedor Docker del checkout principal,
  17h de uptime — no se tocó), Vite apuntando ahí vía `VITE_API_PROXY_TARGET`. Estado
  inicial SIN_VERIFICAR confirmado, health check real contra puerto cerrado → FALLO con
  fecha, marcar manual → MANUAL, "Verificar ahora" ausente sin host, persiste tras
  recargar. Datos de QA (admin + aplicación + conexiones) creados y borrados al terminar.
  Commit `3431002`.
- **T008** — Cierre: `pnpm lint` (0 errores, 146 warnings preexistentes ajenos),
  `pnpm test` (186 suites / 2423 tests verdes), `pnpm --filter ./backend test:e2e`
  (9 suites / 301 tests verdes). Sin commit propio (solo verificación).

## Decision queue

Ninguna entrada — sin hallazgos tier 2 ni contradicciones con decisiones registradas.

## Siguiente

Ítem 2 del backlog de Aplicaciones (vínculo app-a-app) arranca en `specify`, en la misma
rama `feature/aplicaciones-mejoras`, per la decisión "una sola rama, un PR al cierre"
del usuario. Ver `[[project_registro_aplicaciones_backlog]]` en memoria.
