---
type: analysis
title: "Analyze (gate pre-implement) — proyectos-plataforma"
description: Cruce constitución↔spec↔plan↔tasks. GATE PASS, 0 hallazgos CRITICAL/HIGH.
timestamp: 2027-01-02T22:15:00Z
tags: [sdd, analyze, plataforma, proyectos]
---

# Analyze — proyectos-plataforma

**GATE: PASS (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW)**

## Coverage map

| REQ | Spec requirement (corto) | Plan §§ | Task(s) | Status |
| --- | --- | --- | --- | --- |
| R1 (AC1) | Alta manual crea fila sin origen de tenant | §2,§3,§4 | T001,T002,T003,T004,T010 | covered |
| R2 (AC2) | Copia desde un tenant mapea campos + suma horas/costo | §2,§3,§4 | T001,T002,T005,T006,T008,T011 | covered |
| R3 (AC3) | Borrar el original del tenant no afecta la copia | §2,§3 (sin FK) | T001,T009 | covered |
| R4 (AC4) | RBAC `.ver` vs `.gestionar` | §3,§0 | T006,T007,T009,T012 | covered |
| R5 (AC5) | Lectura cross-tenant intencional, cualquier tenant | §2,§3 | T005,T009 | covered |

Sin GAP, sin DRIFT. Ninguna tarea del plan hace algo que el spec no pidió
(no hay Hitos/Tareas/Horas propios de Plataforma en ninguna tarea — coherente
con el *Non-goal* explícito del spec).

## Constitution compliance

| Principio | Cómo lo respeta el plan |
| --- | --- |
| 3.2 (paginación) | `listar()` usa `ListadoQueryDto`/`PaginaResultado<T>` (§3, T004) |
| 3.3 (modal solo notificaciones) | Alta/edición = páginas (T010); el modal de copia se justifica explícitamente como la excepción "asistente que arma un borrador" (§0, spec → *What it must respect*) |
| 3.6 (avisar cambios de BD) | §0 avisa explícitamente la migración (T001) antes de implementarla |
| 3.7 (avisar backfill/seed) | §0 avisa explícitamente `platform-roles:seed` (T007) |
| 4.3 (autoría humana) | §0, sin excepción |
| 4.4 (decisiones registradas) | La decisión de alcance v1 (sin hitos/tareas) ya está en `decisions.md` (2027-01-02) |

Principio 3.5 (`mensajeErrorApi` en todo `onError`) no tiene una tarea
dedicada porque aplica automáticamente a cualquier mutation nueva de T010/
T011 — no es un contrato que necesite su propia fila, pero queda anotado
aquí para que `implement` lo recuerde al escribir esas mutations.

## Contradicciones, duplicación, ambigüedad

Ninguna encontrada. El corte de alcance (catálogo de resumen vs. árbol
completo de hitos/tareas) ya se resolvió como *suposición tomada* en el spec
y se registró en `decisions.md` — no es una ambigüedad pendiente, es una
decisión ya tomada y documentada con su riesgo.

## Carrier completeness (isolated-implementer check)

El plan trae un **§0 Global Constraints** completo (modelo sin FK viva, orden
de rutas, permisos y comando de seed, patrón de cliente de API correcto,
regla del `setTimeout` para el modal). Cada task que depende de un contrato
de otra (T004 depende de los tipos exactos de T002/T003; T006 depende de las
firmas exactas de T005) tiene su bloque de Interfaces ya descrito en el §3
del plan (las firmas de repository/service/controller están completas y
literales, no paráfrasis) — un `developer` subagent aislado tiene lo que
necesita sin tener que inferir nada del resto del plan.

## Veredicto

`GATE: PASS` — recomendado avanzar a `implement`, empezando por T001 (avisar
la migración antes de correrla, por §0/constitución 3.6).
