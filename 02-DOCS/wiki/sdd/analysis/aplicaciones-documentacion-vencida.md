---
slug: aplicaciones-documentacion-vencida
timestamp: 2027-01-01T00:00:00Z
type: analysis
---

# Analyze — Alertas de documentación vencida (Registro de Aplicaciones)

`GATE: PASS (0 CRITICAL, 0 HIGH)`

Pase compacto (auto-ejecutado, sin panel de 3 subagentes), mismo criterio aplicado en
los ítems 1 y 2 de este mismo backlog dado el alcance pequeño (sin migración Prisma,
sin permiso nuevo, sin ruta nueva — un campo derivado sobre una ruta ya existente).

## Cobertura (spec → plan → tasks)

| REQ | Criterio de aceptación | Sección del plan | Tarea(s) | Estado |
| --- | --- | --- | --- | --- |
| R1 | AC1 — marcado cuando ambas condiciones se cumplen | §2, §3 | T001, T003, T004 | covered |
| R2 | AC2 — no marcado, tiempo sin suficientes cambios | §3 | T001, T003, T004 | covered |
| R3 | AC3 — no marcado, cambios sin suficiente tiempo | §3 | T001, T003, T004 | covered |
| R4 | AC4 — editar el documento lo desmarca | §3 | T003, T004 | covered |
| R5 | AC5 — badge visible solo en los marcados | §3 | T005 | covered |
| R6 | AC6 — el listado paginado no cambia | §0, §3 | T004 | covered |

Las 6 tareas (T001-T006) trazan a al menos un AC; los 6 AC trazan a al menos una tarea.
Ningún GAP, ningún DRIFT.

## Cumplimiento de constitución

- **1.4 (texto libre vs. enum cerrado):** no aplica — no hay campo de texto nuevo, el
  único dato nuevo es un booleano derivado.
- **3.3 (página, no modal):** no aplica — no se agrega ninguna pantalla ni formulario,
  solo una marca de solo lectura sobre una tabla ya existente.
- **3.7 (backfill al agregar permiso/módulo):** no aplica — reutiliza
  `platform.aplicaciones.ver`, sin permiso nuevo, sin comando de backfill que avisar.

## Contradicción / duplicación / ambigüedad

Ninguna encontrada. La regla exacta del cálculo (§3 del plan) es una traducción directa,
sin ambigüedad, de las 3 decisiones ya confirmadas en la spec vía `AskUserQuestion`.

## Completitud de portadores (para un implementador aislado)

- §0 Global Constraints presente, con las constantes exactas, la condición AND exacta, y
  la confirmación empírica (ya verificada contra Postgres real) de que Prisma respeta un
  `updatedAt`/`createdAt` explícito — esto evita que T004 reinvente esa verificación o se
  bloquee asumiendo que hace falta `$executeRaw`.
- Bloque **Interfaces** de T001/T002/T003 con la firma exacta de
  `esDocumentoPosiblementeDesactualizado` y el snippet exacto del `include`/`service` —
  nada que un implementador aislado deba inferir de otro archivo.

## Veredicto

`GATE: PASS`. `next_recommended: implement`.
