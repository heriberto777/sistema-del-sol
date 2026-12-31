---
type: constitution
title: sistema-del-sol — Constitution
description: Ratificada — principios numerados y testables, Definition of Done y bitácora de enmiendas.
tags: [sdd, constitution]
timestamp: 2026-12-31T00:00:00Z
topic: sdd
status: ratified
version: v1.0.0
---

# sistema-del-sol — Constitution

SaaS multi-tenant de facturación para República Dominicana (NCF/ITBIS), con inventario,
precios, compras, contabilidad de partida doble, nómina y POS, extensible vía plugins.
Backend NestJS + Prisma + PostgreSQL, frontend React + Vite + TailwindCSS, workspace
pnpm (`backend`, `frontend`, `plugins/*`).

La fuente detallada de cada convención vive en `CLAUDE.md` (raíz, propiedad de `harness`,
tier 2 en `rsc risk`) y `docs/ARCHITECTURE.md`/`docs/DATABASE.md`/`docs/SISTEMA.md`. Esta
constitución ratifica los principios no negociables y enlaza el mecanismo — no los duplica.

## 1. Stack canon

1.1. Backend: NestJS + Prisma + PostgreSQL (Node 20+). Frontend: React + Vite + TailwindCSS.
Workspace pnpm (`backend`, `frontend`, `plugins/*`). Ningún módulo nuevo introduce un
framework, ORM o gestor de paquetes distinto sin pasar primero por una enmienda de esta
constitución. *Enforced by:* `pnpm-workspace.yaml`, `package.json` de cada paquete.
Este punto fija el stack de **este repo** (Sistema del Sol) — no fija el stack de
entidades de catálogo que el propio sistema vaya a modelar (ver 1.4).

1.4. Un campo que representa una clasificación abierta del mundo real — el stack técnico
de una aplicación registrada, el tipo de una conexión externa, el motor de base de datos
de un sistema de terceros — se modela como texto libre o catálogo editable por el
usuario, nunca como enum cerrado de código, salvo que el dominio imponga un conjunto
verdaderamente fijo y estable (ej. `TipoComprobanteFiscal` de la DGII, que es ley, no
preferencia). Ningún módulo nuevo hardcodea una lista de stacks/proveedores soportados
cuando el propósito del módulo es precisamente catalogar la variedad real del usuario
(ej. el Registro de Aplicaciones documenta apps en NestJS, .NET, Python, con PostgreSQL,
SqlServer, Oracle, lo que el usuario use — el campo stack/motor de BD es texto libre,
nunca un enum de opciones predefinidas).

1.2. Todo módulo backend nuevo sigue el patrón `Controller → Service → Repository`
(`dto/`, `<modulo>.repository.ts`, `.service.ts`, `.controller.ts`, `.module.ts`,
registrado en `app.module.ts`). Solo el repositorio toca `TenantPrismaService`/
`PrismaService`/`AppPrismaService` — la lógica de negocio vive en el `*.service.ts`.
*Enforced by:* `CLAUDE.md` → "Convenciones de código"; ejemplo de referencia
`backend/src/facturacion/`.

1.3. Frontend sigue Atomic Design (`frontend/src/components/{atoms,molecules,organisms,
templates}`); páginas en `frontend/src/pages/`, rutas en `frontend/src/router.tsx`. Tema
claro/oscuro vía clase `dark` de Tailwind — todo componente nuevo lleva clases `dark:*`.
*Enforced by:* `frontend/tailwind.config.*` (paleta `sol`), `ThemeContext`.

## 2. Quality bar

2.1. Todo código nuevo o modificado pasa `eslint` sin errores ni warnings nuevos
(`pnpm lint`, backend y frontend). *Enforced by:* `eslint.config.*` de cada paquete.

2.2. `tsc` no introduce errores de tipos **nuevos**. El repo no está 100% limpio
históricamente (baseline conocido de errores preexistentes, ~134 en frontend a la fecha
de esta ratificación) — una tarea se mide contra ese baseline, nunca contra cero absoluto,
y nunca lo empeora. *Enforced by:* `pnpm --filter ./backend build` / `pnpm --filter
./frontend build` (`tsc -b`), comparado contra el baseline antes del cambio.

2.3. Disciplina de tests: se implementa y luego se escriben/corren los tests antes de
comitear — no se exige red→green→refactor por tarea (TDD estricto queda fuera de alcance
por decisión explícita, ratificada en esta fase). Toda la suite del paquete tocado corre
una sola vez al cerrar el lote de cambios, no test por test. *Decidido explícitamente al
ratificar esta constitución.*

2.4. No se persigue cobertura de línea pareja: controllers/repositorios delgados aportan
poco unit-testeados aislados. **Unitarios** (`src/**/*.spec.ts`, mockeando repos/event
bus) cubren lógica de negocio real (cálculos, invariantes, transiciones de estado,
guards). **e2e** (`backend/test/*.e2e-spec.ts`, Postgres real) cubren el camino HTTP
completo y, en particular, **aislamiento real entre tenants** — cualquier módulo nuevo
con su propio "buscarPorId" suma un caso de aislamiento aquí. *Enforced by:* `CLAUDE.md`
→ "Tests"; comandos `pnpm test`, `pnpm --filter ./backend test:e2e`, `pnpm test:ui`.

## 3. Conventions

3.1. Nombres en español, alineados al dominio (tablas, DTOs, variables, mensajes de
error al usuario). *Enforced by:* convención histórica del repo, sin excepción.

3.2. Listados que pueden crecer sin límite siguen el contrato `ListadoQueryDto`/
`PaginaResultado<T>` — nunca `findMany()` sin paginar. *Enforced by:*
`backend/src/common/dto/listado-query.dto.ts`, `backend/src/common/types/
pagina-resultado.ts`.

3.3. Crear/Editar/Ver de cualquier entidad va en una página con ruta propia, nunca en un
modal. Excepciones explícitas: confirmaciones sin formulario (`ConfirmModal`), alta
rápida embebida dentro de otro formulario en curso, mensajería, previsualizar-antes-de-
confirmar sin campos editables, y un asistente que arma un borrador para otro formulario.
*Enforced by:* `CLAUDE.md` → "Modal solo para gestionar notificaciones"; gotcha de
invalidar queries en el mismo tick que un toggle `editando` documentado en
`ARCHITECTURE.md`.

3.4. Nunca `confirm()`/`alert()` nativo del navegador — siempre el componente `Modal`/
`ConfirmModal` propio, ni para confirmaciones de una línea.

3.5. Todo `onError` de una `mutation` usa el helper compartido `mensajeErrorApi`
(`frontend/src/lib/mensaje-error-api.ts`), nunca un texto fijo adivinado ni una función
duplicada inline.

3.6. Todo cambio que toque `schema.prisma` o genere una migración se avisa explícita y
claramente al humano en la respuesta — nunca se desliza en silencio dentro de un cambio
más grande.

3.7. Al agregar un módulo/permiso/plantilla nuevo que requiera un script de backfill o
seed en producción (`planes:seed`, `permisos:backfill`, `platform-roles:seed`, etc.), se
avisa explícitamente qué comando correr — nunca se asume que el entorno de producción se
actualiza solo.

## 4. Branching & shipping

4.1. La rama por defecto (`main`) está cerrada a trabajo directo — todo cambio de código
llega vía pull request. Antes de **cada** cambio de código se pregunta explícitamente:
¿esta rama, una rama nueva, o desbloquear `main`? Nunca se elige en silencio.
*Enforced by:* gobernanza rsc de este proyecto (`--workflow branches`); confirmado por
convención repetida en esta sesión (`AskUserQuestion` antes de cada feature nueva).

4.2. Mensajes de commit y PR en español, estilo `tipo(ámbito): resumen` (`feat`, `fix`,
`chore`, visto en el historial real: `feat(clientes): ...`, `fix(facturacion): ...`).
Nunca se commitea sin pedido explícito del usuario. Nunca se usa `--no-verify` ni se
saltan hooks sin pedido explícito.

4.3. La autoría de git es siempre la de la persona responsable (Heriberto Gonzalez,
configurado en git). Ningún commit ni PR lleva `Co-Authored-By` de una IA ni pie de
"generated with" — principio fijo de ASDD, exigido en la fase `ship`.

4.4. Toda decisión significativa (de diseño, de alcance, de arquitectura) se registra en
`02-DOCS/wiki/sdd/decisions.md` con fecha, opciones consideradas y el porqué.

## 5. Security & privacy floor

5.1. Multi-tenancy en dos capas: aplicación (`TenantPrismaService`, inyecta `tenantId`
automáticamente en los modelos de `TENANT_SCOPED_MODELS`) y base de datos (RLS vía
`AppPrismaService` con el rol restringido `sol_app`, defensa en profundidad). Un
repositorio nuevo que reciba un id de tabla "hija" sin `tenantId` propio (`stock`,
`precios`, `linea_factura`, etc.) directo del cliente resuelve primero el padre vía
`TenantPrismaService` (404 si no pertenece) antes de tocar la hija. *Enforced by:*
`docs/ARCHITECTURE.md`, `InventarioService.validarPertenencia` como referencia.

5.2. El backend es la única autoridad real de permisos (`@Permissions('modulo.accion')`
+ `PermissionsGuard` para tenants, `@PlatformPermissions('platform.recurso.accion')` +
`PlatformPermissionsGuard` para plataforma). El filtrado de sidebar/botones en frontend
es 100% UX, nunca seguridad.

5.3. Ningún secreto se commitea ni se expone en claro. Secretos de configuración de
plataforma se cifran con AES-256-GCM (`crypto` nativo) y nunca se devuelven en claro por
`GET` (solo `{campo}Configurado: boolean`). Un registro que necesite referenciar
credenciales externas (ej. variables de entorno de una conexión) guarda **solo el
nombre** de la variable, nunca el valor.

5.4. Auth de plataforma (super admin) y de tenant son sistemas separados sin puntos de
cruce (`PlatformAuthGuard`/`PLATFORM_JWT_SECRET` vs. `JwtAuthGuard`/`JWT_SECRET`).

## 6. UX / accessibility floor

6.1. Todo componente visual nuevo soporta modo claro y oscuro (clases `dark:*` de
Tailwind) — no hay piso formal de accesibilidad (WCAG u otro) más allá de este punto;
no se inventa un estándar que el proyecto no sigue todavía hoy.

## 7. Performance budgets

7.1. No hay presupuestos de performance formalizados hoy (tiempo de respuesta, tamaño de
bundle). Si una tarea de ASDD identifica un riesgo de performance real (ej. un endpoint
sin paginar, un N+1 evidente), lo señala como hallazgo de revisión — no se bloquea contra
un número que el proyecto no ha definido.

## 8. Knowledge & decisions

8.1. Cada decisión significativa de una fase ASDD se registra en
`02-DOCS/wiki/sdd/decisions.md`. El árbol `02-DOCS/wiki/sdd/` es el único lugar de
artefactos SDD (specs, plans, analysis, progress, verifications, reviews) — nunca se
crea un `openspec/` paralelo.

8.2. Documentación de arquitectura de fondo (`docs/ARCHITECTURE.md`, `docs/DATABASE.md`,
`docs/API.md`, `docs/SISTEMA.md`, `docs/GUIA_PLUGINS.md`) se actualiza cuando un cambio
introduce una decisión no obvia o un patrón reusable para el siguiente módulo — no se
deja solo en la memoria del agente.

## Definition of Done (la barra que `verify` corre)

- [ ] `pnpm lint` limpio (backend y frontend) en los archivos tocados.
- [ ] `tsc -b` sin errores nuevos respecto al baseline medido antes del cambio.
- [ ] Suite de tests del/los paquete(s) tocado(s) en verde, corrida una sola vez al
      cerrar el lote (`pnpm test`, `pnpm test:ui`, y `pnpm --filter ./backend test:e2e`
      cuando el cambio toca aislamiento entre tenants o un webhook público).
- [ ] Si el cambio toca `schema.prisma` o genera una migración: avisado explícitamente,
      con los comandos de backfill/seed necesarios en producción.
- [ ] Si el cambio es una entidad nueva con permisos nuevos: agregado a
      `PERMISOS_BASE`/`PERMISOS_PLATAFORMA_BASE` según corresponda, con el script de
      seed/backfill correspondiente nombrado explícitamente.
- [ ] QA funcional mínima contra el camino feliz (vía API real o navegador) antes de
      marcar una tarea como evidenciada — "lo escribí" no es evidencia, "lo corrí y esto
      devolvió" sí.
- [ ] Decisión(es) relevante(s) de la tarea registradas en
      `02-DOCS/wiki/sdd/decisions.md`.
- [ ] Ninguna rama ni commit sin que el usuario haya confirmado explícitamente rama
      actual / rama nueva / desbloquear `main`.

## Amendment log (append-only)

| Date | Version | Change | Why |
|------|---------|--------|-----|
| 2026-11-24 | draft | Draft generado por `rsc onboard`. | El piso de SDD necesita una constitución; la ratificación es de la fase `constitution`. |
| 2026-12-31 | v1.0.0 | Ratificada con 8 secciones de principios numerados + Definition of Done. TDD estricto descartado explícitamente (principio 2.3) en favor del patrón ya usado en el repo (implementar, luego testear antes de comitear). Nit cap de `REVIEW.md` fijado en 3. Principio 1.4 agregado: ningún módulo hardcodea un enum cerrado de stack/proveedor cuando el propósito es catalogar la variedad real del usuario (aplica al futuro Registro de Aplicaciones, no al propio stack de este repo). | Primera ratificación real antes del primer feature ASDD (Registro de Aplicaciones y Trazabilidad de Cambios); todas las decisiones tomadas con el usuario vía `AskUserQuestion`, incluida la aclaración de alcance del principio 1.4. |
