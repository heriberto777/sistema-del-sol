---
slug: aplicaciones-vinculo-app-a-app
timestamp: 2027-01-01T00:00:00Z
type: plan
---

# Plan técnico — Vínculo app-a-app (Registro de Aplicaciones)

## 0. Global Constraints

- Migración Prisma **aditiva únicamente**: un modelo nuevo (`AplicacionVinculo`, join
  self-referencial sobre `Aplicacion`), sin tocar columnas existentes.
- Reutiliza el módulo `backend/src/plataforma-aplicaciones/` existente — no hay módulo
  nuevo, no hay permiso nuevo. Todas las rutas nuevas van bajo
  `PlatformAplicacionesController`, gateadas por los permisos ya existentes:
  `platform.aplicaciones.ver` (lectura, incluida la cascada) y
  `platform.aplicaciones.gestionar` (crear/editar/borrar un vínculo).
- El cálculo de cascada es **transitivo** (no solo un salto), calculado en memoria a partir
  de TODOS los vínculos del catálogo (volumen chico — catálogo de un solo dueño, mismo
  criterio ya usado en `valoresStackTecnicoUnicos()`), nunca con una CTE recursiva de
  Postgres.
- El destino de un vínculo es siempre otra `Aplicacion` ya existente en el catálogo (FK
  real) — nunca un destino externo en texto libre (decisión de spec).
- Una aplicación no puede depender de sí misma (autorreferencia rechazada en el service,
  no a nivel de constraint de base de datos).
- El par (origen, destino) es único — crear el mismo par dos veces actualiza el vínculo
  existente en vez de duplicarlo.
- Borrar una `Aplicacion` borra en cascada (`onDelete: Cascade`) sus vínculos como origen y
  como destino — a diferencia de `AplicacionCambio`, que preserva el nombre histórico tras
  un borrado, el vínculo es estado vivo del grafo, no una bitácora.
- UI: nueva pestaña "Vínculos" en `AplicacionVer.tsx` (mismo patrón `Tabs` ya usado para
  Conexiones/Objetos de BD/Documentos/Bitácora). Alta/edición de un vínculo es una acción
  embebida en esa pestaña (excepción válida al patrón página-no-modal: alta rápida dentro
  de un flujo ya abierto).

## 1. Context & constraints

- Spec: `02-DOCS/wiki/sdd/specs/aplicaciones-vinculo-app-a-app.md`, AC1-AC7.
- Constitución 1.4 (texto libre para clasificaciones abiertas): el campo `nota` del vínculo
  es texto libre, análogo a `tipo`/`entorno` de `AplicacionConexion`.
- Constitución 3.3 (página, no modal): alta/edición de entidad va en página propia salvo
  excepción explícita — el vínculo cae en la excepción "alta rápida embebida en un
  formulario/flujo ya abierto" (spec, sección *What it must respect*).
- Patrón ya establecido en este mismo módulo: `validarConexionPertenece` /
  `validarObjetoBdPertenece` (repository → `buscarXPorId` + service → 404 si no pertenece a
  la aplicación del path) — el vínculo sigue el mismo patrón (`validarVinculoPertenece`).

## 2. Architecture

Sin componentes nuevos — se extiende el mismo trío Controller → Service → Repository de
`plataforma-aplicaciones/`, más un módulo de función pura nueva para el cálculo de cascada
(análogo a `conexion-healthcheck.util.ts`: sin DI, testeable en aislamiento):

- `cascada-vinculos.util.ts` — función pura `calcularCascada(aristas, aplicacionIdInicio,
  direccion)` que recorre el grafo de vínculos ya cargado en memoria y devuelve la lista de
  aplicaciones alcanzables con su cadena, sin tocar Prisma ni la red.
- `PlataformaAplicacionesRepository` — métodos nuevos para CRUD de `AplicacionVinculo` +
  un método que trae TODOS los vínculos del catálogo (para alimentar el cálculo de
  cascada).
- `PlataformaAplicacionesService` — orquesta: valida autorreferencia/pertenencia, hace
  upsert por par único, y llama a `calcularCascada` dos veces (saliente y entrante) para
  construir la respuesta de `GET .../cascada`.
- `PlataformaAplicacionesController` — 4 rutas nuevas bajo el mismo controller existente.

## 3. Interfaces & contracts

```ts
// cascada-vinculos.util.ts — función pura, sin DI
interface AristaVinculo {
  origenId: string;
  destinoId: string;
  destinoNombre: string; // nombre ya resuelto, para no tener que volver a la BD al armar la cadena
  origenNombre: string;
  nota: string | null;
}

interface NodoCascada {
  aplicacionId: string;
  nombre: string;
  saltos: number; // 1 = directo, 2+ = transitivo
  camino: Array<{ aplicacionId: string; nombre: string; nota: string | null }>; // orden: desde el nodo de inicio hasta este nodo
}

// direccion 'saliente' = "de qué depende" (sigue origenId -> destinoId)
// direccion 'entrante' = "quién depende de esta" (sigue destinoId -> origenId, invertido)
function calcularCascada(
  aristas: AristaVinculo[],
  aplicacionIdInicio: string,
  direccion: 'saliente' | 'entrante',
): NodoCascada[]
// - nunca incluye aplicacionIdInicio en el resultado
// - nunca visita dos veces la misma aplicación en el mismo recorrido (protección de ciclos)
// - si A->B->A (ciclo), calcularCascada(aristas, 'A', 'saliente') devuelve solo B (saltos:1);
//   no intenta volver a entrar a A

// repository
crearOActualizarVinculo(origenId: string, destinoId: string, nota: string | null): Promise<AplicacionVinculo>
// upsert por @@unique([origenId, destinoId]) — si ya existe, actualiza `nota`

buscarVinculoPorId(id: string): Promise<AplicacionVinculo | null>
actualizarNotaVinculo(id: string, nota: string | null): Promise<AplicacionVinculo>
eliminarVinculo(id: string): Promise<AplicacionVinculo>
listarTodosLosVinculos(): Promise<AristaVinculo[]> // trae TODO el catálogo de vínculos, con nombres ya resueltos vía include

// service
async crearVinculo(aplicacionId: string, dto: { destinoId: string; nota?: string }): Promise<AplicacionVinculo>
// - 400 si destinoId === aplicacionId (autorreferencia)
// - 404 si destinoId no existe en el catálogo
// - upsert (nunca duplica el par)

async actualizarVinculo(aplicacionId: string, vinculoId: string, dto: { nota?: string }): Promise<AplicacionVinculo>
// - 404 si el vínculo no tiene a aplicacionId como origen

async eliminarVinculo(aplicacionId: string, vinculoId: string): Promise<void>
// - 404 si el vínculo no tiene a aplicacionId como origen

async obtenerCascada(aplicacionId: string): Promise<{ dependeDe: NodoCascada[]; dependientes: NodoCascada[] }>
// - dependeDe = calcularCascada(aristas, aplicacionId, 'saliente')
// - dependientes = calcularCascada(aristas, aplicacionId, 'entrante')

// controller (gateado igual que el resto del módulo)
POST   /platform/aplicaciones/:id/vinculos                → 201 AplicacionVinculo   (platform.aplicaciones.gestionar)
PATCH  /platform/aplicaciones/:id/vinculos/:vinculoId      → 200 AplicacionVinculo   (platform.aplicaciones.gestionar)
DELETE /platform/aplicaciones/:id/vinculos/:vinculoId      → 200 { }                (platform.aplicaciones.gestionar)
GET    /platform/aplicaciones/:id/cascada                  → 200 { dependeDe, dependientes } (platform.aplicaciones.ver)
```

`GET /platform/aplicaciones/:id` (detalle, ya existente) se extiende para incluir también
los vínculos directos crudos de esa aplicación (`vinculosComoOrigen`, `vinculosComoDestino`,
cada uno con el `destino`/`origen` resuelto a `{id, nombre}`) — necesarios para poblar la
lista editable de "mis vínculos directos" en la pestaña (la cascada transitiva es un
endpoint aparte porque cruza otras aplicaciones, no solo esta).

## 4. Data model & flow

```prisma
model AplicacionVinculo {
  id        String   @id @default(uuid())
  origenId  String
  destinoId String
  nota      String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  origen  Aplicacion @relation("AplicacionVinculoOrigen", fields: [origenId], references: [id], onDelete: Cascade)
  destino Aplicacion @relation("AplicacionVinculoDestino", fields: [destinoId], references: [id], onDelete: Cascade)

  @@unique([origenId, destinoId])
  @@map("aplicacion_vinculos")
}

// en model Aplicacion, agregar:
vinculosComoOrigen  AplicacionVinculo[] @relation("AplicacionVinculoOrigen")
vinculosComoDestino AplicacionVinculo[] @relation("AplicacionVinculoDestino")
```

Flujo de alta: usuario en la ficha de A, pestaña Vínculos → elige B del catálogo (selector
ya usado en otros lados del proyecto, ej. el de Proveedor/Cliente) → escribe nota opcional →
`POST /platform/aplicaciones/:A/vinculos { destinoId: B, nota }`.

Flujo de consulta de impacto: al abrir la pestaña Vínculos de cualquier aplicación, el
frontend pide en paralelo el detalle (vínculos directos, editables) y `GET .../cascada`
(las dos listas transitivas, de solo lectura).

Flujo de borrado de aplicación: ya existe (`eliminarAplicacion`); `onDelete: Cascade` en el
nuevo modelo hace que Postgres borre los vínculos automáticamente, sin tocar el método de
servicio existente.

## 5. Testing strategy

| AC | Nivel | Qué prueba | Qué finge |
| --- | --- | --- | --- |
| AC1 | unit (service) + e2e | alta de vínculo válido, aparece en ambos extremos | repo real en e2e, mock en unit |
| AC2 | unit (service) | autorreferencia → 400, sin crear fila | — |
| AC3 | unit (service) | upsert por par único, no duplica | — |
| AC4, AC5 | unit (`cascada-vinculos.util.spec.ts`) | transitividad de 2+ saltos y protección de ciclos, con aristas armadas a mano (sin BD) | nada — función pura |
| AC6 | e2e | borrar aplicación borra sus vínculos (Postgres real, `onDelete: Cascade`) | — |
| AC7 | e2e | 403 sin `.gestionar`, lectura de cascada sigue funcionando con solo `.ver` | — |

`cascada-vinculos.util.ts` se prueba igual que `conexion-healthcheck.util.ts`: función pura,
sin mocks, casos armados a mano (grafo lineal de 3 nodos, grafo con ciclo de 2 nodos, grafo
sin conexión entre el nodo de inicio y el resto).

## 6. Sequencing & dependencies

1. **T001** — Migración Prisma (`AplicacionVinculo` + relaciones en `Aplicacion`).
2. **T002** `[P]` — `cascada-vinculos.util.ts` + su spec (no depende de la migración, es
   función pura — puede ir en paralelo con T001).
3. **T003** — Repositorio: CRUD de `AplicacionVinculo` + `listarTodosLosVinculos` (depende
   de T001).
4. **T004** — Service: `crearVinculo`/`actualizarVinculo`/`eliminarVinculo`/`obtenerCascada`
   (depende de T002 + T003).
5. **T005** — Controller: las 4 rutas nuevas + extender el include de `buscarAplicacionPorId`
   (depende de T004).
6. **T006** `[P]` — e2e (AC1, AC2, AC3, AC6, AC7) (depende de T005).
7. **T007** `[P]` — Frontend: pestaña "Vínculos" (depende de T005; paralelo con T006).
8. **T008** — Cierre: `pnpm lint && pnpm test && pnpm --filter ./backend test:e2e` verdes.

## 7. Risks & open decisions

- **Riesgo**: un catálogo que creciera a miles de aplicaciones haría costoso el cálculo de
  cascada en memoria en cada consulta. *Mitigación*: aceptado sin mitigar — el spec ya
  documenta que es un catálogo de un solo dueño (decenas, no miles); si crece, se revisita
  con un índice/caché, no ahora.
- **Riesgo**: mostrar una cadena en UI para un ciclo largo podría ser confuso. *Mitigación*:
  el AC5 solo exige que el cálculo termine y no repita nodos — el diseño visual exacto de un
  ciclo se resuelve en T007, sin bloquear el resto del plan.
- **Decisión abierta**: ninguna sin resolver — las dos preguntas de alcance reales ya se
  resolvieron en el frontier de `specify` (destino solo-catálogo, cascada transitiva).

## Review Workload Forecast

| Dimensión | Pronóstico | Por qué |
| --- | --- | --- |
| Líneas cambiadas (estimado) | ~300-400 | migración + util + repo + service + controller + 2 specs + e2e + frontend |
| Archivos / áreas | ~8 (schema.prisma + migración, util nuevo + su spec, repository, service + su spec, controller, e2e, frontend) | |
| Riesgo | tier 2 (toca `schema.prisma`/migración) — panel de 3 refuters esperado al push, mismo precedente que `aplicaciones-healthcheck-conexiones` | |
| Entrega sugerida | single-pr (se suma al PR único de los 4 ítems del backlog, ya decidido por el usuario) | |

## Tasks

<!-- generated by tasks on 2027-01-01; IDs are stable, do not renumerar -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 | | Migración Prisma: modelo `AplicacionVinculo` + relaciones en `Aplicacion` | `pnpm --filter ./backend prisma:migrate` aplica limpio; `\d aplicacion_vinculos` muestra `origen_id`/`destino_id`/`nota`, unique sobre (origenId, destinoId) | — | AC1, AC6 | 2 *(forecast tool: 1; precedente de este módulo sube a 2 en el diff real por tocar `schema.prisma`)* |
| T002 | [P] | `cascada-vinculos.util.ts`: cálculo transitivo con protección de ciclos | `pnpm jest src/plataforma-aplicaciones/cascada-vinculos.util.spec.ts` verde — grafo lineal de 3 nodos (A→B→C) da 2 saltos; ciclo A↔B no repite nodos ni cuelga; nodo sin vínculos da lista vacía | — | AC4, AC5 | 1 |
| T003 | | Repositorio: CRUD de `AplicacionVinculo` + `listarTodosLosVinculos` + include en `buscarAplicacionPorId` | compila; `pnpm --filter ./backend build` sin errores nuevos | T001 | AC1, AC3, AC6 | 1 |
| T004 | | Service: `crearVinculo`/`actualizarVinculo`/`eliminarVinculo`/`obtenerCascada` | `pnpm jest src/plataforma-aplicaciones/plataforma-aplicaciones.service.spec.ts` verde — autorreferencia → 400; par duplicado → upsert sin duplicar; vínculo de otra aplicación → 404 | T002, T003 | AC1, AC2, AC3 | 1 |
| T005 | | Controller: `POST/PATCH/DELETE :id/vinculos[/:vinculoId]` + `GET :id/cascada`, gateadas por los permisos ya existentes | servidor levanta sin error de módulo; `POST .../vinculos` sin token → 401 | T004 | AC1, AC7 | 1 |
| T006 | [P] | e2e: AC1 (alta visible en ambos extremos), AC2 (autorreferencia 400), AC3 (no duplica), AC6 (borrar aplicación borra vínculos), AC7 (403 sin `.gestionar`, `.ver` sí puede leer cascada) | `pnpm --filter ./backend test:e2e -- aplicaciones` verde, incluye los casos nuevos | T005 | AC1, AC2, AC3, AC6, AC7 | 1 |
| T007 | [P] | Frontend: pestaña "Vínculos" en `AplicacionVer.tsx` — alta/edición/borrado embebidos + las dos listas de cascada (directa y transitiva) | recorrido visual manual: crear un vínculo real, ver la cadena transitiva con una tercera aplicación, confirmar que desaparece al borrar la aplicación destino | T005 | AC1, AC4, AC5 | 1 |
| T008 | | Todos los done-checks pasan + verify.sh | `pnpm lint && pnpm test && pnpm --filter ./backend test:e2e` todos verdes | T001-T007 | todos los AC | — |
