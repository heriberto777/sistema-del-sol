---
type: analysis
title: Analyze — Registro de Aplicaciones y Trazabilidad de Cambios
description: Cruce de coherencia constitución/spec/plan/tasks antes de implement.
tags: [sdd, analysis]
timestamp: 2026-12-31T00:00:00Z
topic: sdd
slug: registro-aplicaciones
---

# Analyze — Registro de Aplicaciones y Trazabilidad de Cambios

> Constitución: [../constitution.md](../constitution.md) v1.0.0 · Spec: [../specs/registro-aplicaciones.md](../specs/registro-aplicaciones.md) (clarified) · Plan+Tasks: [../plans/registro-aplicaciones.md](../plans/registro-aplicaciones.md)

## GATE: PASS (tras corrección) — 0 CRITICAL, 0 HIGH abiertos

Veredicto original: **BLOCKED** (1 CRITICAL, 1 HIGH, 1 MEDIUM, 1 LOW) — los 4 hallazgos
se corrigieron directamente en `plan`/`tasks` sin necesitar una decisión nueva del
usuario (eran aplicar correctamente decisiones ya ratificadas: disciplina de tests sin
TDD estricto, paginar listados que crecen sin límite). Ver `decisions.md` 2026-12-31
"analyze (registro-aplicaciones)" para el detalle de cada corrección. Re-verificado tras
la edición: T003/T004 fusionadas sin rojo-verde impuesto, contrato de historial paginado
presente en §3/§Tasks, "6 tablas" corregido a "7" en toda ocurrencia, arrays vacíos
aclarados. Ningún hallazgo nuevo en la re-lectura.

## Coverage map

| REQ-ID | Criterio de aceptación (spec) | Plan §§ | Tarea(s) | Estado |
| --- | --- | --- | --- | --- |
| AC1 | Alta de primera app → listado con contadores en cero | §3, §4 | T001,T002,T003,T004,T009,T010 | covered |
| AC2 | Agregar conexión/objeto/documento → contadores se actualizan | §2, §4 | T009, T011 | covered |
| AC3 | Filtrar objetos de BD por tipo | §2 (decisión arquitectónica) | T011 | covered |
| AC4 | Registrar cambio → aparece al tope del historial con vínculos visibles | §3, §4 | T012 | covered |
| AC5 | Acceso sin ser dueño → rechazado sin revelar datos | §0, §3 | T005, T006, T008, T013 | covered |
| AC6 | Nunca se expone el valor de una credencial | §0 | T011 | covered |
| AC7 | Marcar inactiva → detalle sigue accesible con todo intacto | §3 | T003, T004, T009 | covered |
| AC8 | Borrar objeto tocado por un cambio → nombre se preserva en el historial | §4 (snapshot) | T007 | covered |
| AC9 | Cambio sin versión → se ordena igual por fecha | §4 | T011, T012 | covered |
| (ninguno) | Historial de cambios paginado | plan §7 (riesgo, no contrato) | **ninguna** | **GAP** |

Los 9 criterios de aceptación del spec están cubiertos por al menos una tarea. El GAP no
viene de un criterio del spec sin cubrir, sino de un **principio de constitución** (§3.2)
que el propio plan identifica como riesgo en §7 pero nunca traduce a un contrato o tarea
— ver F2.

## Findings

| # | Sev. | Tipo | Artefacto A (loc) | Artefacto B (loc) | Conflicto | Resolver en |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | CRITICAL | Contradicción | Constitución §2.3 (línea 66-69): "no se exige red→green→refactor por tarea (TDD estricto queda fuera de alcance por decisión explícita)" | Plan `## Tasks` T003/T004 (líneas 179-180): T003 es "escribir tests que fallan", T004 es "implementar hasta que T003 pase" — exactamente el patrón red→green que la constitución excluyó explícitamente | `tasks` aplicó el "TDD-shaped slicing (default)" genérico de su propia skill sin verificar contra el principio 2.3, ya ratificado por decisión explícita del usuario en esta misma sesión (`constitution`, pregunta de disciplina de tests) | `tasks` |
| F2 | HIGH | Gap (constitución → tarea) | Constitución §3.2 (línea 85-88): "Listados que pueden crecer sin límite siguen el contrato `ListadoQueryDto`/`PaginaResultado<T>` — nunca `findMany()` sin paginar" | Plan §7 Risks (línea 158): identifica el riesgo ("el historial de cambios crece sin límite... viola constitución §3.2") y propone la mitigación, pero ningún contrato de §3, ninguna Entity de §4, ningún done-check de T011/T012 menciona paginación — el riesgo se quedaría sin materializar en código | El plan se autodiagnostica el riesgo y no lo cierra; T011 (que implementa la sección "Bitácora de cambios") no tiene en su Interfaces block ni en su done-check ninguna mención a `ListadoQueryDto`/`PaginaResultado<T>` para el listado de cambios | `plan` (agregar el contrato de listado paginado en §3/§4) y `tasks` (reflejarlo en el done-check de T011 o una tarea nueva) |
| F3 | MEDIUM | Duplicación / contradicción numérica | Plan §4 Data model & flow (línea 118): "7 tablas nuevas" | Plan §6 Sequencing (línea 138): "Modelo Prisma (**6 tablas**) + migración" | El propio plan se contradice sobre cuántas tablas crea — §4 y las propias Tasks (T001, línea 177) ya dicen 7 (correcto: `Aplicacion` + 4 hijas + 2 tablas de unión); solo §6 quedó con el número viejo tras la corrección hecha durante `tasks` | `plan` (corregir la única ocurrencia residual) |
| F4 | LOW | Ambigüedad | Spec §Behaviour (línea 154): "un cambio puede no tocar ningún objeto ni conexión... y eso es válido" | Plan §3 `CambiosService.registrar(...)` (línea 88): no declara explícitamente que `objetosBdIds[]`/`conexionesIds[]` pueden llegar vacíos | Un implementador aislado razonable lo infiere del tipo `[]`, pero el contrato no lo dice en palabras — no bloquea, pero vale la pena una línea explícita | `plan` (opcional, cosmético) |

## Qué significa cada uno

- **F1 (CRITICAL)** — si se implementa tal cual está escrito, T003/T004 violarían un
  principio de constitución que el usuario ratificó explícitamente tras una pregunta
  puntual sobre disciplina de tests (no es un detalle menor: fue una decisión consciente
  de que este proyecto no sigue TDD estricto, documentada con su razón en
  `decisions.md`). Dejarlo así significa que la primera tarea del lote ya rompe la
  constitución que el propio proyecto se dio.
- **F2 (HIGH)** — un GAP silencioso: el riesgo está escrito en el plan pero nadie lo
  construye. Sin una tarea que lo exija, "implementar bien" y "pasar todos los
  done-checks" son compatibles con un historial sin paginar — que es exactamente lo que
  la constitución prohíbe para cualquier listado que pueda crecer sin límite.
- **F3 (MEDIUM)** — cosmético pero real: un lector del plan que solo mira §6 se lleva la
  cifra equivocada.
- **F4 (LOW)** — no bloquea; se deja anotado.

## Recomendación de enrutamiento

1. **`tasks`** — re-escribir T003/T004 como una sola tarea ("Implementar
   `PlataformaAplicacionesService` completo — nombre único, contadores, `marcarActiva`,
   borrado cascada — y escribir/correr sus tests unitarios antes de comitear, sin
   exigir que el test exista y falle antes de la implementación"), consistente con el
   patrón ratificado en constitución §2.3. Mismo criterio para cualquier otro par
   test/impl que el resto del lote pudiera tener (en este caso, solo T003/T004 siguen el
   patrón explícito rojo-verde; T007/T008 ya son pruebas posteriores a la construcción,
   consistentes con §2.3).
2. **`plan`** — agregar a §3 un contrato `CambiosService.listarHistorial(aplicacionId,
   query: ListadoQueryDto) -> PaginaResultado<AplicacionCambio>` (o equivalente), y a §0
   Global Constraints una línea que cite verbatim el principio 2.3 (para que todo
   implementador aislado futuro lo vea sin tener que leer la constitución completa).
   Luego `tasks` ajusta el done-check de T011 para exigir ese contrato paginado.
3. **`plan`** — corregir "6 tablas" → "7 tablas" en §6 línea 138.
4. **`plan`** (opcional) — una línea en el contrato de `CambiosService.registrar` que
   confirme que los arrays de vínculo pueden llegar vacíos.

Una vez aplicadas 1-3 (4 es opcional), re-correr `analyze` antes de `implement`. El
`next_recommended` de este informe no es `implement` todavía.
