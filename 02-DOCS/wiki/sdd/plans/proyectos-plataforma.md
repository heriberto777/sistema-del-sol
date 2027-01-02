---
type: plan
title: "Plan técnico — Proyectos propios de Plataforma"
description: Arquitectura, contratos, flujo de datos, testing y tareas T001-T013 para el catálogo de Proyecto de Plataforma con copia puntual desde un tenant.
timestamp: 2027-01-02T22:00:00Z
branch: feature/proyectos-plataforma
tags: [sdd, plan, plataforma, proyectos]
---

# Plan técnico — Proyectos propios de Plataforma

Spec: [proyectos-plataforma.md](../specs/proyectos-plataforma.md)

## §0 Global Constraints (verbatim — todo task las hereda)

- Modelo Prisma nuevo: `ProyectoPlataforma` — **sin `tenantId`, sin ninguna FK
  hacia `Tenant`/`Proyecto`/`Empleado`/`Cliente` del lado tenant**. Los campos
  de origen de una copia (`origenTenantId`, `origenTenantNombre`,
  `origenProyectoId`, `origenProyectoNombre`, `fechaCopia`) son columnas de
  texto/fecha planas, nunca relaciones Prisma — así borrar el `Tenant` o el
  `Proyecto` de origen nunca toca esta tabla (ni cascada, ni `SetNull`, ni
  restricción de ningún tipo).
- Enum nuevo `EstadoProyectoPlataforma` con los mismos 5 valores que
  `EstadoProyecto` de tenant (`PLANIFICADO`/`EN_CURSO`/`PAUSADO`/`TERMINADO`/
  `CANCELADO`) — **duplicado a propósito**, nunca reusar el enum del tenant
  (acoplaría dos módulos independientes a un mismo tipo Prisma).
- Módulo nuevo en `backend/src/plataforma-proyectos/`, mismo patrón que
  `backend/src/plataforma-aplicaciones/`: `PrismaService` directo (nunca
  `TenantPrismaService`), `@Public()` + `@UseGuards(PlatformAuthGuard,
  PlatformPermissionsGuard)` en ese orden en el controller.
- Permisos nuevos `platform.proyectos.ver` / `platform.proyectos.gestionar`
  en `backend/src/platform-auth/platform-roles-base.ts` — **no llegan a
  roles de Plataforma ya existentes sin correr**
  `pnpm --filter ./backend platform-roles:seed` **en producción tras el
  deploy** (avisar explícitamente antes de implementar T007, por la
  constitución del proyecto y la memoria `avisar_comandos_backfill_deploy`).
- Migración Prisma nueva obligatoria (T001) — **avisar explícitamente el
  comando** (`pnpm --filter ./backend prisma:migrate`) antes de correrlo,
  por la constitución del proyecto (cambios de schema siempre se avisan).
- Rutas `GET tenants-disponibles` y `GET tenants/:tenantId/proyectos-disponibles`
  deben declararse **antes** de `GET :id` en el controller — mismo gotcha de
  orden de ruteo de Nest ya documentado en `plataforma-aplicaciones.controller.ts`.
- Listado paginado sigue el contrato `ListadoQueryDto`/`PaginaResultado<T>`
  (`backend/src/common/dto/listado-query.dto.ts`,
  `backend/src/common/types/pagina-resultado.ts`) — nunca `findMany()` sin
  paginar.
- Frontend: alta y edición manual de `ProyectoPlataforma` son **páginas
  propias** (`ProyectoNuevo.tsx`/`ProyectoEditar.tsx`), nunca modal. El
  asistente "Copiar desde un tenant" **sí** es un modal válido (arma un
  borrador para confirmar antes de crear — una de las excepciones ya
  documentadas a la regla de modal-solo-notificaciones).
- Si el `onSuccess` del modal de copia dispara `invalidateQueries` en el
  mismo tick que otro `setState` que swapea un subárbol (p. ej. un resumen de
  confirmación dentro del propio modal), diferir la invalidación con
  `setTimeout(..., 0)` — bug real ya encontrado y corregido dos veces en este
  proyecto (ver `docs/ARCHITECTURE.md` → "Auditoría UX: modal → página" y la
  decisión `2027-01-02 — aplicaciones-importar-exportar-excel` en este mismo
  `decisions.md`).
- Commits en español, autoría humana (Heriberto Gonzalez), sin
  `Co-Authored-By` de IA, uno por tarea o grupo lógico de tareas relacionadas.

## §1 Context & constraints

El spec fija el alcance: un catálogo de **resumen** (una fila por proyecto),
sin Hitos/Tareas/Registro de horas propios de Plataforma (Fase 2 diferida).
"Cliente" y "responsable" son texto libre (spec, *Points to clarify*). La
copia desde un tenant es una foto puntual — nunca un espejo vivo (AC3).
Plataforma ya lee datos cross-tenant hoy (`Suscripcion`/`FacturaPlataforma`
de cualquier tenant vía `PrismaService` directo) — este plan reutiliza
exactamente ese mismo patrón de acceso, nunca inventa uno nuevo.

## §2 Architecture

```text
Frontend (Plataforma)
  Proyectos.tsx (listado)
    -> ProyectoVer.tsx (detalle; si es copia, muestra origen como texto)
    -> ProyectoNuevo.tsx / ProyectoEditar.tsx (páginas propias)
    -> CopiarProyectoTenantModal.tsx (asistente: tenant -> proyecto -> confirmar)
         |
         v  POST /platform/proyectos/copiar-desde-tenant
Backend (plataforma-proyectos/)
  Controller --guards--> Service --repo--> PrismaService (sin tenantId)
                             |
                             +-- lee (solo lectura) Proyecto/RegistroHoraProyecto/
                                 GastoMenor del TENANT elegido, vía PrismaService
                                 directo + tenantId explícito (mismo patrón que
                                 FacturasPlataformaCronService ya usa hoy)
                             |
                             +-- aplana el resultado a columnas propias de
                                 ProyectoPlataforma (nunca una FK viva)
```

**La decisión que importa**: copiar es una **lectura cross-tenant explícita,
de un solo uso, que se aplana inmediatamente a texto/número**, nunca una
relación Prisma hacia la tabla del tenant. Esto es lo que permite cumplir AC3
(borrar el original no afecta la copia) sin ningún `onDelete` especial — no
hay FK que romper. Es coherente con cómo Plataforma ya trata a `Tenant` en
otros módulos (lectura directa, nunca vía `TenantPrismaService`), así que no
es un patrón nuevo para el proyecto, solo una aplicación más de uno ya
existente.

## §3 Interfaces & contracts

**Modelo Prisma** (`backend/prisma/schema.prisma`):

```prisma
enum EstadoProyectoPlataforma {
  PLANIFICADO
  EN_CURSO
  PAUSADO
  TERMINADO
  CANCELADO
}

model ProyectoPlataforma {
  id                  String                   @id @default(uuid())
  nombre              String
  descripcion         String?
  cliente             String?
  responsable         String?
  presupuesto         Decimal?                 @db.Decimal(14, 2)
  estado              EstadoProyectoPlataforma @default(PLANIFICADO)
  fechaInicio         DateTime?
  fechaFinEstimada    DateTime?
  horasAcumuladas     Decimal?                 @db.Decimal(10, 2)
  costoAcumulado      Decimal?                 @db.Decimal(14, 2)
  origenTenantId      String?
  origenTenantNombre  String?
  origenProyectoId    String?
  origenProyectoNombre String?
  fechaCopia          DateTime?
  createdAt           DateTime                 @default(now())
  updatedAt           DateTime                 @updatedAt

  @@map("proyectos_plataforma")
}
```

**Repository** (`plataforma-proyectos.repository.ts`):
```ts
listar(query: ListadoQueryDto): Promise<PaginaResultado<ProyectoPlataforma>>
obtenerPorId(id: string): Promise<ProyectoPlataforma | null>
crear(data: Prisma.ProyectoPlataformaCreateInput): Promise<ProyectoPlataforma>
actualizar(id: string, data: Prisma.ProyectoPlataformaUpdateInput): Promise<ProyectoPlataforma>
eliminar(id: string): Promise<void>
// Lectura cross-tenant, solo lectura, nunca escribe en el tenant:
listarTenants(): Promise<{ id: string; nombre: string }[]>
listarProyectosDeTenant(tenantId: string): Promise<{ id: string; nombre: string; estado: string; presupuesto: Decimal | null }[]>
obtenerProyectoDeTenant(tenantId: string, proyectoId: string): Promise<Proyecto | null>
sumarHorasDeProyecto(proyectoId: string): Promise<Decimal>   // aggregate RegistroHoraProyecto via tarea.proyectoId
sumarCostoDeProyecto(proyectoId: string): Promise<Decimal>   // aggregate GastoMenor.total where proyectoId
```

**DTOs** (`dto/`):
```ts
class CrearProyectoPlataformaDto {
  @IsString() @MinLength(1) nombre: string;
  @IsOptional() @IsString() descripcion?: string;
  @IsOptional() @IsString() cliente?: string;
  @IsOptional() @IsString() responsable?: string;
  @IsOptional() @IsNumber() presupuesto?: number;
  @IsOptional() @IsEnum(EstadoProyectoPlataforma) estado?: EstadoProyectoPlataforma;
  @IsOptional() @IsDateString() fechaInicio?: string;
  @IsOptional() @IsDateString() fechaFinEstimada?: string;
}
class ActualizarProyectoPlataformaDto extends PartialType(CrearProyectoPlataformaDto) {}
class CopiarDesdeTenantDto {
  @IsString() tenantId: string;
  @IsString() proyectoId: string;
}
```

**Service** (`plataforma-proyectos.service.ts`):
```ts
listar(query): Promise<PaginaResultado<ProyectoPlataforma>>
obtener(id): Promise<ProyectoPlataforma>              // 404 si no existe
crear(dto): Promise<ProyectoPlataforma>
actualizar(id, dto): Promise<ProyectoPlataforma>       // 404 si no existe
eliminar(id): Promise<void>                            // 404 si no existe
listarTenantsDisponibles(): Promise<{id,nombre}[]>
listarProyectosDeTenant(tenantId): Promise<{id,nombre,estado,presupuesto}[]>
copiarDesdeTenant(dto: CopiarDesdeTenantDto): Promise<ProyectoPlataforma>
  // 404 si el tenant no existe; 404 si el proyecto no existe O no pertenece
  // a ese tenant (mismo criterio que InventarioService.validarPertenencia)
```

**Controller** (`plataforma-proyectos.controller.ts`), orden exacto:
```text
GET    /platform/proyectos/tenants-disponibles                  platform.proyectos.gestionar
GET    /platform/proyectos/tenants/:tenantId/proyectos-disponibles  platform.proyectos.gestionar
GET    /platform/proyectos                                      platform.proyectos.ver
GET    /platform/proyectos/:id                                  platform.proyectos.ver
POST   /platform/proyectos                                      platform.proyectos.gestionar
POST   /platform/proyectos/copiar-desde-tenant                  platform.proyectos.gestionar
PATCH  /platform/proyectos/:id                                  platform.proyectos.gestionar
DELETE /platform/proyectos/:id                                  platform.proyectos.gestionar
```

**Frontend** (`frontend/src/lib/` o inline en el componente, según precedente de
`PlataformaAplicaciones.tsx`): usar **`platformApiClient`**, nunca `apiClient`
(gotcha real ya cometido y corregido en el ítem anterior de Aplicaciones —
verificar este detalle ANTES de escribir el primer fetch, no después).

## §4 Data model & flow

1. Alta manual → `CrearProyectoPlataformaDto` → `ProyectoPlataforma` con
   `origenTenantId`/`fechaCopia` en `null` (distingue "creado a mano" de
   "copiado").
2. Copia → el usuario elige tenant → `GET tenants/:id/proyectos-disponibles`
   → elige un `Proyecto` → `POST copiar-desde-tenant { tenantId, proyectoId }`
   → el service lee ese `Proyecto` + suma horas/costo → crea
   `ProyectoPlataforma` con los campos `origen*` poblados y `fechaCopia = now()`.
3. Después de la copia, **cero** acoplamiento: ni una query de Plataforma
   vuelve a tocar el tenant de origen para ese `ProyectoPlataforma.id`.

## §5 Testing strategy

| AC | Nivel | Qué prueba | Qué fake-ea |
| --- | --- | --- | --- |
| AC1 | unit + e2e | alta manual crea la fila con `origenTenantId: null` | — |
| AC2 | unit + e2e | copia mapea campos + suma horas (`RegistroHoraProyecto`) y costo (`GastoMenor.total`) correctamente | datos de tenant sembrados directo en la BD de test |
| AC3 | e2e | borrar el `Proyecto` original del tenant no cambia la copia ya hecha | — (Postgres real, sin mock) |
| AC4 | e2e | admin solo `.ver` → 403 en mutaciones, 200 en GET | — |
| AC5 | e2e | copiar desde 2 tenants distintos sin sesión previa en ninguno — confirma que la lectura cross-tenant es intencional | — |

## §6 Sequencing & dependencies

| # | Tarea | Depende de | Paralelizable |
| --- | --- | --- | --- |
| 1 | Migración Prisma (T001) | — | no |
| 2 | Repository (T002) | T001 | no |
| 3 | DTOs (T003) | — | sí, con T002 |
| 4 | Service CRUD (T004) | T002, T003 | no |
| 5 | Service copiarDesdeTenant + listados de tenant (T005) | T004 | no |
| 6 | Controller + rutas (T006) | T005 | no |
| 7 | Permisos nuevos (T007) | — | sí, con T001-T006 |
| 8 | Tests unitarios (T008) | T005 | no |
| 9 | e2e (T009) | T006, T007 | no |
| 10 | Frontend listado + páginas (T010) | T006 | no |
| 11 | Frontend modal de copia (T011) | T010 | no |
| 12 | Sidebar (T012) | T007 | sí, con T010-T011 |
| 13 | Cierre (T013) | todas | no |

## §7 Risks & open decisions

- **Migración tier 2** (toca `schema.prisma`) — se avisa explícitamente antes
  de correr `prisma:migrate` (T001), por la constitución del proyecto.
- **Permisos nuevos no llegan a roles existentes sin el seed** — se avisa
  explícitamente el comando `platform-roles:seed` (T007), y se documenta en
  el progress de cierre para que el usuario lo corra en producción tras el
  deploy.
- **Riesgo de alcance ya aceptado en el spec**: v1 es solo catálogo de
  resumen. Si el usuario, al usarlo, pide gestión día a día (hitos/tareas)
  desde Plataforma, hace falta una Fase 2 — ya registrada como *decisión
  diferida* en el spec, no un hallazgo nuevo de este plan.
- **Ninguna migración de datos**: no hay `ProyectoPlataforma` previos que
  migrar (tabla nueva, vacía en producción hasta el primer alta/copia).

## Review Workload Forecast

| Dimensión | Pronóstico | Por qué |
| --- | --- | --- |
| Líneas cambiadas estimadas | ~900-1100 | 1 migración + módulo backend completo (repo/service/dto/controller) + 4 páginas/componentes frontend + tests unit+e2e |
| Archivos/áreas | ~18-22: schema.prisma, 1 migración, 5 backend (`plataforma-proyectos/`), platform-roles-base.ts, 4 frontend (páginas + modal), PlatformSidebar.tsx, router.tsx, tests unit+e2e | |
| Riesgo | Tier 2: 1 tarea (T001, migración). Resto tier 0-1 | Ningún endpoint de auth nuevo — reutiliza guards ya existentes |
| Entrega sugerida | single-pr | Alcance acotado (catálogo de resumen), igual criterio que cada ítem del backlog de Aplicaciones |

## Tasks
<!-- generated by plan on 2027-01-02; IDs are stable, do not renumber -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 |  | Migración Prisma: `ProyectoPlataforma` + `EstadoProyectoPlataforma` | `pnpm --filter ./backend prisma:migrate` aplica limpio; `\d proyectos_plataforma` muestra las columnas del §3, sin FK hacia `tenants`/`proyectos` | — | AC1,AC2 | 2 |
| T002 |  | `plataforma-proyectos.repository.ts` (CRUD + lectura cross-tenant) | `pnpm jest plataforma-proyectos.repository` verde | T001 | AC1,AC2,AC3 | 1 |
| T003 | [P] | DTOs (`dto/`) | `tsc --noEmit` limpio; validación rechaza `nombre` vacío | — | AC1 | 0 |
| T004 |  | `plataforma-proyectos.service.ts` — CRUD | unit: crea/actualiza/elimina/lista/obtiene (404 si no existe) | T002,T003 | AC1 | 1 |
| T005 |  | `service.copiarDesdeTenant` + `listarTenantsDisponibles`/`listarProyectosDeTenant` | unit: mapea campos, suma horas/costo correctamente, 404 si el proyecto no pertenece al tenant | T004 | AC2,AC5 | 1 |
| T006 |  | `plataforma-proyectos.controller.ts` (orden de rutas del §3) | rutas registradas en el orden del §3 (confirmar en el log de arranque de Nest) | T005 | AC1-AC5 | 1 |
| T007 | [P] | Permisos `platform.proyectos.ver`/`.gestionar` + aviso de `platform-roles:seed` | permisos presentes en `platform-roles-base.ts`; comando de seed avisado explícitamente al usuario | — | AC4 | 1 |
| T008 |  | Tests unitarios del service (mapeo de copia, CRUD) | `pnpm jest plataforma-proyectos.service` verde | T005 | AC1,AC2 | 0 |
| T009 |  | e2e (AC1-AC5) | `pnpm --filter ./backend test:e2e` — archivo nuevo verde | T006,T007 | AC1-AC5 | 1 |
| T010 |  | Frontend: `Proyectos.tsx` (listado) + `ProyectoNuevo.tsx`/`ProyectoEditar.tsx`/`ProyectoVer.tsx` | `pnpm exec tsc --noEmit` limpio; verificación manual en navegador: alta manual visible en el listado | T006 | AC1 | 1 |
| T011 |  | Frontend: `CopiarProyectoTenantModal.tsx` + wiring en `Proyectos.tsx` | verificación manual: tenant → proyecto → confirmar → aparece en el listado, sin crash de React | T010 | AC2,AC3,AC5 | 1 |
| T012 | [P] | Entrada en `PlatformSidebar.tsx` gateada por `platform.proyectos.ver` | visible solo con el permiso | T007 | AC4 | 0 |
| T013 |  | Cierre: `pnpm lint` + `pnpm test` + `pnpm test:ui` + `pnpm --filter ./backend test:e2e` (una sola vez, batched) + progress file + decisions.md si aplica | todos los comandos verdes; `02-DOCS/wiki/sdd/progress/proyectos-plataforma.md` escrito | T001-T012 | todas | — |
