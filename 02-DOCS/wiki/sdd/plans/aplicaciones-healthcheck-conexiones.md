---
type: plan
title: Plan — Health check de conexiones de Aplicacion
description: Arquitectura, contratos, flujo de datos, estrategia de testing, secuenciación y riesgos para aplicaciones-healthcheck-conexiones.
tags: [sdd, plan]
timestamp: 2027-01-01T00:00:00Z
topic: sdd
slug: aplicaciones-healthcheck-conexiones
status: approved
branch: feature/aplicaciones-mejoras
---

# Plan — Health check de conexiones de Aplicacion

> Slug: `aplicaciones-healthcheck-conexiones` · Deriva de
> [specs/aplicaciones-healthcheck-conexiones.md](../specs/aplicaciones-healthcheck-conexiones.md)
> · Inherits: [constitution](../constitution.md)

## §0 Global Constraints (verbatim — todo task depende de esto)

- Migración Prisma **aditiva únicamente**: 1 enum nuevo (`EstadoVerificacionConexion`)
  + 3 columnas nuevas en `aplicacion_conexiones`, todas con default o nullable. Nada
  existente cambia de tipo ni se vuelve `NOT NULL` sin default.
- Módulo: `backend/src/plataforma-aplicaciones/` (ya existente, NO crear uno nuevo).
  `PrismaService` directo, sin `tenantId` — este catálogo es de Plataforma.
- Permiso único para ambas acciones nuevas: `platform.aplicaciones.gestionar` (ya
  existe, no se crea ninguno nuevo). `platform.aplicaciones.ver` solo lee el estado
  ya guardado — nunca dispara una verificación.
- Sin SDK externo para el intento de red: usar `fetch` nativo (Node 20+, HTTP) y
  el módulo `net` nativo (TCP) — mismo criterio que `StripeAdapter`/`IaClientService`
  en este proyecto (sin dependencia nueva de npm).
- Timeout del intento automático: 5000 ms, no configurable por el usuario final
  (constante de código).
- Rutas nuevas bajo el mismo controller: `POST /platform/aplicaciones/:id/conexiones/:conexionId/verificar`
  y `POST /platform/aplicaciones/:id/conexiones/:conexionId/verificar-manual`.
- Frontend: el badge/botones nuevos viven dentro de la fila de conexión ya
  existente en `AplicacionVer.tsx` (pestaña "Conexiones", ~línea 441-459) — no se
  crea una página ni un modal nuevo para esto.

## §1 Context & constraints

- `spec §What it must respect`: nunca se usa un secreto real; el intento es solo
  alcance de red.
- `spec §Non-goals`: sin cron, sin reintentos, sin historial de verificaciones, sin
  notificaciones.
- El campo `host` de `AplicacionConexion` ya existe (`String?`, texto libre) — no se
  agrega ni se cambia ese campo.
- Constitución: nombres en español alineados al dominio; listados paginados via
  `ListadoQueryDto`/`PaginaResultado` (no aplica aquí — no hay un listado nuevo).

## §2 Architecture

Dos piezas nuevas, ambas dentro del módulo existente:

1. **`conexion-healthcheck.util.ts`** (función pura, sin estado, sin inyección de
   Nest): recibe un `host: string` y devuelve `{ estado: 'OK' | 'FALLO'; nota: string | null }`
   o `null` si el formato de `host` no es reconocible (ni URL ni `host:puerto`).
   Internamente decide HTTP vs TCP según el formato — ver §3.
2. **Dos métodos nuevos en `PlataformaAplicacionesService`** (`verificarConexion`,
   `marcarConexionVerificadaManual`) que llaman al util (solo el primero) y al
   repositorio para persistir el resultado.

Por qué esta forma: el util queda testeable en aislamiento (sin Nest, sin Prisma,
sin mocks de red reales más que sockets locales efímeros — ver §5), igual patrón que
`stripe-webhook.util.ts` y `vacaciones.util.ts` ya usados en el proyecto. El service
sigue siendo el único punto que toca el repositorio, sin mezclar lógica de red con
lógica de persistencia.

## §3 Interfaces & contracts

```ts
// backend/src/plataforma-aplicaciones/conexion-healthcheck.util.ts
type ResultadoVerificacion = { estado: 'OK' | 'FALLO'; nota: string | null };

// null = host vacío o formato no reconocible (ni URL ni host:puerto) — no se intentó nada
function verificarHost(host: string | null, timeoutMs?: number): Promise<ResultadoVerificacion | null>;
```

Reglas de parseo (del spec, *Points to clarify*):
- `host` empieza con `http://` o `https://` → `fetch(host, { method: 'HEAD', signal: AbortSignal.timeout(timeoutMs) })`;
  si `HEAD` responde con 405, reintentar una vez con `GET` (algunos servidores no
  soportan HEAD); cualquier respuesta HTTP (aunque sea 4xx/5xx) → `OK`; error de red
  (timeout/DNS/conexión rechazada) → `FALLO` con `nota` = tipo de error corto
  (`"timeout"` / `"conexión rechazada"` / `"host no resuelve"`), nunca el stack
  trace completo.
- `host` con forma `^[^\s:/]+:\d+$` (sin esquema) → `net.connect({ host, port, timeout: timeoutMs })`;
  conecta → `OK`; falla/timeout → `FALLO` con la misma regla de `nota`.
- Cualquier otro formato → devuelve `null` (no verificable automáticamente).

```ts
// backend/src/plataforma-aplicaciones/plataforma-aplicaciones.service.ts
async verificarConexion(aplicacionId: string, conexionId: string): Promise<AplicacionConexion>;
// 1. validarConexionPertenece (ya existe) → 404 si no pertenece
// 2. si !conexion.host → lanza BadRequestException('HOST_NO_CONFIGURADO')
// 3. resultado = await verificarHost(conexion.host)
// 4. si resultado === null → lanza UnprocessableEntityException('HOST_NO_VERIFICABLE')
//    (no cambia el estado guardado)
// 5. si no, persiste { estado: resultado.estado, fecha: now, nota: resultado.nota }

async marcarConexionVerificadaManual(aplicacionId: string, conexionId: string): Promise<AplicacionConexion>;
// 1. validarConexionPertenece → 404 si no pertenece
// 2. persiste { estado: 'MANUAL', fecha: now, nota: null } — sin tocar `host` ni validarlo
```

```ts
// backend/src/plataforma-aplicaciones/plataforma-aplicaciones.repository.ts
actualizarVerificacionConexion(
  conexionId: string,
  data: { estado: EstadoVerificacionConexion; nota: string | null },
): Promise<AplicacionConexion>;
// fija ultimaVerificacionFecha = new Date() dentro del propio repositorio (nunca
// recibe la fecha como parámetro, para que no pueda venir falseada desde arriba)
```

```ts
// backend/src/plataforma-aplicaciones/plataforma-aplicaciones.controller.ts
POST /platform/aplicaciones/:id/conexiones/:conexionId/verificar
  @PlatformPermissions('platform.aplicaciones.gestionar')
  → 200 AplicacionConexion actualizada
  → 400 si la conexión no tiene host
  → 422 si el host no es verificable automáticamente (código HOST_NO_VERIFICABLE)

POST /platform/aplicaciones/:id/conexiones/:conexionId/verificar-manual
  @PlatformPermissions('platform.aplicaciones.gestionar')
  → 200 AplicacionConexion actualizada
```

Frontend (`AplicacionVer.tsx`, dentro de la fila de conexión existente, ~L441-459):
- Nueva celda/columna: badge de estado (`SIN_VERIFICAR` gris / `OK` verde / `FALLO`
  rojo / `MANUAL` azul) + fecha de `ultimaVerificacionFecha` (o "—" si `null`).
- Acción nueva en el menú de la fila (mismo componente de menú que ya usa
  "Editar"/"Eliminar", línea ~453): "Verificar ahora" (solo visible si
  `conexion.host` no está vacío) y "Marcar verificada" (siempre visible).
- Dos `useMutation` nuevas, mismo patrón que `guardarConexion`/`eliminarConexion`
  (línea 171-187): `POST .../verificar` y `POST .../verificar-manual`, invalidando
  la query de la aplicación al completar, con `mensajeErrorApi` en `onError` (regla
  del proyecto — nunca un texto fijo adivinado).

## §4 Data model & flow

```prisma
enum EstadoVerificacionConexion {
  SIN_VERIFICAR
  OK
  FALLO
  MANUAL
}

model AplicacionConexion {
  // ...campos existentes sin cambios...
  ultimaVerificacionFecha  DateTime?
  ultimaVerificacionEstado EstadoVerificacionConexion @default(SIN_VERIFICAR)
  ultimaVerificacionNota   String?
}
```

Flujo "Verificar ahora": usuario clic → `POST .../verificar` → service valida
pertenencia + host → util intenta red (HTTP o TCP, 5s timeout) → repositorio
persiste `{estado, fecha=now(), nota}` → respuesta 200 con la conexión actualizada →
frontend invalida la query y repinta el badge.

Flujo "Marcar verificada": usuario clic → `POST .../verificar-manual` → service
valida pertenencia (sin mirar `host`) → repositorio persiste
`{estado: MANUAL, fecha=now(), nota: null}` → mismo repintado.

## §5 Testing strategy

Por criterio de aceptación:

- **AC1/AC2 (intento automático OK/FALLO)** — e2e, Postgres real. Se levanta un
  `http.createServer` local efímero (`listen(0)`) para el caso OK (host =
  `http://127.0.0.1:<puerto>`) y se usa un puerto cerrado en `127.0.0.1` (conexión
  rechazada inmediata, sin esperar el timeout de 5s) para el caso FALLO — sin
  depender de ningún host externo real ni de esperar el timeout completo.
- **AC3 (sin host → no se ofrece automático)** — unitario sobre `verificarHost`
  (`host = null` o `''` → devuelve `null` directo, sin tocar red) + e2e del propio
  endpoint `verificar` con una conexión sin `host` → 400.
- **AC4 (403 sin permiso)** — e2e, mismo patrón que el resto del módulo (token de
  un rol con solo `.ver`).
- **AC5 (persistencia tras recargar)** — e2e: verificar, luego `GET :id` aparte, 
  confirmar que el estado/fecha persistido es el mismo (no vive solo en la
  respuesta del POST).
- **AC6 (estado inicial SIN_VERIFICAR)** — e2e: crear una conexión nueva, `GET`
  inmediato, confirmar `ultimaVerificacionEstado === 'SIN_VERIFICAR'` y
  `ultimaVerificacionFecha === null`.
- **Parseo de formato** (`verificarHost`) — unitario puro, sin Nest ni Prisma: casos
  URL válida, `host:puerto` válido, string sin patrón reconocible → `null`.
- **Frontend** — sin test automatizado (consistente con el resto del proyecto, ya
  documentado en el spec); se verifica a mano en el navegador.

## §6 Sequencing & dependencies

```text
T001 (migración + enum)
  ├─► T002 (repositorio: actualizarVerificacionConexion)         [P con T003]
  └─► T003 (util conexion-healthcheck.ts + sus unitarios)        [P con T002]
        └─► T004 (service: verificarConexion + marcarConexionVerificadaManual, consume T002+T003)
              └─► T005 (controller: 2 rutas nuevas)
                    ├─► T006 (e2e AC1/AC2/AC3/AC4/AC5/AC6)                      [P con T007]
                    └─► T007 (frontend: badge + 2 acciones en AplicacionVer.tsx) [P con T006]
                          └─► T008 (cierre: todos los done-checks + verify.sh)
```

T002 y T003 no comparten archivos ni estado (repositorio vs. util puro) — ambos
dependen solo de T001. T006 y T007 tampoco comparten archivos (`*.e2e-spec.ts` vs.
`AplicacionVer.tsx`) — ambos dependen de T005.

## §7 Risks & open decisions

- **Riesgo (alto, ya mitigado por diseño):** un `fetch`/`net.connect` contra un
  `host` sin validar podría usarse para sondear direcciones internas de la propia
  red de este servidor (SSRF-like) si el super admin fuera una cuenta comprometida.
  *Mitigación:* el actor es siempre el dueño de la plataforma (único rol con
  `platform.aplicaciones.gestionar` en la práctica hoy), el dato (`host`) ya vive en
  el catálogo con ese mismo nivel de confianza desde `registro-aplicaciones`, y el
  alcance es solo "responde sí/no" — nunca se lee ni se devuelve el cuerpo de la
  respuesta HTTP al cliente. Riesgo aceptado, no nuevo (ya existía el mismo nivel de
  confianza implícito en quien carga el catálogo).
- **Riesgo (medio):** timeout de 5s podría hacer lenta la respuesta HTTP del propio
  backend si el admin dispara varias verificaciones seguidas. *Mitigación:* acción
  explícita y puntual (un clic = una conexión), nunca en lote — mismo criterio que
  el resto de mutaciones de este módulo.
- **Decisión abierta:** ninguna — las tres decisiones de diseño (modo de chequeo,
  disparo a pedido, campos nuevos) ya se resolvieron en el spec (`Clarifications`).

## Review Workload Forecast

| Dimensión | Pronóstico | Por qué |
| --- | --- | --- |
| Líneas cambiadas (estimado) | ~250-350 | 1 migración chica, 1 util + unitarios, 2 métodos service, 2 rutas controller, 1 sección de e2e, 1 bloque de UI |
| Archivos / áreas | ~8: `schema.prisma`, `conexion-healthcheck.util.ts` (+ su spec), `*.repository.ts`, `*.service.ts`, `*.controller.ts`, `*.e2e-spec.ts`, `AplicacionVer.tsx` | backend (migración+módulo) + frontend (1 página ya existente) |
| Riesgo | tier 2 (migración Prisma) — panel de 3 refuters | mismo gate ya atravesado en `aplicaciones-stack-tecnico` |
| Entrega sugerida | single-pr | cambio acotado, un solo ciclo de spec→plan→tasks→implement |

## Tasks
<!-- generated by tasks on 2027-01-01; IDs are stable, do not renumbrar -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 | | Migración Prisma: enum `EstadoVerificacionConexion` + 3 columnas nuevas en `AplicacionConexion` | `pnpm --filter ./backend prisma:migrate` aplica limpio; `\d aplicacion_conexiones` muestra `ultima_verificacion_fecha` (nullable), `ultima_verificacion_estado` (default `SIN_VERIFICAR`), `ultima_verificacion_nota` (nullable) | — | AC6 | 2 *(forecast tool: 1; precedente de este módulo sube a 2 en el diff real por tocar `schema.prisma`)* |
| T002 | [P] | `actualizarVerificacionConexion(conexionId, data)` en el repositorio — fija la fecha dentro del propio repositorio, nunca recibida como parámetro | compila; `pnpm --filter ./backend build` sin errores nuevos | T001 | AC5 | 1 |
| T003 | [P] | `conexion-healthcheck.util.ts`: parseo de `host` (URL / `host:puerto` / no reconocible) + intento HTTP/TCP con timeout | `pnpm jest src/plataforma-aplicaciones/conexion-healthcheck.util.spec.ts` verde — URL contra servidor HTTP local efímero → OK; `127.0.0.1:<puerto cerrado>` → FALLO con nota; `host:puerto` contra listener TCP local → OK; string sin patrón → `null` sin tocar red | T001 | AC1, AC2, AC3 | 1 |
| T004 | | `verificarConexion` + `marcarConexionVerificadaManual` en el service, usando T002+T003 | `pnpm jest src/plataforma-aplicaciones/plataforma-aplicaciones.service.spec.ts` verde — sin host → `BadRequestException`; host no reconocible → `UnprocessableEntityException` sin cambiar el estado guardado | T002, T003 | AC1, AC2, AC3 | 1 |
| T005 | | Controller: `POST :id/conexiones/:conexionId/verificar` y `.../verificar-manual`, gateadas por `platform.aplicaciones.gestionar` | servidor levanta sin error de módulo; `POST .../verificar` sin token → 401 | T004 | AC4 | 1 |
| T006 | [P] | e2e: AC1 (HTTP OK), AC2 (FALLO + marcar manual después), AC3 (sin host → 400, no ofrece automático), AC4 (403 sin `.gestionar`), AC5 (persiste tras `GET` aparte), AC6 (estado inicial `SIN_VERIFICAR`) | `pnpm --filter ./backend test:e2e -- aplicaciones` verde, incluye los 6 casos nuevos | T005 | AC1-AC6 | 1 |
| T007 | [P] | Frontend: badge de estado + fecha, acciones "Verificar ahora" (solo si hay `host`) y "Marcar verificada" en la fila de conexión de `AplicacionVer.tsx` | recorrido visual manual: disparar ambas acciones contra datos reales, confirmar badge/fecha se actualizan tras invalidar la query; error de red se muestra vía `mensajeErrorApi`, nunca un texto fijo | T005 | AC1, AC2, AC3, AC5 | 1 |
| T008 | | Todos los done-checks pasan + verify.sh | `pnpm lint && pnpm test && pnpm --filter ./backend test:e2e` todos verdes | T001-T007 | todos los AC | — |
