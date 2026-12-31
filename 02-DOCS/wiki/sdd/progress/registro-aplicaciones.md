# Progress — registro-aplicaciones

Ledger append-only de la corrida ASDD de esta feature.

## 2026-12-31 — clarify

Gate pasado: spec, constitución, decisions.md y perfil leídos; las 6 entradas tipadas
originales de *Points to clarify* resueltas (2 preguntas abiertas → supuestas tomadas con
base/riesgo, 2 supuestos existentes validados/ampliados, 1 decisión diferida dejada
intacta, 1 área no formulable sin graduar). Gap checklist recorrido fila por fila; un gap
nuevo encontrado (estado activo/inactivo de una aplicación, visible en el mockup aprobado
pero no escrito en el spec) y resuelto. Respuestas horneadas en el cuerpo del spec +
`## Clarifications`. Re-lectura final: no abrió ningún gap nuevo.

## Decision queue

- [review-after] Q-nombre-unico — Supuesto tomado en autopilot: el nombre de aplicación
  es único dentro del catálogo. Registrado en `specs/registro-aplicaciones.md` →
  *Points to clarify*. Tarea: ninguna todavía (de alcance de `plan`).
- [review-after] Q-version-opcional — Supuesto tomado en autopilot: el campo de versión
  de un cambio es opcional y el historial ordena siempre por fecha. Registrado en
  `specs/registro-aplicaciones.md` → `## Clarifications`. Tarea: ninguna todavía.
- [review-after] Q-borrado-historico — Supuesto tomado en autopilot: borrar un objeto/
  conexión/documento no borra su referencia en cambios históricos; borrar una aplicación
  completa sí es definitivo. Registrado en `specs/registro-aplicaciones.md` →
  *Points to clarify*. Tarea: ninguna todavía.
- [review-after] Q-activo-inactivo — Gap encontrado y resuelto en autopilot: una
  aplicación se puede marcar inactiva sin borrarla. Registrado en
  `specs/registro-aplicaciones.md` → `## Clarifications`. Tarea: ninguna todavía.
