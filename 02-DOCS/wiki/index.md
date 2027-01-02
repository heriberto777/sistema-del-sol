# Knowledge Base Index

> **OKF v0.1 reserved file** — `index.md` carries **no frontmatter** (it is a
> directory listing for progressive disclosure, per the OKF spec). Links are
> standard markdown, relative to this file (`topic/article.md`), NEVER wikilinks.
>
> **Human navigation lives in the `.base` views** (`Articles.base`, `Worklog.base`,
> `Decisions.base`) — live tables over frontmatter, sorted by score/status/date.
> This index is the **machine-readable catalog + fallback** the agent maintains;
> it is not the primary surface a human browses in Obsidian.

## meta

Control plane del proyecto (lo que `CLAUDE.md`/`AGENTS.md` dicen sobre
arquitectura, stack y convenciones).

| Article | Summary | Updated | Score |
|---------|---------|---------|-------|
| [Control plane — Sistema del Sol](meta/control-plane.md) | Stack, multi-tenancy, RBAC, planes/módulos, facturación de plataforma, plugin system, convenciones, tests | 2026-11-24 | 6.0 |

## subprojects

Subproyectos y plugins del workspace — qué hace cada uno, qué está
entregado y qué queda pendiente.

| Article | Summary | Updated | Score |
|---------|---------|---------|-------|
| [Agente de Caja](subprojects/agente-caja.md) | App standalone que abre la gaveta de caja física del POS vía puerto COM | 2026-11-24 | 4.0 |
| [Automatización con n8n](subprojects/n8n-automatizacion.md) | Dos workflows verificados — alerta de stock bajo y reporte de ventas diario | 2026-11-24 | 4.0 |
| [Plugin Inmobiliaria](subprojects/plugin-inmobiliaria.md) | Catálogo de propiedades, 3 modelos de negocio entregados | 2026-11-24 | 8.0 |
| [Plugin Proyectos](subprojects/plugin-proyectos.md) | Hitos/tareas/horas/costos integrado al ERP | 2026-11-24 | 6.0 |
| [Plugin Tienda Online (e-commerce)](subprojects/plugin-ecommerce.md) | Módulo normal del backend, gateado por Plan/módulo | 2026-11-24 | 4.0 |
| [Plugin Publicaciones Sociales](subprojects/plugin-publicaciones-sociales.md) | Fábrica de contenido de marketing con aprobación humana obligatoria, 5 fases entregadas | 2026-11-24 | 6.0 |

## operations

Herramientas operativas por proveedor externo (`01-TOOLS/`).

| Article | Summary | Updated | Score |
|---------|---------|---------|-------|
| [01-TOOLS — resumen operativo](operations/01-tools-overview.md) | Catálogo de herramientas, filosofía, proveedores reales sin carpeta todavía | 2026-11-24 | 12.0 |
| [ANTHROPIC (operaciones)](operations/anthropic.md) | Claude API, degrada a heurística sin key | 2026-11-24 | 6.0 |
| [STRIPE (operaciones)](operations/stripe.md) | Pasarela de pago de la suscripción de plataforma | 2026-11-24 | 6.0 |
| [TWILIO (operaciones)](operations/twilio.md) | Mensajería de WhatsApp — notificaciones, bandeja, bot | 2026-11-24 | 8.0 |

## harness

El conocimiento propio del control plane sobre el usuario y sus
decisiones (reservado para la skill `harness`, preexistente al bootstrap
de hoy).

| Article | Summary | Updated | Score |
|---------|---------|---------|-------|
| [user-profile](harness/user-profile.md) | Perfil del usuario — registro técnico, objetivo del proyecto | (preexistente) | — |
| [decisions](harness/decisions.md) | Log append-only de decisiones (plan de onboarding aceptado, SDD seleccionado) | (preexistente) | — |
| [installation-plan](harness/installation-plan.md) | Plan de instalación de rsc aceptado — agentes/guards/capabilities seleccionados | (preexistente) | — |

## sdd

Constitución SDD del proyecto (no negociables), preexistente al bootstrap
de hoy.

| Article | Summary | Updated | Score |
|---------|---------|---------|-------|
| [constitution](sdd/constitution.md) | Ratificada v1.0.0 — principios numerados y testables, Definition of Done y bitácora de enmiendas | 2026-12-31 | — |
| [config.yaml](sdd/config.yaml) | Config de runtime SDD (stack, comandos, disciplina de tests) | 2026-12-31 | — |
| [decisions](sdd/decisions.md) | Decisiones SDD (append-only) | 2026-12-31 | — |
| [REVIEW.md](../../REVIEW.md) | Qué lee el revisor primero (raíz del repo) | 2026-12-31 | — |
| [Spec: Registro de Aplicaciones y Trazabilidad de Cambios](sdd/specs/registro-aplicaciones.md) | Clarified — catálogo de aplicaciones propias, conexiones, objetos de BD, documentos y bitácora de cambios | 2026-12-31 | — |
| [Plan técnico: registro-aplicaciones](sdd/plans/registro-aplicaciones.md) | Arquitectura, contratos, tareas T001-T014 | 2026-12-31 | — |
| [Analyze (gate pre-implement): registro-aplicaciones](sdd/analysis/registro-aplicaciones.md) | Cruce constitución↔spec↔plan↔tasks en verde | 2026-12-31 | — |
| [Progress + decision queue: registro-aplicaciones](sdd/progress/registro-aplicaciones.md) | Bitácora append-only de implementación, T001-T014 cerradas | 2026-12-31 | — |
| [Spec: Stack técnico de Aplicacion como lista buscable/creable](sdd/specs/aplicaciones-stack-tecnico.md) | Approved — PR #10 mergeado | 2027-01-01 | — |
| [Spec: Health check de conexiones de Aplicacion](sdd/specs/aplicaciones-healthcheck-conexiones.md) | Approved — 1/4 del backlog de mejoras de Aplicaciones, implementado (T001-T008) | 2027-01-01 | — |
| [Plan técnico: aplicaciones-healthcheck-conexiones](sdd/plans/aplicaciones-healthcheck-conexiones.md) | Arquitectura, contratos, tareas T001-T008 | 2027-01-01 | — |
| [Analyze (gate pre-implement): aplicaciones-healthcheck-conexiones](sdd/analysis/aplicaciones-healthcheck-conexiones.md) | GATE: PASS, 0 hallazgos | 2027-01-01 | — |
| [Progress: aplicaciones-healthcheck-conexiones](sdd/progress/aplicaciones-healthcheck-conexiones.md) | T001-T008 cerradas, verificado en vivo en navegador | 2027-01-01 | — |
| [Spec: Vínculo app-a-app de Aplicacion](sdd/specs/aplicaciones-vinculo-app-a-app.md) | Approved — 2/4 del backlog de mejoras de Aplicaciones, implementado (T001-T008) | 2027-01-01 | — |
| [Plan técnico: aplicaciones-vinculo-app-a-app](sdd/plans/aplicaciones-vinculo-app-a-app.md) | Arquitectura, contratos, tareas T001-T008 | 2027-01-01 | — |
| [Analyze (gate pre-implement): aplicaciones-vinculo-app-a-app](sdd/analysis/aplicaciones-vinculo-app-a-app.md) | GATE: PASS, 0 hallazgos | 2027-01-01 | — |
| [Progress: aplicaciones-vinculo-app-a-app](sdd/progress/aplicaciones-vinculo-app-a-app.md) | T001-T008 cerradas, verificado en vivo en navegador | 2027-01-01 | — |
| [Spec: Alertas de documentación vencida de Aplicacion](sdd/specs/aplicaciones-documentacion-vencida.md) | Approved — 3/4 del backlog de mejoras de Aplicaciones — implementado (T001-T006) | 2027-01-01 | — |
| [Plan técnico: aplicaciones-documentacion-vencida](sdd/plans/aplicaciones-documentacion-vencida.md) | Arquitectura, contratos, tareas T001-T006, sin migración Prisma | 2027-01-01 | — |
| [Analyze (gate pre-implement): aplicaciones-documentacion-vencida](sdd/analysis/aplicaciones-documentacion-vencida.md) | GATE: PASS, 0 hallazgos | 2027-01-01 | — |
| [Progress: aplicaciones-documentacion-vencida](sdd/progress/aplicaciones-documentacion-vencida.md) | T001-T006 completos, implementado y verificado en navegador | 2027-01-01 | — |
| [Spec: Exportar/Importar el catálogo de Aplicaciones vía Excel](sdd/specs/aplicaciones-importar-exportar-excel.md) | Approved — 4/4 del backlog de mejoras de Aplicaciones, implementado (T001-T010) | 2027-01-02 | — |
| [Plan técnico: aplicaciones-importar-exportar-excel](sdd/plans/aplicaciones-importar-exportar-excel.md) | Arquitectura, contratos, tareas T001-T010, sin migración Prisma | 2027-01-02 | — |
| [Analyze (gate pre-implement): aplicaciones-importar-exportar-excel](sdd/analysis/aplicaciones-importar-exportar-excel.md) | GATE: PASS, 0 hallazgos | 2027-01-02 | — |
| [Progress: aplicaciones-importar-exportar-excel](sdd/progress/aplicaciones-importar-exportar-excel.md) | T001-T010 completos — backlog de Aplicaciones 4/4 terminado; bug real de React corregido | 2027-01-02 | — |
| [Spec: Proyectos propios de Plataforma](sdd/specs/proyectos-plataforma.md) | Approved en autopilot — catálogo de resumen, copia puntual (snapshot) desde un Proyecto de tenant | 2027-01-02 | — |
| [Plan técnico: proyectos-plataforma](sdd/plans/proyectos-plataforma.md) | Arquitectura, contratos, tareas T001-T013, 1 migración Prisma nueva | 2027-01-02 | — |
| [Analyze (gate pre-implement): proyectos-plataforma](sdd/analysis/proyectos-plataforma.md) | GATE: PASS, 0 hallazgos | 2027-01-02 | — |
| [Progress: proyectos-plataforma](sdd/progress/proyectos-plataforma.md) | T001-T013 completos, bug real de removeChild encontrado y corregido | 2027-01-02 | — |

> **Score**: composite quality score (inbound links, source count, cited count,
> freshness; minus conflicts and orphan penalty). Regenerated on every
> Maintenance Pass. Articles below the rewrite threshold get picked up by
> Micro-Improve and Deep Improve.
