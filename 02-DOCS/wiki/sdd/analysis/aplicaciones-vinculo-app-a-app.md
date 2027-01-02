---
slug: aplicaciones-vinculo-app-a-app
timestamp: 2027-01-01T00:00:00Z
type: analysis
---

# Analyze — aplicaciones-vinculo-app-a-app

GATE: PASS (0 CRITICAL, 0 HIGH)

Pasada compacta, auto-realizada (alcance pequeño-mediano, mismo criterio ya usado en
`aplicaciones-healthcheck-conexiones`) — no se dispara el panel de 3 subagentes adversarios.

## Coverage map

| REQ-ID | Criterio de aceptación | Plan §/sección | Tarea(s) | Estado |
| --- | --- | --- | --- | --- |
| AC1 | Alta de vínculo visible en ambos extremos | §3, §4 | T001, T003, T004, T005, T006, T007 | covered |
| AC2 | Autorreferencia rechazada (400) | §3 | T004, T006 | covered |
| AC3 | Par duplicado no crea uno nuevo (upsert) | §3 | T004, T006 | covered |
| AC4 | Cascada transitiva (2+ saltos) | §2, §3 | T002, T007 | covered |
| AC5 | Ciclo no cuelga ni repite nodos | §3 | T002, T007 | covered |
| AC6 | Borrar aplicación borra sus vínculos | §4 (`onDelete: Cascade`) | T001, T003, T006 | covered |
| AC7 | RBAC: 403 sin `.gestionar`, `.ver` sí lee cascada | §3 | T005, T006 | covered |

Las 7 ACs trazan a ≥1 tarea; las 8 tareas trazan a ≥1 AC (T008 traza a todas, como cierre).
Sin GAP ni DRIFT.

## Constitution compliance

- **1.4** (texto libre vs. enum cerrado): el campo `nota` del vínculo es `String?` libre —
  cumple, análogo a `tipo`/`entorno` de `AplicacionConexion` ya existentes.
- **3.3** (página, no modal): alta/edición de vínculo embebida en la pestaña — cae en la
  excepción explícita "alta rápida dentro de un flujo ya abierto", documentada en el spec y
  el plan §0. Sin violación.
- **3.7** (permisos de plataforma): no se crea ningún permiso nuevo, se reutilizan
  `platform.aplicaciones.ver`/`.gestionar` ya sembrados — no hace falta backfill de
  permisos en producción para esta tarea (a diferencia de un permiso nuevo, que sí lo
  exigiría).
- Aviso de cambio de schema (constitución 3.6/feedback `avisar_cambios_bd`): esta tarea
  **sí** agrega un modelo nuevo a `schema.prisma` — se avisará explícitamente el comando de
  migración antes de tocar la base de datos real, igual que en el ítem 1 del backlog.

## Contradiction / Duplication / Ambiguity

Ninguna encontrada. El patrón de validación de pertenencia (`validarVinculoPertenece`) es
una repetición intencional del mismo patrón ya usado para conexiones/objetos de BD en este
mismo módulo — no es duplicación de lógica, es consistencia deliberada (documentada en
plan §1).

## Carrier completeness

El plan trae §0 Global Constraints (valores verbatim: destino solo-catálogo, cascada
transitiva, onDelete Cascade, sin permiso nuevo) y cada tarea con dependencia sobre un
contrato ajeno trae su bloque de Interfaces (§3) con firmas exactas — suficiente para un
`developer` subagent aislado.

## Next recommended

`implement` — iniciar por T001 (migración), avisando el comando antes de aplicarlo.
