---
type: plan
title: Plan — Registro de Aplicaciones y Trazabilidad de Cambios
description: Plan técnico (contratos, modelo de datos, flujos) para el catálogo de aplicaciones propias en Plataforma.
tags: [sdd, plan]
timestamp: 2026-12-31T00:00:00Z
topic: sdd
slug: registro-aplicaciones
status: draft
---

# Plan — Registro de Aplicaciones y Trazabilidad de Cambios

> Spec: [../specs/registro-aplicaciones.md](../specs/registro-aplicaciones.md) · Constitution: [../constitution.md](../constitution.md) · Status: draft (gate `analyze`: PASS tras corrección — aprobado en autopilot)
> Last updated: 2026-12-31

## 0. Global Constraints

- **Espacio:** Plataforma (super-admin), nunca `tenantId` — repositorios usan `PrismaService` directo, jamás `TenantPrismaService` (spec §What it must respect).
- **Guard de cada controller:** `@Public()` + `@UseGuards(PlatformAuthGuard, PlatformPermissionsGuard)`, en ese orden exacto (constitución §Auth de plataforma; gotcha real documentado: si `PlatformPermissionsGuard` corriera global iría antes que `PlatformAuthGuard` y `request.user` llegaría vacío).
- **Permisos exactos:** `platform.aplicaciones.ver` (lectura) y `platform.aplicaciones.gestionar` (alta/edición/borrado de cualquier entidad de este módulo — un solo permiso de escritura, no uno por sub-entidad).
- **Acceso:** solo el rol con `platform.aplicaciones.*` otorgado — en V1 solo Super Admin lo recibe en el seed (spec §Users & context: "ningún otro rol de Plataforma tiene acceso en esta versión").
- **Ningún enum de código para una clasificación de dominio de este módulo.** Todo campo de "tipo"/"clasificación" (stack técnico, tipo de conexión, entorno, tipo de objeto de BD, uso del objeto, tipo de documento, tipo de cambio) es **texto libre** en el modelo de datos — constitución §1.4. El filtro "por tipo" del frontend se puebla con los valores ya existentes en los datos de esa aplicación, nunca con una lista fija en el código.
- **Ningún valor de secreto se persiste.** `AplicacionConexion` guarda únicamente nombres de referencia (ej. nombres de variables de entorno), nunca un valor de credencial — constitución §5.3, spec §Non-goals.
- **Nombre de aplicación único** dentro del catálogo (clarify, suposición tomada).
- **Borrar una aplicación es definitivo** (cascada completa). Borrar una conexión/objeto de base de datos/documento **no** borra su referencia en cambios ya registrados — el nombre tocado se conserva en el historial aunque el elemento original ya no exista (clarify, suposición tomada — mecanismo exacto en §4).
- **Crear/editar una aplicación:** página propia con ruta. Crear/editar una conexión, un objeto de base de datos, un documento, o registrar un cambio: siempre embebido en el detalle de la aplicación (modal o panel inline), nunca con ruta propia — constitución §3.3, spec §What it must respect.
- **Autoría de git:** humana, sin `Co-Authored-By` de IA — constitución §4.3.
- **Antes de tocar código:** la pregunta de rama de este proyecto (`main` cerrado) es obligatoria, incluso en autopilot — no la decide este plan, la decide `implement` al arrancar. Ya respondida: rama nueva (ver `decisions.md`).
- **Disciplina de tests (constitución §2.3, literal):** "se implementa y luego se escriben/corren los tests antes de comitear — no se exige red→green→refactor por tarea (TDD estricto queda fuera de alcance por decisión explícita)". Ninguna tarea de este plan exige escribir un test que falle antes de implementar.

## 1. Context & constraints

- Acceptance criteria que fijan el diseño: spec §Acceptance (listado vacío con contadores en cero; contadores se actualizan al agregar conexión/objeto/documento; filtro por tipo de objeto; registrar cambio aparece al tope del historial con sus vínculos visibles; acceso rechazado sin revelar datos si no es el dueño; nunca se expone el valor de una credencial; marcar inactiva no oculta el detalle; borrar un objeto tocado por un cambio preserva el nombre en el historial; un cambio sin versión se ordena igual por fecha).
- No funcional: sin piso de performance/accesibilidad formal más allá de dark mode — constitución §6-7. Volumen esperado: bajo (un solo usuario, pocas aplicaciones, cientos de filas como mucho) — no hace falta optimizar para escala.
- Reglas de constitución en juego: §1.2 (Controller→Service→Repository), §1.3 (Atomic Design + dark mode), §1.4 (nada de enums de clasificación hardcodeados), §2.2/§2.3/§2.4 (quality bar y disciplina de tests), §3.2 (paginar listados que puedan crecer — el listado de aplicaciones es chico por naturaleza; no aplica a él, pero sí al historial de cambios si llega a crecer mucho — ver riesgo en §7), §3.3 (modal solo para notificaciones/alta rápida), §5.1-5.4 (seguridad), §8 (avisar migraciones/seeds).
- Fuera de alcance que el diseño no debe filtrar: descubrimiento automático de esquemas, health check de conexiones, vínculo app-a-app, alertas de documentación vencida, exportar/importar, filtros sobre el historial, acceso de otros roles.

## 2. Architecture

```text
[ frontend: Aplicaciones.tsx ] --GET /platform/aplicaciones--> [ PlataformaAplicacionesController ]
[ frontend: AplicacionNueva/Editar.tsx ] --POST/PATCH--------->          |
[ frontend: AplicacionDetalle.tsx ]  --GET/POST/PATCH/DELETE-->          v
   (conexiones/objetos/documentos/cambios embebidos,            [ PlataformaAplicacionesService ]
    cada bloque con su propio llamado a la API)                         |
                                                                          v
                                                          [ PlataformaAplicacionesRepository ]
                                                                          |
                                                                          v
                                                                [ PrismaService (sin tenantId) ]
                                                                          |
                                                                          v
                                                                     [ PostgreSQL ]
```

- **`Aplicaciones.tsx`** (internal, frontend) — listado + contadores + badge activa/inactiva. Responsabilidad única: mostrar el catálogo y dar entrada al detalle/alta.
- **`AplicacionDetalle.tsx`** (internal, frontend) — orquesta las 5 secciones (Resumen, Conexiones, Objetos de BD, Documentos, Bitácora) y el modal de alta embebida de cada sub-entidad + el modal de registrar cambio. Responsabilidad única: un lugar que muestra y edita todo lo que pertenece a una aplicación.
- **`PlataformaAplicacionesController`** (internal, backend) — único controller HTTP para las 5 entidades (siguiendo el patrón visto en `platform-admins`, que agrupa sub-recursos relacionados en un mismo módulo); expone rutas anidadas bajo `/platform/aplicaciones` y `/platform/aplicaciones/:id/{conexiones,objetos-bd,documentos,cambios}`.
- **`PlataformaAplicacionesService`** (internal, backend) — lógica de negocio: nombre único, snapshot de nombre al vincular un objeto/conexión a un cambio, validación de pertenencia (toda sub-entidad valida que su `aplicacionId` exista antes de operar).
- **`PlataformaAplicacionesRepository`** (internal, backend) — único punto que toca `PrismaService`.
- **PostgreSQL** (external al módulo, interno al sistema) — igual motor que el resto del proyecto; sin RLS (plataforma no lo usa).

**Decisión arquitectónica que más importa — ningún enum de clasificación propio del módulo.** Todo "tipo" (stack, tipo de conexión, entorno, tipo de objeto de BD, uso, tipo de documento, tipo de cambio) es una columna `String` en vez de un enum de Prisma/TypeScript. Elegido por constitución §1.4, reforzada explícitamente por el usuario durante `constitution`: este módulo existe para catalogar la variedad real de proyectos del usuario, y un enum fijo (ej. `TABLA | VISTA | SP | FUNCION`) ya asume un mundo de bases de datos relacionales clásicas — un motor NoSQL o un tipo de objeto que no se previó quedaría sin poder registrarse. El costo es que el filtro "por tipo" del frontend no puede ofrecer una lista fija: se puebla en runtime con los valores distintos ya cargados para esa aplicación (`SELECT DISTINCT`). Alternativa considerada y descartada: enum con un valor `OTRO` de escape — se descarta porque sigue imponiendo una taxonomía que no es la decisión del usuario, exactamente lo que se pidió evitar.

## 3. Interfaces & contracts

```text
AplicacionesService.crear(datos: {nombre, descripcion?, repositorioUrl?, stackTecnico?}) -> Aplicacion | NombreDuplicado
  - invariant: nombre único (case-sensitive, igual criterio que el resto del catálogo de nombres del sistema)
  - postcondition: activo = true por defecto

AplicacionesService.listar() -> Aplicacion[] con contadores (nConexiones, nObjetosBd, fechaUltimoCambio)
  - no pagina (volumen bajo, ver §1) — devuelve todas

AplicacionesService.marcarActiva(id, activo: boolean) -> Aplicacion | NoEncontrada
  - postcondition: no afecta ningún dato del catálogo ni del historial de esa aplicación

AplicacionesService.borrar(id) -> void | NoEncontrada
  - invariant: cascada completa (conexiones, objetos, documentos, cambios y sus vínculos desaparecen con la aplicación)
  - precondition: ninguna — es definitivo, sin soft-delete (spec: "borrar una aplicación completa sí es definitivo")

ConexionesService.crear(aplicacionId, datos: {nombre, tipo, entorno, host?, variablesEntorno[], notas?}) -> AplicacionConexion | AplicacionNoEncontrada
ObjetosBdService.crear(aplicacionId, datos: {nombre, tipo, uso, esquema?, descripcion?}) -> AplicacionObjetoBd | AplicacionNoEncontrada
DocumentosService.crear(aplicacionId, datos: {titulo, tipo, url, notas?}) -> AplicacionDocumento | AplicacionNoEncontrada
  - las tres anteriores: edición y borrado con la misma forma (actualizar(id, datosParciales), borrar(id))
  - invariant: borrar una de estas NO borra las filas de vínculo en cambios que ya la referenciaban (ver §4)

CambiosService.registrar(aplicacionId, datos: {version?, tipo, resumen, detalle?, notasRollback?, objetosBdIds[], conexionesIds[]}) -> AplicacionCambio | AplicacionNoEncontrada
  - invariant: al vincular un objeto/conexión, se copia su nombre actual dentro de la fila de vínculo (snapshot) — ver §4
  - postcondition: aparece primero en el historial (orden por fecha de creación, nunca por `version`)

AplicacionesController.verificarAcceso() -> ok | 403 (sin cuerpo que revele datos del catálogo)
  - aplica a TODA operación de este módulo vía PlatformPermissionsGuard, no es una operación propia

CambiosService.listarHistorial(aplicacionId, query: ListadoQueryDto) -> PaginaResultado<AplicacionCambio>
  - invariant: paginado desde el día uno — constitución §3.2, nunca findMany() sin paginar
  - no contradice "cronológico simple sin filtro" de la spec (clarify): paginar no es filtrar,
    el orden sigue siendo siempre por fecha, sin ningún parámetro de búsqueda/filtro expuesto
```

Nota sobre `registrar(...)`: `objetosBdIds[]`/`conexionesIds[]` pueden llegar como arrays
vacíos — un cambio válido puede no tocar ningún objeto ni conexión (spec §Behaviour).

## 4. Data model & flow

**Entities**

- **Aplicacion** — `id`, `nombre` (único), `descripcion?`, `repositorioUrl?`, `stackTecnico?` (texto libre), `activo` (default true), `createdAt`, `updatedAt`. Relación 1:N con las cuatro entidades siguientes (cascade al borrar).
- **AplicacionConexion** — pertenece a `Aplicacion`; `nombre`, `tipo` (texto libre), `entorno` (texto libre), `host?`, `variablesEntorno` (lista de nombres, nunca valores), `notas?`, `activo`.
- **AplicacionObjetoBd** — pertenece a `Aplicacion`; `nombre`, `tipo` (texto libre), `uso` (texto libre), `esquema?`, `descripcion?`.
- **AplicacionDocumento** — pertenece a `Aplicacion`; `titulo`, `tipo` (texto libre), `url`, `notas?`.
- **AplicacionCambio** — pertenece a `Aplicacion`; `version?`, `tipo` (texto libre), `resumen`, `detalle?`, `notasRollback?`, `createdAt` (es la clave de orden del historial, nunca `version`).
- **AplicacionCambioObjetoBd** (tabla de vínculo) — `cambioId` (cascade con el cambio), `objetoBdId?` (nullable; si el objeto se borra, queda null), **`nombreObjetoSnapshot`** (copia del nombre al momento de vincular — esto es lo que el historial siempre muestra, independiente de si `objetoBdId` sigue vivo).
- **AplicacionCambioConexion** (tabla de vínculo) — mismo mecanismo: `cambioId`, `conexionId?` (nullable), **`nombreConexionSnapshot`**.

El snapshot de nombre es el mecanismo exacto que resuelve "borrar un objeto no borra su referencia histórica" (spec, clarify): la fila de vínculo sigue existiendo y mostrando el nombre guardado, aunque la fila original ya no esté — mismo principio que una línea de factura fija el precio del momento aunque el precio de lista cambie después.

**Primary flow** (`registrar un cambio que toca un objeto de base de datos`)

1. El usuario, con el detalle de la aplicación abierto, abre el formulario de "Registrar cambio" y selecciona un objeto de base de datos ya cargado.
2. El service de cambios crea el `AplicacionCambio` y, por cada objeto/conexión seleccionado, crea su fila de vínculo copiando el nombre actual de ese objeto/conexión dentro de la fila de vínculo.
3. El historial de la aplicación se vuelve a consultar y el cambio nuevo aparece primero (orden por fecha).
4. Si después se borra ese objeto de base de datos, la fila de vínculo permanece (con `objetoBdId = null` pero `nombreObjetoSnapshot` intacto) y el historial lo sigue mostrando igual.

- Consistency boundaries: alta del cambio + sus vínculos es una sola operación transaccional (todo o nada) — si falla un vínculo, no queda un cambio huérfano sin lo que tocó.
- Migration impact: migración nueva, 7 tablas nuevas (`Aplicacion` + 4 hijas directas + 2 tablas de unión), ninguna destructiva (todo aditivo, no toca ninguna tabla existente). Se avisa explícitamente al usuario antes de aplicarla, por constitución §3.6, junto con el comando de seed de permisos nuevo (constitución §3.7).

## 5. Testing strategy

| Acceptance criterion | Level | Asserts | Fakes / mocks |
| --- | --- | --- | --- |
| Alta de la primera aplicación aparece con contadores en cero | unit (service) | contadores calculados en 0 sin filas relacionadas | repositorio mockeado |
| Contadores reflejan altas de conexión/objeto/documento | unit (service) + integración (repo) | el cálculo de contadores cuenta las filas reales | integración usa Postgres real |
| Filtro por tipo de objeto de BD | unit (lógica de agrupar valores distintos) | devuelve solo los valores que existen, sin lista fija | — |
| Registrar cambio con vínculos aparece primero con nombres visibles | integración (service + repo reales) | el snapshot de nombre queda guardado en la fila de vínculo | Postgres real, sin mock del repo |
| Borrar un objeto tocado por un cambio preserva el nombre en el historial | integración | tras el borrado, el historial sigue devolviendo el nombre vía snapshot | Postgres real — este es el criterio más importante de probar con datos reales, no con mocks, porque depende del comportamiento real de `onDelete: SetNull` |
| Acceso rechazado sin el permiso, sin revelar datos | e2e (HTTP real contra el guard) | 403/401 sin cuerpo con datos del catálogo | Postgres real + JWT de plataforma real sin el permiso |
| Nunca se expone el valor de una credencial | unit (DTO/serialización) | el shape de salida no tiene ningún campo de valor de secreto, solo nombres | — |
| Marcar inactiva no oculta el detalle | unit (service) | el detalle se sigue pudiendo leer tras `activo=false` | repositorio mockeado |

- La línea de e2e es el guard de permisos y el mecanismo de borrado-preserva-nombre — ambos dependen de comportamiento real de Postgres/Nest, no de lógica que un mock pueda simular fielmente.
- Lo que DEBE ser una dependencia real (no mockeada) para que la prueba signifique algo: la base de datos en las pruebas de borrado-preserva-nombre (el comportamiento de `onDelete: SetNull` es del motor, no de la aplicación) y el guard de permisos en la prueba de acceso (es la pieza de seguridad real del sistema).

## 6. Sequencing & dependencies

1. Modelo Prisma (7 tablas) + migración — depende de: ninguno — serial (todo lo demás depende de esto).
2. Repositorio (`PlataformaAplicacionesRepository`, un método por operación de §3) — depende de: #1 — serial.
3. Service (lógica de nombre único, contadores, snapshot de nombre, marcarActiva) — depende de: #2 — serial.
4. Controller + permisos nuevos (`platform.aplicaciones.ver/.gestionar`) + registro en `app.module.ts` + seed de permisos — depende de: #3 — serial.
5. Tests unitarios de service + integración de repo (con Postgres real para el mecanismo de snapshot) — depende de: #3, #4 — parcialmente paralelizable con #6 (frontend) porque no comparten archivos.
6. Frontend: `Aplicaciones.tsx` (listado) — depende de: #4 — parallelizable con #5.
7. Frontend: `AplicacionNueva.tsx`/`AplicacionEditar.tsx` (páginas propias) — depende de: #4 — parallelizable con #5, #6.
8. Frontend: `AplicacionDetalle.tsx` con sus 5 secciones + modales embebidos de conexión/objeto/documento/cambio — depende de: #4, y de que el contrato de #6/#7 ya esté estable (mismos componentes compartidos) — serial respecto a #6/#7.
9. Entrada en `PlatformSidebar.tsx` gateada por `platform.aplicaciones.ver` — depende de: #6 — trivial, al final.
10. e2e de guard de permisos — depende de: #4 — puede correr en paralelo con el resto del frontend.

- Candidatos a paralelizar: #5 y #6/#7 (no comparten archivos: backend vs. frontend).
- Restricción dura: #8 no puede empezar en serio hasta que el contrato HTTP de #4 esté fijo, porque las 5 secciones del detalle llaman directamente a esos endpoints.

## 7. Risks & open decisions

**Risks**

| Risk | Trigger | Impact | Mitigation / spike to retire it |
| --- | --- | --- | --- |
| El historial de cambios crece sin límite con los años y el listado deja de ser liviano | uso sostenido por meses/años | viola constitución §3.2 (paginar listados que crecen sin límite) | **Mitigado en §3/§Tasks** (hallazgo F2 de `analyze`): `CambiosService.listarHistorial` y `GET /platform/aplicaciones/:id/cambios` (T006) son paginados con `ListadoQueryDto`/`PaginaResultado<T>` desde el día uno — paginar no es lo mismo que filtrar, no contradice la decisión de clarify |
| El filtro "por tipo" sin enum fijo produce valores casi-duplicados por error de tipeo (ej. "Tabla" vs "tabla" vs "TABLA") | el usuario escribe el tipo a mano cada vez | el filtro se fragmenta en varios valores que en realidad son el mismo | normalizar a minúsculas/sin acentos solo para el agrupado del filtro (no para lo que se muestra), mismo patrón ya usado en `normalizarEncabezado` del importador de Clientes de esta misma sesión |
| El mecanismo de snapshot de nombre se implementa solo con la FK y se olvida la copia del nombre | descuido durante `implement` | el criterio de aceptación más importante (preservar nombre tras borrado) queda roto en silencio hasta que alguien borra algo | cubierto explícitamente como caso de prueba de integración en §5, con Postgres real — no se acepta como "hecho" sin ese test corriendo en verde |
| Permiso nuevo no llega a producción porque se olvida correr el seed | despliegue sin correr `platform-roles:seed` | el dueño de la plataforma no puede ver su propio catálogo recién desplegado | constitución §3.7: avisar explícitamente el comando exacto al cerrar la implementación |

**Open decisions**

- Ninguna sigue genuinamente abierta para `tasks`/`implement` — las 5 preguntas de `clarify` ya se resolvieron y quedaron como supuestos documentados en el spec; este plan no introdujo una pregunta nueva sin resolver.

## Tasks
<!-- generated by tasks on 2026-12-31; IDs are stable, do not renumber -->

Nota: el repo no tiene aún reglas de `risk.raise` en `.rsc/sello-config.json` (gap ya
señalado en `REVIEW.md`), así que `npx @ericrisco/rsc risk <paths>` devuelve tier 1 para
toda ruta de este módulo, incluida la migración de esquema — se usa tal cual lo reporta
la herramienta, sin inflar a tier 2 por juicio propio.

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 | | Migración Prisma: 7 tablas (`Aplicacion`, `AplicacionConexion`, `AplicacionObjetoBd`, `AplicacionDocumento`, `AplicacionCambio`, `AplicacionCambioObjetoBd`, `AplicacionCambioConexion`), todo aditivo | `pnpm --filter ./backend prisma:migrate` aplica limpio; `\d aplicacion_cambio_objeto_bd` muestra `objeto_bd_id` nullable + `nombre_objeto_snapshot` | — | AC1 | 1 |
| T002 | | `PlataformaAplicacionesRepository`: un método por operación de plan §3 | compila; `pnpm --filter ./backend build` sin errores nuevos | T001 | AC1 | 1 |
| T003 | | Implementar `PlataformaAplicacionesService` completo (nombre único, contadores, `marcarActiva`, borrado cascada, `listarHistorial` paginado) y escribir/correr sus tests unitarios antes de comitear — constitución §2.3: no se exige que el test exista y falle antes de implementar | `pnpm jest src/plataforma-aplicaciones/plataforma-aplicaciones.service.spec.ts` verde; nombre duplicado rechazado; contadores en 0 sin filas; `marcarActiva` no oculta datos | T002 | AC1, AC7 | 1 |
| T004 | *(fusionada en T003 — ver `analysis/registro-aplicaciones.md` F1: dos tareas separadas test-que-falla / implementación imponían TDD estricto, que la constitución §2.3 excluye explícitamente)* | | | | | |
| T005 | [P] | Agregar permisos `platform.aplicaciones.ver`/`.gestionar` a `platform-roles-base.ts` + `scripts/seed-platform-roles.ts` | `pnpm --filter ./backend platform-roles:seed` corre limpio contra una BD de prueba; permisos visibles en `PlatformRolePermission` | — | AC5 | 1 |
| T006 | | `PlataformaAplicacionesController` (rutas de plan §2/§3, incluida `GET /platform/aplicaciones/:id/cambios` paginada con `ListadoQueryDto`) + registro en `app.module.ts`, usando T003 y T005 | servidor levanta (`pnpm --filter ./backend start:dev`) sin error de módulo; `GET /platform/aplicaciones` sin token → 401; `GET /platform/aplicaciones/:id/cambios?pagina=1&limite=20` devuelve `PaginaResultado<AplicacionCambio>` | T003, T005 | AC5 | 1 |
| T007 | | Test de integración (Postgres real): borrar un objeto de BD tocado por un cambio conserva el nombre en el historial | `pnpm --filter ./backend test:e2e -- aplicaciones` verde en ese caso puntual | T006 | AC8 | 1 |
| T008 | | Test e2e: acceso sin `platform.aplicaciones.ver` se rechaza sin revelar datos | `pnpm --filter ./backend test:e2e -- aplicaciones` verde; respuesta 403 sin cuerpo con datos del catálogo | T006 | AC5 | 1 |
| T009 | [P] | `frontend/src/pages/plataforma/Aplicaciones.tsx`: listado + contadores + badge activa/inactiva | `pnpm test:ui -- Aplicaciones` verde; recorrido visual manual contra el mockup aprobado | T006 | AC1, AC2, AC7 | 1 |
| T010 | [P] | `AplicacionNueva.tsx` / `AplicacionEditar.tsx` como páginas propias (constitución §3.3) | `pnpm test:ui -- AplicacionNueva` verde; alta real crea una fila visible en el listado | T006 | AC1 | 1 |
| T011 | | `AplicacionDetalle.tsx`: 5 secciones (Resumen/conexiones por entorno, Conexiones, Objetos de BD filtrable, Documentos, Bitácora paginada) + alta/edición embebida de conexión/objeto/documento | `pnpm test:ui -- AplicacionDetalle` verde; filtro por tipo muestra solo los valores distintos ya cargados; ninguna vista muestra el valor de una credencial; la bitácora pagina en vez de traer todo el historial de una vez | T009, T010 | AC2, AC3, AC6, AC9 | 1 |
| T012 | | Modal "Registrar cambio" embebido en el detalle, con selección de conexiones/objetos tocados | alta real de un cambio aparece al tope del historial con sus vínculos visibles; un cambio sin versión se ordena igual por fecha | T011 | AC4, AC9 | 1 |
| T013 | | Entrada en `PlatformSidebar.tsx` gateada por `platform.aplicaciones.ver` | recorrido visual: el ítem solo aparece con el permiso otorgado | T009 | AC5 | 1 |
| T014 | | Todos los done-checks pasan + verify.sh | `pnpm lint && pnpm test && pnpm test:ui && pnpm --filter ./backend test:e2e` todos verdes | T001-T003,T005-T013 | todos los AC | — |

**T003 — Interfaces**
- Consumes: `PlataformaAplicacionesRepository` (T002) — un método por operación de plan §3, incluido `listarHistorial(aplicacionId, query) -> PaginaResultado<AplicacionCambio>`.
- Produces: `crear(datos) -> Aplicacion | NombreDuplicado`; `listar() -> Aplicacion[]` con `{nConexiones, nObjetosBd, fechaUltimoCambio}` calculados; `marcarActiva(id, activo) -> Aplicacion | NoEncontrada`; `borrar(id) -> void | NoEncontrada` (cascada completa, sin soft-delete).

**T006 — Interfaces**
- Consumes: `PlataformaAplicacionesService` (T003) + permisos `platform.aplicaciones.ver`/`.gestionar` (T005).
- Produces: `@Public() + @UseGuards(PlatformAuthGuard, PlatformPermissionsGuard)` en ese orden exacto en cada endpoint; rutas bajo `/platform/aplicaciones` y `/platform/aplicaciones/:id/{conexiones,objetos-bd,documentos,cambios}` (plan §2); `/cambios` acepta `ListadoQueryDto` y devuelve `PaginaResultado<AplicacionCambio>` (constitución §3.2).

**T009 — Interfaces**
- Consumes: `GET /platform/aplicaciones` (T006) → `{id, nombre, activo, nConexiones, nObjetosBd, fechaUltimoCambio}[]`.

**T011 — Interfaces**
- Consumes: `GET/POST/PATCH/DELETE /platform/aplicaciones/:id/{conexiones,objetos-bd,documentos}` (T006); valores de `tipo`/`uso`/`entorno` llegan como texto libre — el filtro se puebla con `DISTINCT` sobre lo ya cargado, nunca con una lista fija en el componente. `GET /platform/aplicaciones/:id/cambios` (T006) es paginado (`ListadoQueryDto`/`PaginaResultado<T>`) — la sección Bitácora pide página a página, nunca todo el historial de una sola vez.

**T012 — Interfaces**
- Consumes: `POST /platform/aplicaciones/:id/cambios` (T006) con `{version?, tipo, resumen, detalle?, notasRollback?, objetosBdIds[], conexionesIds[]}` (los dos arrays pueden llegar vacíos) → `AplicacionCambio` con sus vínculos ya resueltos (incluye el nombre snapshot).

## Review Workload Forecast

| Dimension | Forecast | Why |
| --- | --- | --- |
| Estimated changed lines | ~900-1300 | 7 tablas + repo/service/controller/permisos (backend, ~500-650) + 4 páginas + componentes embebidos (frontend, ~400-650) |
| Files / areas | ~16-20: 1 migración, 4 archivos backend del módulo nuevo, 2 archivos de permisos/seed, 4 páginas frontend nuevas, 1 archivo de sidebar, 3-4 archivos de test | backend (plataforma-aplicaciones), permisos de plataforma, frontend (pages/plataforma), tests unitarios + integración + e2e |
| Risk | tier máximo 1 (13/13 tareas vivas — T004 quedó fusionada en T003 durante `analyze`); 0 tareas tier 2 | módulo íntegramente Plataforma/super-admin, sin RLS ni `tenantId` en juego; sin reglas de `risk.raise` configuradas para migraciones en este repo (gap ya señalado en `REVIEW.md`) |
| Suggested delivery | `ask-on-risk` (config default) — probablemente se divide en 2 PRs: backend (T001-T003, T005-T008) y frontend (T009-T013), dado que ~900-1300 líneas supera el `line_budget` de 400 de `config.yaml` | evita un PR único difícil de revisar; cada mitad es verificable por separado contra sus propios criterios de aceptación |
