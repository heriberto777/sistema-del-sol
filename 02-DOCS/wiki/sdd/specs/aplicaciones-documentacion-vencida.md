---
slug: aplicaciones-documentacion-vencida
status: approved
branch: feature/aplicaciones-mejoras
timestamp: 2027-01-01T00:00:00Z
type: spec
---

# Spec — Alertas de documentación vencida (Registro de Aplicaciones)

## Problem & why

El Registro de Aplicaciones guarda documentos técnicos de referencia por aplicación
(`AplicacionDocumento`: título, tipo, URL, notas) y una bitácora de cambios
(`AplicacionCambio`). Hoy nada conecta ambas cosas: un documento puede quedarse
congelado en el tiempo mientras la aplicación sigue recibiendo cambios reales, y nadie
lo nota hasta que alguien confía en ese documento y descubre que ya no describe el
sistema actual.

## Cost of not building it

El dueño de la plataforma (único usuario de este catálogo) sigue el mismo riesgo que
motivó todo el módulo: decisiones tomadas sobre documentación que parece vigente pero
no lo es. El costo no es alto en frecuencia — es un catálogo propio, de uso ocasional —
pero sí en consecuencia: un documento de arquitectura desactualizado puede llevar a
repetir un error ya resuelto, o a tocar algo asumiendo un diseño que cambió.

## The cheapest alternative

Revisar a mano, de vez en cuando, la fecha de cada documento contra la bitácora de
cambios de su aplicación. Ya es posible hoy (ambos datos existen y se ven en pestañas
separadas del detalle), pero depende de que alguien se acuerde de hacerlo — exactamente
el tipo de tarea que no se hace hasta que ya es tarde.

## Goals

- Detectar automáticamente, al abrir el detalle de una aplicación, qué documentos
  probablemente ya no reflejan el estado real del sistema.
- Señalarlo con una marca visual simple, sin que el dueño tenga que cruzar fechas a mano.

## Non-goals / out of scope

- Vincular cada `AplicacionCambio` a los documentos específicos que afectó (eso exigiría
  una tabla de unión nueva, `AplicacionCambioDocumento`, y ampliar el modal "Registrar
  cambio" ya existente para elegir documentos — fuera de alcance de este ciclo, ver
  Clarifications).
- Umbrales configurables (meses sin tocarse, cantidad de cambios) — son constantes fijas
  en código en esta versión.
- Cron o notificación (email/WhatsApp) cuando un documento cruza el umbral — la señal es
  puramente visual, calculada al consultar, igual criterio que la cascada de vínculos
  (ítem 2 de este mismo backlog).
- Mostrar la alerta en el listado de Aplicaciones (`/plataforma/aplicaciones`) — esa ruta
  pagina y solo trae conteos baratos (`_count`); calcular el estado de cada documento de
  cada aplicación de la página encarecería esa consulta sin necesidad real, porque el
  dueño ya revisa documentos puntualmente desde el detalle. Solo aparece en la pestaña
  "Documentos" del detalle de la aplicación, que ya carga todos sus documentos completos.
- Marcar un documento como desactualizado manualmente (al estilo "archivar") — sigue
  existiendo solo Editar/Eliminar.

## Users & context

El dueño de la plataforma (Super Admin), cuando entra al detalle de una aplicación para
consultar o actualizar su documentación técnica.

## What the user can do

Cualquier Super Admin con `platform.aplicaciones.ver` puede ver, en la pestaña
"Documentos" del detalle de una aplicación, cuáles de sus documentos están marcados como
posiblemente desactualizados. No requiere ninguna acción — es automático al abrir la
pestaña.

## What result they get

Cada documento de la lista muestra, junto a su título, un badge "Posiblemente
desactualizado" cuando se cumplen las dos condiciones a la vez:

1. Pasaron 6 meses o más desde la última modificación del documento (`updatedAt`).
2. En ese mismo período se registraron 3 o más `AplicacionCambio` de esa aplicación con
   fecha posterior a esa última modificación.

Un documento que cumple solo una de las dos condiciones no se marca — hace falta tiempo
sin tocarse **y** actividad real de por medio, no solo una de las dos (un documento
puede llevar años sin tocarse en una app que tampoco cambió, y eso no es una alerta; ver
Clarifications).

## What it must respect

- No se persiste ningún campo nuevo en `AplicacionDocumento` ni en ningún otro modelo —
  la marca es 100% derivada (se calcula al responder la petición), igual criterio que
  `obtenerCascada` del ítem 2 (ningún estado "vivo" adicional que mantener sincronizado).
- No cambia el modal "Registrar cambio" existente ni el contrato de
  `POST/GET /platform/aplicaciones/:id/cambios`.
- El resto del detalle de la aplicación (conexiones, objetos de BD, bitácora, vínculos)
  no cambia.

## How it proves it

- Unitario: una función pura recibe la fecha de última modificación de un documento y la
  lista de fechas de los cambios de su aplicación, y devuelve si debe marcarse — casos:
  ambas condiciones cumplidas, solo tiempo, solo cantidad de cambios, ninguna, exactamente
  en el límite de 6 meses/3 cambios (borde).
- e2e: una aplicación con un documento viejo + 3 cambios posteriores recientes aparece
  marcada al consultar `GET /platform/aplicaciones/:id`; un documento recién creado (o
  sin suficientes cambios posteriores) no aparece marcado.
- Manual: recorrido en navegador con datos reales (fechas de `updatedAt` ajustadas a
  mano contra Postgres, ya que no hay forma de "viajar en el tiempo" desde la UI) para
  confirmar el badge en la pestaña Documentos.

## Behaviour

- Al consultar el detalle de una aplicación (`GET /platform/aplicaciones/:id`), cada
  documento en la respuesta trae un campo derivado `posiblementeDesactualizado: boolean`.
- El cálculo usa todos los `AplicacionCambio` de esa aplicación (sin filtrar por tipo),
  comparando su `createdAt` contra el `updatedAt` del documento.
- Editar un documento (lo que actualiza su `updatedAt`) reinicia el conteo — deja de estar
  marcado hasta que vuelvan a pasar 6 meses con 3+ cambios de por medio.
- Un documento sin ningún cambio posterior a su última modificación nunca se marca, sin
  importar cuánto tiempo pase.

## Acceptance criteria

- **AC1** — Given un documento modificado hace más de 6 meses y 3 o más cambios de su
  aplicación registrados después de esa fecha, When se consulta el detalle de la
  aplicación, Then ese documento trae `posiblementeDesactualizado: true`.
- **AC2** — Given un documento modificado hace más de 6 meses pero con menos de 3 cambios
  posteriores (incluido cero), When se consulta el detalle, Then ese documento trae
  `posiblementeDesactualizado: false`.
- **AC3** — Given un documento modificado hace menos de 6 meses, aunque tenga 3 o más
  cambios posteriores, When se consulta el detalle, Then ese documento trae
  `posiblementeDesactualizado: false`.
- **AC4** — Given un documento marcado como posiblemente desactualizado, When se edita
  ese documento (cualquier campo), Then dicho documento deja de estar marcado
  inmediatamente después (su `updatedAt` se actualiza).
- **AC5** — Given la pestaña "Documentos" del detalle de una aplicación, When hay
  documentos marcados, Then se ve un badge "Posiblemente desactualizado" junto al título
  de cada uno de ellos, y ningún otro documento lo muestra.
- **AC6** — Given el listado `/platform/aplicaciones`, When se consulta, Then la
  respuesta no cambia — no se agrega ningún cálculo de documentos desactualizados ahí
  (non-goal explícito).

## Points to clarify

- **suposición tomada** — los 6 meses se cuentan desde el `updatedAt` del documento (no
  desde la fecha del cambio más antiguo ni del más reciente). *Base:* es la lectura más
  simple de "no se actualiza en N meses tras varios cambios" — el reloj arranca cuando el
  documento se deja de tocar. *Riesgo:* si el dueño esperaba contar desde el primer cambio
  posterior en vez de desde el propio documento, el umbral percibido sería distinto en
  documentos con actividad muy espaciada; de ocurrir, es un ajuste de una sola constante
  en `documento-desactualizado.util.ts`, no un cambio de arquitectura.
- **suposición tomada** — "3 o más cambios" cuenta cualquier `AplicacionCambio` de la
  aplicación (sin filtrar por `tipo`), porque hoy no hay vínculo explícito cambio↔documento
  (ver Non-goals). *Base:* es la señal más barata disponible con el modelo actual. *Riesgo:*
  cambios que claramente no afectan documentación (ej. un cambio de infraestructura menor)
  cuentan igual que uno que sí debería haber actualizado el documento — se acepta el
  ruido porque la alternativa exacta (vínculo explícito) fue explícitamente descartada del
  alcance por el usuario.
- **decisión diferida** — si en el futuro se agrega el vínculo explícito
  cambio↔documento (el Non-goal de arriba), este mismo cálculo podría refinarse para
  contar solo cambios vinculados a ese documento en vez de todos los de la aplicación.
  Fuera de este ciclo.

## Clarifications

### 2027-01-01

- **Q:** ¿Qué cuenta como "actividad" para sospechar que un documento está
  desactualizado — actividad general de la app, o un vínculo explícito cambio↔documento?
  **Decisión:** actividad general de la app (cualquier `AplicacionCambio`, sin vincular).
  **Por qué:** más simple, no toca el modal "Registrar cambio" ya existente; el vínculo
  explícito exigiría una tabla de unión nueva y un cambio de alcance mayor, explícitamente
  descartado para este ciclo.
- **Q:** ¿De dónde salen los umbrales (meses sin tocarse, cantidad de cambios)? **Decisión:**
  valores fijos en código (6 meses, 3 cambios). **Por qué:** este catálogo lo usa un solo
  dueño (Super Admin) — no justifica una pantalla de configuración nueva.
- **Q:** ¿Qué significa "marcar" un documento? **Decisión:** solo un badge visual,
  calculado al consultar, sin cron ni notificación. **Por qué:** mismo criterio que la
  cascada de vínculos del ítem 2 — una señal on-demand, sin estado adicional que mantener
  sincronizado ni infraestructura de alertas proactivas nueva.
