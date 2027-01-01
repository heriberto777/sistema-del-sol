---
slug: aplicaciones-documentacion-vencida
status: approved
branch: feature/aplicaciones-mejoras
timestamp: 2027-01-01T00:00:00Z
type: plan
---

# Plan — Alertas de documentación vencida (Registro de Aplicaciones)

## §0 Global Constraints

Valores y reglas que **toda** tarea de este plan debe respetar tal cual, verbatim —
ningún implementador (ni humano ni subagente aislado) las redescubre por su cuenta:

- **Sin migración Prisma.** No se agrega ningún campo a `AplicacionDocumento` ni a
  ningún otro modelo. El estado "posiblemente desactualizado" es 100% derivado,
  calculado en cada respuesta — nunca persistido.
- **Constantes fijas** (en `documento-desactualizado.util.ts`):
  `MESES_DOCUMENTO_DESACTUALIZADO = 6`, `CAMBIOS_MINIMOS_DOCUMENTO_DESACTUALIZADO = 3`.
- **Condición exacta (AND, no OR):** un documento se marca cuando, a la vez, (a) pasaron
  `MESES_DOCUMENTO_DESACTUALIZADO` meses o más desde su `updatedAt`, Y (b) existen
  `CAMBIOS_MINIMOS_DOCUMENTO_DESACTUALIZADO` o más `AplicacionCambio` de esa misma
  aplicación con `createdAt > documento.updatedAt`.
- **"Actividad" = cualquier `AplicacionCambio` de la aplicación**, sin filtrar por
  `tipo` y sin vínculo explícito cambio↔documento (no existe esa relación en el modelo;
  agregarla está fuera de alcance — ver spec, Non-goals).
- **Solo se calcula en `GET /platform/aplicaciones/:id`** (vía
  `PlataformaAplicacionesService.obtenerAplicacion`). **Nunca** en
  `listarAplicaciones`/`GET /platform/aplicaciones` (paginado) — esa ruta no cambia de
  forma (AC6).
- **La respuesta final no expone los `cambios` crudos usados para el cálculo** — el
  service los usa internamente y los descarta; la única huella visible es el campo
  derivado `posiblementeDesactualizado: boolean` en cada elemento de `documentos[]`.
- **Ningún permiso nuevo, ningún comando de backfill.** Reutiliza
  `platform.aplicaciones.ver` (ya existente, ya gatea `GET /platform/aplicaciones/:id`).
- **Función pura, sin DI de Nest**, mismo patrón arquitectónico que
  `cascada-vinculos.util.ts` (ítem 2) y `conexion-healthcheck.util.ts` (ítem 1): sin
  mocks en sus tests, solo fechas y arrays en memoria.
- **Prisma respeta un `updatedAt`/`createdAt` explícito** pasado en `data` de
  `create()`/`update()` — confirmado contra Postgres real antes de planificar esto (no
  hace falta `$executeRaw` para forzar fechas "viejas" en los tests e2e).

## §1 Context & constraints

- Spec: `02-DOCS/wiki/sdd/specs/aplicaciones-documentacion-vencida.md` — AC1-AC6, las 3
  decisiones de `AskUserQuestion` (actividad general de la app, umbrales fijos, solo
  badge visual) ya resueltas y registradas en `## Clarifications`.
- Constitución: principio 1.4 (texto libre vs. enum cerrado) no aplica — no hay ningún
  campo de texto nuevo. Principio 3.3 (página, no modal) no aplica — no se agrega
  ninguna pantalla ni formulario, solo una marca de solo lectura en una tabla existente.
  Principio 3.7 (backfill al agregar permiso) no aplica — no hay permiso nuevo.
- Precedente directo: `obtenerCascada` (ítem 2, ya entregado) ya establece el patrón
  "calcular al consultar, sin persistir, sin cron" para este mismo módulo — este ítem
  sigue la misma línea, con menor alcance (no hay ruta nueva, solo un campo derivado
  sobre una ruta ya existente).

## §2 Architecture

```
GET /platform/aplicaciones/:id
        |
        v
PlataformaAplicacionesController.obtener(id)
        |
        v
PlataformaAplicacionesService.obtenerAplicacion(id)
        |-- repository.buscarAplicacionPorId(id)   [include documentos + cambios(fechas)]
        |-- por cada documento:
        |     esDocumentoPosiblementeDesactualizado(documento.updatedAt, fechasCambios)
        |-- arma la respuesta final SIN el array `cambios` crudo
        v
respuesta: { ...aplicacion, documentos: [{ ...doc, posiblementeDesactualizado }] }
```

Tres piezas, ninguna nueva en el sentido de "módulo nuevo":

1. **`documento-desactualizado.util.ts`** (nuevo archivo, función pura) — el único
   artefacto genuinamente nuevo del backend.
2. **Repositorio** (`plataforma-aplicaciones.repository.ts`, ya existe) — se extiende el
   `include` de `buscarAplicacionPorId`.
3. **Service** (`plataforma-aplicaciones.service.ts`, ya existe) — se extiende
   `obtenerAplicacion` para enriquecer y recortar la respuesta.

Frontend: se extiende `AplicacionVer.tsx` (ya existe) — la interfaz `Documento` gana el
campo, y la tabla de la pestaña "Documentos" pinta un `Badge` condicional.

Ningún controller nuevo, ningún DTO nuevo, ninguna ruta nueva, ninguna migración.

## §3 Interfaces & contracts

```ts
// backend/src/plataforma-aplicaciones/documento-desactualizado.util.ts
export const MESES_DOCUMENTO_DESACTUALIZADO = 6;
export const CAMBIOS_MINIMOS_DOCUMENTO_DESACTUALIZADO = 3;

export function esDocumentoPosiblementeDesactualizado(
  documentoUpdatedAt: Date,
  fechasCambios: Date[],
  ahora: Date = new Date(),
): boolean;
```

Reglas exactas de la función (para que cualquier implementador, aislado o no, las
reproduzca sin ambigüedad):
- Calcular `limite = documentoUpdatedAt + MESES_DOCUMENTO_DESACTUALIZADO meses`
  (`setMonth`, no una aproximación en días).
- Si `ahora < limite`, devolver `false` de inmediato (no cumple la condición de tiempo).
- Si no, contar cuántas fechas de `fechasCambios` son estrictamente posteriores
  (`>`, no `>=`) a `documentoUpdatedAt`.
- Devolver `true` solo si ese conteo es `>= CAMBIOS_MINIMOS_DOCUMENTO_DESACTUALIZADO`.

```ts
// backend/src/plataforma-aplicaciones/plataforma-aplicaciones.repository.ts
buscarAplicacionPorId(id: string) {
  return this.prisma.aplicacion.findUnique({
    where: { id },
    include: {
      // ... includes ya existentes (conexiones, objetosBd, documentos, vinculos) sin tocar
      cambios: { select: { createdAt: true } },   // NUEVO — solo fechas, sin paginar
    },
  });
}
```

```ts
// backend/src/plataforma-aplicaciones/plataforma-aplicaciones.service.ts
async obtenerAplicacion(id: string) {
  const aplicacion = await this.repository.buscarAplicacionPorId(id);
  if (!aplicacion) throw new NotFoundException('Aplicación no encontrada');
  const fechasCambios = aplicacion.cambios.map((c) => c.createdAt);
  const documentos = aplicacion.documentos.map((d) => ({
    ...d,
    posiblementeDesactualizado: esDocumentoPosiblementeDesactualizado(d.updatedAt, fechasCambios),
  }));
  const { cambios, ...resto } = aplicacion;   // nunca exponer el array crudo
  return { ...resto, documentos };
}
```

**Produces** (contrato observable para el frontend y para `tasks`/e2e): cada elemento de
`documentos[]` en la respuesta de `GET /platform/aplicaciones/:id` trae
`posiblementeDesactualizado: boolean`. Ningún otro campo de la respuesta cambia de forma.
`GET /platform/aplicaciones` (listado paginado) no cambia en absoluto.

Frontend (`AplicacionVer.tsx`):
```ts
interface Documento {
  id: string;
  titulo: string;
  tipo: string;
  url: string;
  notas: string | null;
  posiblementeDesactualizado: boolean;   // NUEVO
}
```
Render: junto al título de cada fila de la tabla "Documentos", si
`documento.posiblementeDesactualizado` es `true`,
`<Badge tono="advertencia">Posiblemente desactualizado</Badge>` (tono `advertencia` ya
existe en `Badge.tsx`, ámbar — no hace falta agregar un tono nuevo).

## §4 Data model & flow

Sin migración. El flujo completo es el del diagrama de §2. El único dato "nuevo" que
viaja por la red es el booleano derivado; no hay tabla ni columna nueva.

## §5 Testing strategy

| AC | Nivel | Qué prueba | Qué simula/evita |
| --- | --- | --- | --- |
| AC1, AC2, AC3 | Unitario puro (`documento-desactualizado.util.spec.ts`) | Tabla de casos: ambas condiciones cumplidas, solo tiempo, solo cantidad de cambios, ninguna, borde exacto (justo 6 meses / justo 3 cambios) | Nada que simular — sin Prisma, sin Nest, solo fechas y arrays |
| AC4 | Unitario de service + e2e | El service nunca memoriza nada: recalcula en cada llamada a partir del `updatedAt` vigente del documento | El unitario de service mockea el repositorio (ya no depende de Postgres); el e2e confirma el recálculo real tras un `PATCH` de documento |
| AC5 | Manual en navegador | El badge aparece/desaparece exactamente en los documentos marcados, en la pestaña Documentos | Mismo patrón de verificación manual ya usado en los ítems 1 y 2 (sin test automatizado de UI en este proyecto) |
| AC6 | e2e | `GET /platform/aplicaciones` no cambia de forma (regresión simple) | — |

## §6 Sequencing & dependencies

| Orden | Depende de | Notas |
| --- | --- | --- |
| T001 | — | Función pura + sus tests |
| T002 | — | Include del repositorio (independiente de T001, `[P]`) |
| T003 | T001, T002 | Service enriquecido + sus tests (mock repo) |
| T004 | T003 | e2e (AC1, AC2, AC3, AC4, AC6) contra Postgres real |
| T005 | T003 | Frontend (badge) + verificación manual en navegador |
| T006 | T004, T005 | Cierre: lint + test + e2e completos, progress, decisions, índice |

## §7 Risks & open decisions

- **Riesgo (descartado, documentado para que no se re-investigue):** se temía que
  Prisma reescribiera automáticamente `updatedAt`/`createdAt` al recibir un valor
  explícito en `data`, lo que habría obligado a usar `$executeRaw` en los tests e2e.
  Verificado contra Postgres real antes de planificar: Prisma **respeta** el valor
  explícito. Los tests e2e pueden forzar fechas pasadas con `update()`/`create()`
  normales.
- **Riesgo aceptado (igual criterio que `cascada-vinculos.util.ts`):** traer todas las
  fechas de `cambios` de una aplicación en cada `GET :id` es barato hoy (catálogo de
  decenas de aplicaciones, cada una con pocos cambios). Si el volumen de cambios por
  aplicación creciera mucho, convendría un `count` con `where` en vez de traer todas las
  fechas — no se justifica ese costo hoy.
- **Decisión diferida (ya registrada en la spec):** vínculo explícito cambio↔documento,
  para una señal más precisa que "actividad general de la app". Fuera de este ciclo.

## Review Workload Forecast

| Dimensión | Pronóstico | Por qué |
| --- | --- | --- |
| Líneas cambiadas estimadas | ~150-200 | 1 archivo nuevo (util + spec), 3 archivos existentes extendidos (repo, service + spec, frontend), 1 archivo e2e extendido |
| Archivos / áreas | ~6: `documento-desactualizado.util.ts` (+spec), `plataforma-aplicaciones.repository.ts`, `plataforma-aplicaciones.service.ts` (+spec), `plataforma-aplicaciones.e2e-spec.ts`, `AplicacionVer.tsx` | Backend + frontend + tests, sin migración |
| Riesgo | Tier 0-1 en todas las tareas — sin migración, sin auth/billing/CI/secrets tocados | Más bajo que los ítems 1 y 2 (ninguno de los dos tenía migración en este sub-alcance... en realidad sí la tenían; este es el primer ítem del backlog sin migración Prisma) |
| Entrega sugerida | `single-pr` (se pliega en el PR único de los 4 ítems del backlog, ya decidido por el usuario) | Alcance pequeño, bajo riesgo, mismo patrón que los dos ítems anteriores |

## Tasks
<!-- generated by tasks on 2027-01-01; IDs are stable, do not renumber -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 | [P] | Crear `documento-desactualizado.util.ts` con `esDocumentoPosiblementeDesactualizado` | `pnpm jest src/plataforma-aplicaciones/documento-desactualizado.util.spec.ts` — 5+ casos verdes (ambas condiciones, solo tiempo, solo cantidad, ninguna, borde exacto) | — | AC1, AC2, AC3 | 0 |
| T002 | [P] | Extender `buscarAplicacionPorId` con `cambios: { select: { createdAt: true } }` | `pnpm --filter ./backend exec tsc --noEmit` limpio; revisión manual del include | — | AC1 | 0 |
| T003 |  | Enriquecer `obtenerAplicacion` en el service (mapear documentos, descartar `cambios` crudo) | `pnpm jest src/plataforma-aplicaciones/plataforma-aplicaciones.service.spec.ts` verde, con casos nuevos: documento marcado, documento no marcado, respuesta sin `cambios` crudo | T001, T002 | AC1, AC2, AC3 | 1 |
| T004 |  | e2e: AC1, AC2, AC3, AC4, AC6 contra Postgres real (fechas forzadas con `update()`/`create()` normales) | `pnpm --filter ./backend test:e2e -- plataforma-aplicaciones` verde, con el nuevo bloque autocontenido | T003 | AC1, AC2, AC3, AC4, AC6 | 1 |
| T005 |  | Frontend: campo `posiblementeDesactualizado` en `Documento` + `Badge` condicional en la pestaña Documentos | Verificación manual en navegador: documento con fecha forzada vieja + 3 cambios posteriores muestra el badge; uno sin cumplir ambas condiciones no lo muestra | T003 | AC5 | 0 |
| T006 |  | Cierre: `pnpm lint && pnpm test && pnpm --filter ./backend test:e2e` todo verde + progress file + decisions.md + índice | Los tres comandos salen en verde; `02-DOCS/wiki/sdd/progress/aplicaciones-documentacion-vencida.md` creado | T004, T005 | todas | — |
