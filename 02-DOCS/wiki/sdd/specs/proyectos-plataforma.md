---
type: spec
title: "Spec — Proyectos propios de Plataforma"
description: Catálogo de Proyecto nuevo, 100% de la empresa dueña de la plataforma (sin tenantId), con copia puntual desde un Proyecto ya existente en un tenant.
timestamp: 2027-01-02T21:30:00Z
status: approved-in-autopilot
branch: feature/proyectos-plataforma
tags: [sdd, spec, plataforma, proyectos]
---

# Spec — Proyectos propios de Plataforma

## Problem & why

El dueño de la plataforma (super admin) no tiene ningún lugar, dentro del propio
sistema, para llevar SUS PROPIOS proyectos — por ejemplo, desarrollo de una
función nueva del SaaS, una consultoría externa que no es un tenant, un
proyecto de infraestructura interno. El plugin de Proyectos que ya existe
(`backend/src/proyectos/`) es 100% por-tenant: cada `Proyecto` tiene
`tenantId`, una FK obligatoria a `Cliente` del tenant y FKs a `Empleado` del
tenant en responsable/horas — no hay manera de usarlo para algo que no
pertenezca a un tenant concreto, y mezclar los proyectos propios de la
plataforma dentro de un tenant (usando el SaaS como si fuera cliente de sí
mismo) ensuciaría el catálogo de clientes/tenants reales.

## Cost of not building it

Hoy esos proyectos se llevan fuera del sistema (hoja de cálculo, notas
sueltas) o no se llevan en ningún lado estructurado — sin visibilidad de
presupuesto/avance/responsable en el mismo panel de Plataforma donde ya vive
todo lo demás (Aplicaciones, Tenants, Facturación de plataforma). El costo es
bajo en términos de urgencia (no bloquea ninguna operación de facturación ni
de tenants), pero crece con cada proyecto interno nuevo que no queda
documentado en ningún lado.

## The cheapest alternative

Lo más barato sería no construir nada y usar una hoja de cálculo o un tablero
externo (Notion/Trello). Eso cubre el seguimiento básico, pero pierde lo que
realmente se pidió: un lugar consistente con el resto del panel de Plataforma
(mismo login, mismo RBAC, mismos permisos de equipo ya existentes vía
`PlatformAdmin`/`PlatformRole`), y la posibilidad concreta de partir de un
proyecto que ya existe en un tenant sin retipearlo a mano.

## Goals

- El super admin puede llevar un catálogo de proyectos propios de la
  plataforma (nombre, descripción, cliente, responsable, presupuesto, estado,
  fechas), separado de cualquier tenant.
- Puede copiar, con un solo clic, un proyecto que ya existe en un tenant hacia
  este catálogo — una foto puntual (nombre/descripción/presupuesto/fechas/
  estado/horas y costo acumulados a la fecha de la copia), no un espejo vivo.
- El catálogo es 100% independiente de los datos operativos del tenant
  después de copiado — borrar, archivar o lo que sea que le pase después al
  proyecto original del tenant NUNCA afecta esta copia.

## Non-goals / out of scope

- **Hitos, tareas y registro de horas dentro del catálogo de Plataforma.**
  v1 es un catálogo de **resumen** (una fila por proyecto, sin sub-entidades)
  — ver *Points to clarify* para el razonamiento completo de este corte de
  alcance y la fase futura que lo retomaría.
- Un espejo vivo/sincronizado con el proyecto de origen del tenant — la copia
  es un snapshot de un solo uso; editar el proyecto original del tenant
  después de copiarlo NO actualiza la copia de Plataforma, ni al revés.
- Facturar desde el catálogo de Plataforma (no hay `Factura` a nivel de
  Plataforma — la facturación de Plataforma es `FacturaPlataforma`, algo
  completamente distinto, lo que el SaaS le cobra a un tenant).
- Gastos (`GastoMenor`) vinculados al proyecto de Plataforma — existen solo
  por-tenant.
- Editar las líneas ya copiadas para "resincronizar" contra el tenant de
  origen — si hace falta una versión más actualizada, se vuelve a copiar
  (mismo criterio que notas de crédito/débito en Facturación: se anula/borra
  y se rehace, nunca se parchea a mano una copia histórica).
- Eliminar o modificar el proyecto original del tenant desde Plataforma — la
  copia es de solo lectura respecto del origen; Plataforma nunca escribe en
  datos de un tenant.

## Users & context

El super admin (o un miembro de su equipo con el permiso correspondiente,
`PlatformAdmin` vía `PlatformRole` — mismo RBAC ya usado en
`platform-aplicaciones`), navegando el panel de Plataforma, fuera de
cualquier sesión de tenant.

## What the user can do

- Cualquier `PlatformAdmin` con `platform.proyectos.ver` puede listar y ver el
  detalle de los proyectos de Plataforma.
- Cualquier `PlatformAdmin` con `platform.proyectos.gestionar` puede crear un
  proyecto de Plataforma desde cero (formulario propio, página, no modal —
  regla del proyecto), editarlo, archivarlo/eliminarlo, y **copiar** un
  proyecto de un tenant elegido hacia este catálogo.
- Al copiar: el usuario elige primero un tenant (de la lista ya existente de
  tenants en Plataforma), después uno de los `Proyecto` de ESE tenant (solo
  lectura sobre los datos del tenant, vía el mismo acceso sin `tenantId` que
  ya usa Plataforma para leer `Suscripcion`/`FacturaPlataforma` de cualquier
  tenant), y confirma — el sistema crea una fila nueva e independiente en el
  catálogo de Plataforma con los campos copiados.

## What result they get

- El listado de Proyectos de Plataforma muestra cada fila con nombre,
  cliente (texto libre, ver *Points to clarify*), responsable, estado,
  presupuesto y, si viene de una copia, la fecha en que se copió y de qué
  tenant/proyecto vino (solo como dato informativo, nunca como enlace
  navegable hacia el tenant).
- El detalle de un proyecto copiado muestra los mismos campos que el
  formulario de alta manual — no hay una vista distinta para "copiado" vs.
  "creado a mano", salvo el dato de procedencia arriba.
- Referencia visual: sigue el mismo patrón ya aprobado y usado en
  `frontend/src/pages/plataforma/Aplicaciones.tsx` (listado con badges +
  página de detalle), por consistencia con el resto del panel de Plataforma
  — no hay mockup nuevo para esta feature.

## What it must respect

- **Nunca** un proyecto de Plataforma tiene `tenantId`, ni una FK viva hacia
  ninguna tabla de un tenant (`Proyecto`, `Cliente`, `Empleado`,
  `RegistroHoraProyecto` del tenant) — toda esa información, al copiarse, se
  aplana a columnas de texto/número propias del nuevo modelo. Esto respeta la
  frontera de multi-tenancy documentada en `CLAUDE.md` (single DB + tenantId +
  RLS): Plataforma lee across tenants (ya lo hace hoy, p. ej. para
  `Suscripcion`/`FacturaPlataforma`), pero nunca escribe en datos de un
  tenant ni guarda una referencia viva hacia ellos.
- Mismo patrón de permisos que `platform-aplicaciones`
  (`backend/src/platform-auth/platform-roles-base.ts`,
  `scripts/seed-platform-roles.ts`) — permisos nuevos no llegan a roles de
  plataforma ya existentes sin correr el seed/backfill (ver decisión
  `feedback_avisar_comandos_backfill_deploy` — se avisará explícitamente el
  comando a correr en producción).
- Mismo patrón de auditoría que el resto de Plataforma — el
  `AuditLogInterceptor` global ya audita mutaciones hacia
  `PlatformAuditLog` automáticamente; esta feature no duplica esa bitácora
  de bajo nivel.
- "Crear/Editar nunca en modal" (convención del proyecto) — alta y edición
  del proyecto de Plataforma son páginas propias; el flujo de "Copiar desde
  un tenant" sí es un asistente embebido válido (arma un borrador para
  confirmar antes de crear, no gestiona la entidad en sí — una de las
  excepciones documentadas a la regla).

## How it proves it

- Unitarios sobre el mapeo de campos de la copia (qué columna del `Proyecto`
  del tenant se vuelve qué columna del `Proyecto` de Plataforma, y que el
  cálculo de horas/costo acumulado a la fecha de copia es correcto).
- e2e: un `PlatformAdmin` sin acceso a ningún tenant puede igual copiar un
  proyecto de CUALQUIER tenant (confirma que la lectura cross-tenant de
  Plataforma es intencional, no un bug de aislamiento) — y, a la inversa, que
  nada de lo que pase después en el tenant de origen (editar/borrar su
  `Proyecto`) cambia la copia ya hecha en Plataforma.
- Verificación manual en navegador del flujo completo: listar tenants →
  elegir uno → elegir uno de sus proyectos → confirmar copia → verla en el
  listado de Plataforma con los datos correctos.

## Behaviour

- **Alta manual**: el super admin llena un formulario (nombre, descripción,
  cliente como texto libre, responsable, presupuesto, estado, fechas) y crea
  un `Proyecto` de Plataforma sin ningún origen de tenant.
- **Copia desde un tenant**: el super admin elige tenant → proyecto de ese
  tenant → confirma; el sistema lee ese `Proyecto` (y sus `RegistroHoraProyecto`
  para sumar horas totales, y sus `GastoMenor` vinculados para sumar costo
  acumulado) y crea una fila nueva en el catálogo de Plataforma con esos
  valores congelados a la fecha de la copia.
- **Edge**: el tenant de origen borra su `Proyecto` después de haberlo
  copiado → la copia en Plataforma sigue intacta (no hay FK, nada se cae en
  cascada).
- **Error**: el `PlatformAdmin` no tiene `platform.proyectos.gestionar` →
  403 al intentar crear/editar/copiar (pero sí puede ver el listado si tiene
  `.ver`).

## Acceptance criteria

- AC1: Given un `PlatformAdmin` con `platform.proyectos.gestionar`, When
  llena el formulario de alta manual y confirma, Then aparece una fila nueva
  en el listado de Proyectos de Plataforma con esos datos, sin ningún origen
  de tenant.
- AC2: Given un `PlatformAdmin` con `platform.proyectos.gestionar`, When
  elige un tenant y uno de sus `Proyecto` y confirma la copia, Then aparece
  una fila nueva en Plataforma con nombre/descripción/presupuesto/estado/
  fechas copiados y horas/costo acumulados calculados a esa fecha.
- AC3: Given una copia ya hecha, When el `Proyecto` original del tenant se
  edita o se borra después, Then la copia en Plataforma no cambia.
- AC4: Given un `PlatformAdmin` con solo `platform.proyectos.ver`, When
  intenta crear, editar o copiar un proyecto, Then recibe 403; el listado y
  el detalle siguen accesibles.
- AC5: Given cualquier `PlatformAdmin` con el permiso de gestionar, When
  elige un tenant al que nunca inició sesión ni administró antes, Then puede
  igual ver y copiar cualquiera de sus `Proyecto` (la lectura cross-tenant de
  Plataforma es intencional).

## Points to clarify

- **suposición tomada** — v1 es un catálogo de **resumen** (una fila por
  proyecto), sin Hitos/Tareas/Registro de horas propios de Plataforma. *Base:*
  replicar todo el árbol Hitos→Tareas→Horas a nivel de Plataforma duplicaría
  casi el plugin entero de Proyectos (un módulo completo) para un caso de uso
  que el usuario describió como "llevar mis propios proyectos", no
  necesariamente "gestionar día a día hitos y tareas desde Plataforma" — y el
  plugin de tenant ya tiene sus propias "Fases futuras" pendientes sin
  construir (`02-DOCS/wiki/subprojects/plugin-proyectos.md`), señal de que ni
  siquiera el lado tenant está completo. *Riesgo:* si lo que el usuario
  realmente quiere es gestionar el día a día (no solo el resumen) desde
  Plataforma, este corte de alcance se queda corto y haría falta una Fase 2
  que agregue Hitos/Tareas/Horas propios de Plataforma — queda anotado como
  *decisión diferida* más abajo, no descartado.
- **suposición tomada** — el campo "cliente" de un proyecto de Plataforma es
  **texto libre**, no una FK a `Tenant`. *Base:* un proyecto de Plataforma
  puede ser 100% interno (sin cliente real, ej. "nueva función del SaaS") o
  para un cliente de consultoría que ni siquiera es un tenant del SaaS (ej.
  un proyecto de desarrollo externo) — forzar FK a `Tenant` excluiría ese
  segundo caso, que es justamente parte de la motivación original ("no solo
  este SaaS"). Al copiar desde un tenant, el campo se completa automáticamente
  con el nombre del tenant de origen (como texto, no como FK). *Riesgo:* se
  pierde la posibilidad de filtrar "todos los proyectos de Plataforma
  copiados de este tenant" con un join real — aceptable, es dato informativo,
  no operativo.
- **suposición tomada** — el campo "responsable" es también texto libre (no
  FK a `PlatformAdmin`). *Base:* mismo razonamiento que "cliente" — un
  proyecto de consultoría externa puede tener un responsable que ni siquiera
  es parte del equipo de Plataforma. *Riesgo:* ninguno operativo relevante;
  es el mismo patrón ya usado en otros catálogos simples de Plataforma.
- **decisión diferida** — una Fase 2 que agregue Hitos/Tareas/Registro de
  horas propios de Plataforma (si, una vez usado el catálogo de resumen, el
  usuario confirma que hace falta gestión día a día desde ahí) — fuera de
  este ciclo.
- **área no formulable** — si en el futuro se quisiera lo opuesto de esta
  feature (exportar un proyecto de Plataforma HACIA un tenant, para
  "convertir" un proyecto interno en trabajo facturable a un cliente real),
  todavía no es una pregunta formulable con precisión — no hay pedido
  concreto de esto, solo quedó mencionado como posibilidad simétrica.

## Clarifications

### 2027-01-02

- **Q** — ¿Qué problema concreto se quiere resolver con "Proyectos en
  Plataforma"? (auditar proyectos de tenants de solo lectura vs. un catálogo
  propio de la plataforma con copia puntual) → **Decisión**: catálogo propio
  de Plataforma (Opción B), con copia puntual (snapshot) desde un tenant,
  nunca un espejo vivo. **Por qué**: confirmado explícitamente por el usuario
  vía `AskUserQuestion` — es la opción que de verdad cruza la frontera de
  multi-tenancy de forma segura (aplanando los datos en vez de mantener una
  FK viva hacia el tenant), y reutiliza el patrón ya probado de `Aplicacion`
  (catálogo de Plataforma sin `tenantId`).
- **Q** — rama de trabajo → **Decisión**: worktree/rama nueva
  (`feature/proyectos-plataforma`), cortada desde el `main` real (que ya
  incluye el PR #11 del backlog de Aplicaciones fusionado) — no la rama
  `feature/aplicaciones-mejoras`, que es un backlog no relacionado y ya tiene
  su propio PR abierto. **Por qué**: feature sin relación, para no mezclar
  PRs.
- **Q** — modo de avance de fases → **Decisión**: autopilot. **Por qué**: el
  usuario ya usó este mismo modo para las 4 piezas del backlog de
  Aplicaciones sin fricción.
