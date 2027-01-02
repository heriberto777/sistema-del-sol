# Progress — proyectos-plataforma

Ledger append-only de la corrida ASDD de esta feature. Autopilot activo
(spec/plan/analyze aprobados en autopilot, ver `specs/proyectos-plataforma.md`
y `analysis/proyectos-plataforma.md`).

## T001-T007 — 2027-01-02

- status: complete
- Migración manual (`prisma migrate dev` rechaza el entorno no interactivo
  de este shell): generada con `prisma migrate diff` y aplicada con
  `prisma migrate deploy` — `backend/prisma/migrations/20270102220000_proyecto_plataforma/migration.sql`,
  confirmado sin ninguna FK hacia `tenants`/`proyectos` (diseño: una copia
  es un snapshot, nunca un espejo vivo).
- Repositorio/DTOs/servicio/controller/módulo nuevos en
  `backend/src/plataforma-proyectos/`, siguiendo el patrón de
  `plataforma-aplicaciones/` (`PrismaService` directo, sin tenantId).
- Permisos `platform.proyectos.ver`/`.gestionar` agregados a
  `platform-roles-base.ts` — **hace falta correr
  `pnpm --filter ./backend platform-roles:seed` en producción tras el
  deploy** (corrido ya en la base de desarrollo para la verificación
  manual de este mismo lote).
- controles: build (`tsc --noEmit`) limpio, traceability: AC1/AC3/AC4/AC5
  cubiertos por el service+controller.

## T008 — 2027-01-02

- status: complete
- tests: `backend/src/plataforma-proyectos/plataforma-proyectos.service.spec.ts`
  — 8/8 verdes (crear, obtener 404, actualizar 404 + no pisar campos no
  enviados, eliminar 404, copiarDesdeTenant: tenant no encontrado,
  proyecto no encontrado, mapeo de campos + suma de horas/costo).
- controles: tests passed.

## T009 — 2027-01-02

- status: complete
- e2e: `backend/test/plataforma-proyectos.e2e-spec.ts` — 4/4 verdes
  (AC1 alta manual sin origen; AC2/AC3/AC5 copia desde un tenant real con
  horas reales sumadas vía `RegistroHoraProyecto`, y supervivencia tras
  borrar el `Proyecto` original del tenant; AC5 segundo tenant sin sesión
  previa; AC4 admin con solo `.ver` recibe 403 en mutación, 200 en
  lectura).
- controles: tests passed, traceability: AC1-AC5 todos cubiertos.

## T010-T012 — 2027-01-02

- status: complete
- Frontend: `PlataformaProyectos.tsx` (listado paginado/buscable),
  `ProyectoPlataformaNuevo.tsx`, `ProyectoPlataformaVer.tsx` (toggle
  `editando` inline, mismo patrón que `AplicacionVer.tsx`),
  `CopiarProyectoTenantModal.tsx` (asistente de copia — excepción modal
  válida por constitución 3.3, "asistente que arma un borrador"). Rutas
  en `router.tsx` + entrada en `PlatformSidebar.tsx`.
- Renombradas `ProyectoNuevo`/`ProyectoVer` → `ProyectoPlataformaNuevo`/
  `ProyectoPlataformaVer` tras un `tsc` que detectó colisión de nombres
  con las páginas homónimas del plugin Proyectos de tenant
  (`pages/proyectos/ProyectoNuevo.tsx`).
- **Bug real encontrado y corregido en la verificación manual en
  navegador**: `ProyectoPlataformaNuevo.tsx` invalidaba la query del
  listado de forma síncrona en el mismo tick en que React Router
  desmontaba el listado para montar el detalle tras crear — mismo
  patrón de `removeChild` ya documentado en `docs/ARCHITECTURE.md`
  ("Auditoría UX: modal → página"). Reproducido de forma consistente (no
  intermitente). Fix: mover la invalidación dentro del mismo
  `setTimeout(…, 0)` que ya envolvía el `navigate`. Documentado como
  caso nuevo en `ARCHITECTURE.md`.
- Verificado en navegador (admin de plataforma temporal, eliminado al
  cerrar): alta manual (AC1), 3 ciclos de Editar→Guardar sin error de
  consola tras el fix, Eliminar con `ConfirmModal` (nunca `confirm()`
  nativo), asistente de copia contra un tenant real (lista tenants/
  proyectos reales vía lectura cross-tenant — el tenant de prueba no
  tenía proyectos del plugin, así que se vio el mensaje vacío
  correctamente; el camino con datos reales ya está cubierto por el e2e).
- controles: build frontend (`tsc --noEmit`) limpio.

## T013 — 2027-01-02 (cierre)

- status: complete
- controles finales, batch único: `pnpm lint` (0 errores, 146 warnings
  preexistentes ajenos a este módulo), `pnpm test` backend (189 suites /
  2461 tests), `pnpm --filter ./backend test:e2e` (10 suites / 322
  tests), `pnpm test:ui` frontend (1 archivo / 6 tests). Todo verde.
- Commits: `49f081b` (backend T001-T009), `ba06f39` (frontend T010-T012 +
  fix del bug de `removeChild`).
- Pendiente fuera de alcance de implement: abrir PR de
  `feature/proyectos-plataforma` contra `main` (a pedido del usuario,
  según convención ya establecida de una PR por feature/worktree).

## Decision queue

(vacío — las 3 suposiciones tomadas en autopilot durante `clarify` ya
quedaron registradas como `review-after` dentro de
`specs/proyectos-plataforma.md` → *Points to clarify*, sin bloquear esta
corrida; ninguna resultó tier 2 ni contradijo una decisión previa.)
