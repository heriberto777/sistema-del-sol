---
type: spec
title: Spec — Health check de conexiones de Aplicacion
description: WHAT y WHY para verificar el estado de una AplicacionConexion (automático cuando sea posible, manual como respaldo), con fecha y estado de última verificación.
tags: [sdd, spec]
timestamp: 2027-01-01T00:00:00Z
topic: sdd
slug: aplicaciones-healthcheck-conexiones
status: approved
branch: feature/aplicaciones-mejoras
---

# Spec — Health check de conexiones de Aplicacion

> Slug: `aplicaciones-healthcheck-conexiones` · Status: approved (usuario, 2027-01-01)
> · Created: 2027-01-01
> Inherits: [constitution](../constitution.md)
> Primer ítem de un lote de 4 mejoras sobre
> [Registro de Aplicaciones](registro-aplicaciones.md), discutidas como ideas futuras
> al planificar ese módulo y retomadas ahora. Las tres decisiones de diseño que
> normalmente pasarían por `clarify` (modo de chequeo, disparo a pedido vs. cron,
> campos nuevos) se resolvieron en vivo con el usuario vía `AskUserQuestion` antes de
> escribir este documento — quedan registradas abajo en *Clarifications*.

## Problem & why

Cada `AplicacionConexion` del catálogo (credenciales de acceso — solo nombres de
variable, nunca el secreto — a una base de datos, API u otro servicio de una
aplicación del dueño de la plataforma) se carga una vez y no vuelve a revisarse. No
hay forma de saber, sin salir del sistema, si una conexión documentada hace meses
sigue viva o ya fue dada de baja, cambiada de servidor, o simplemente dejó de
responder. El catálogo puede quedar desactualizado en completo silencio.

## Cost of not building it

El dueño de la plataforma solo se entera de que una conexión está muerta cuando la
necesita de verdad (un incidente, una migración, retomar una app después de meses) y
falla en el momento menos oportuno — sin ningún rastro de cuándo fue la última vez
que se supo que funcionaba, ni de qué tipo de falla tuvo la última vez.

## The cheapest alternative

Llevar la cuenta mentalmente o en una nota aparte. No resuelve nada: sigue sin haber
un registro consultable dentro del propio catálogo, y se pierde apenas cambia quien
lo recuerda.

## Goals

- Cada `AplicacionConexion` muestra cuándo fue verificada por última vez y con qué
  resultado.
- El dueño puede disparar una verificación a pedido ("Verificar ahora"), que intenta
  automáticamente comprobar si la conexión responde, cuando el dato disponible
  (`host`) lo permite.
- Cuando el intento automático no es posible o falla por motivos de alcance de red
  (no necesariamente porque la conexión esté realmente caída — ver *Problem & why*
  de la objeción planteada al usuario), el dueño puede marcarla como verificada
  manualmente.

## Non-goals / out of scope

- Verificación periódica automática (cron) — decidido explícitamente con el usuario:
  solo a pedido en esta versión.
- Validación profunda del servicio (autenticación real, ejecutar una consulta,
  chequeo a nivel de negocio) — solo alcance de red básico (conexión TCP o
  respuesta HTTP), nunca usa ni necesita un secreto real.
- Notificaciones o alertas por falla — el resultado solo se ve al entrar a la
  conexión, no se empuja a nadie.
- Reintentos/backoff — un solo intento por clic.
- Historial de verificaciones (serie temporal) — se guarda solo el último
  resultado, no un log de cada intento.
- Cambiar el campo `host` existente o su formato — se usa tal como está guardado.

## Users & context

El mismo usuario único de `registro-aplicaciones`: el dueño de la plataforma,
revisando el detalle de una de sus aplicaciones y la lista de conexiones asociadas.

## What the user can do

Con permiso `platform.aplicaciones.gestionar` (verificar cambia estado, no es una
lectura — igual criterio que el resto de las mutaciones del módulo), desde la
pestaña Conexiones del detalle de una aplicación:

- Disparar "Verificar ahora" sobre una conexión puntual.
- Marcar una conexión como "verificada manualmente" en cualquier momento,
  independientemente de qué haya devuelto (o no) el intento automático.

## What result they get

- Cada conexión muestra un badge de estado + fecha de última verificación:
  **OK** (verde), **Falló** (rojo), **Verificada manualmente** (azul), **Sin
  verificar** (gris, estado inicial de toda conexión nueva).
- Intento automático exitoso → estado `OK`, fecha = ahora.
- Intento automático fallido (timeout, conexión rechazada, host no resuelve) →
  estado `FALLO`, fecha = ahora, con una nota breve del tipo de error (nunca un
  stack trace ni un detalle que exponga infraestructura interna más allá del tipo
  de fallo).
- Sin `host`, o el dueño prefiere no intentar el automático → puede marcar
  directamente como `MANUAL`, fecha = ahora (la pone el sistema, nunca el usuario,
  para que no se puedan registrar fechas falsas).

## What it must respect

- Nunca usa ni necesita un secreto/credencial real — coherente con el non-goal ya
  ratificado de `registro-aplicaciones` ("nunca se guarda el valor de un secreto").
  El intento automático es solo alcance de red (¿responde algo en esa dirección?),
  nunca un login real.
- El intento automático tiene un timeout corto (5s) para no colgar la petición del
  propio backend esperando una conexión que nunca contesta.
- Solo `platform.aplicaciones.gestionar` puede disparar una verificación (ya sea
  automática o marcarla manual); `platform.aplicaciones.ver` solo puede leer el
  estado ya guardado.
- Aditivo sobre el esquema existente: campos nuevos nullable/con default en
  `AplicacionConexion`, sin tocar nada de lo ya construido en `registro-aplicaciones`
  ni en `aplicaciones-stack-tecnico`.

## How it proves it

- e2e (Postgres real): disparar verificación contra un `host` con formato URL que
  no responde (timeout real, corto) deja la conexión en `FALLO` con una nota no
  vacía; marcar manual sin intentar nada deja la conexión en `MANUAL` con la fecha
  de hoy; una conexión recién creada queda en `SIN_VERIFICAR`.
- e2e: sin `platform.aplicaciones.gestionar` (solo `.ver`), el intento de verificar
  o de marcar manual se rechaza con 403 y el estado no cambia.
- Frontend: sin test automatizado — consistente con el resto del proyecto, donde
  ningún componente de frontend tiene test (confirmado al implementar
  `aplicaciones-stack-tecnico`); se prueba a mano contra el mockup visual ya
  aprobado del módulo.

## Behaviour

- **Main (HTTP):** `host` empieza con `http://` o `https://` → intento HTTP
  (`HEAD`, con `GET` como respaldo si el servidor no soporta `HEAD`) con timeout de
  5s; cualquier respuesta HTTP (incluso un 4xx/5xx del servidor remoto) cuenta como
  "responde" → `OK`; solo un error de red (timeout, DNS, conexión rechazada) → `FALLO`.
- **Main (TCP):** `host` no es una URL pero tiene forma `dominio-u-ip:puerto` →
  intento de conexión TCP cruda a ese host:puerto, timeout 5s; conecta → `OK`; falla
  → `FALLO`.
- **Edge — no verificable automáticamente:** `host` vacío, o sin el patrón
  `host:puerto` reconocible (ej. un nombre sin puerto ni esquema) → el backend no
  intenta nada; el frontend solo ofrece "Marcar manual".
- **Marcar manual:** siempre disponible, sin depender de lo que haya devuelto el
  intento automático; sobrescribe el estado anterior.

## Acceptance criteria

- **AC1** — Given una conexión con `host = "https://api.ejemplo.com/status"` que
  responde, When el dueño hace clic en "Verificar ahora", Then el estado pasa a
  `OK` con fecha de hoy.
- **AC2** — Given una conexión con `host = "db-interno.local:5432"` inalcanzable
  desde el backend, When se dispara la verificación automática, Then el estado
  pasa a `FALLO` con una nota breve del error, y el dueño puede igual marcarla como
  `MANUAL` después.
- **AC3** — Given una conexión sin `host`, When el dueño abre su detalle, Then no
  se ofrece verificación automática, solo "Marcar manual".
- **AC4** — Given un usuario de plataforma con solo `platform.aplicaciones.ver`,
  When intenta disparar una verificación o marcar manual, Then recibe 403 y el
  estado de la conexión no cambia.
- **AC5** — Given una conexión marcada manualmente hoy, When se recarga el detalle
  de la aplicación, Then se sigue mostrando `MANUAL` con la fecha de hoy
  (persistido en BD, no solo en memoria del navegador).
- **AC6** — Given una conexión recién creada, When se consulta antes de cualquier
  verificación, Then su estado es `SIN_VERIFICAR`, nunca `OK` ni `FALLO` por
  defecto.

## Points to clarify

- **suposición tomada** — Reconocimiento de formato de `host`: si empieza con
  `http://`/`https://` se trata como URL (intento HTTP); si no, se intenta separar
  en `dominio:puerto` para un intento TCP crudo; si no matchea ninguno de los dos
  patrones, se trata como no verificable automáticamente. *Base:* cubre los dos
  casos reales más comunes del catálogo (API HTTP y DB/servicio por TCP) sin
  inventar un parser más complejo. *Riesgo:* un esquema no-HTTP (ej. `ftp://`,
  `redis://`) caería en la rama TCP e intentaría conectar usando el string completo
  como host, lo cual fallaría limpio (no revienta nada) — siempre queda el
  respaldo manual.
- **suposición tomada** — Timeout de 5 segundos para el intento automático. *Base:*
  mismo orden de magnitud que otros timeouts cortos ya usados en el proyecto para
  llamadas salientes (ej. `StripeAdapter`, `IaClientService`). *Riesgo:* una
  conexión real pero lenta (>5s) se marcaría `FALLO` — aceptable porque el dueño
  puede marcarla manual sabiendo que sí funciona.

## Clarifications

### 2027-01-01

- **Q:** Con conexiones no alcanzables en red desde este backend (sistemas
  internos/VPN), ¿chequeo automático puro, solo manual, o ambos?
  **Decisión:** ambos — automático cuando el formato de `host` lo permite, manual
  siempre disponible como respaldo. **Por qué:** un chequeo 100% automático
  marcaría como "caídas" conexiones sanas pero inalcanzables desde el servidor,
  convirtiendo la señal en ruido.
- **Q:** ¿Disparo a pedido, o también cron periódico en segundo plano?
  **Decisión:** solo a pedido (botón "Verificar ahora") en esta versión. **Por
  qué:** evita correr pings automáticos a sistemas de terceros sin que el dueño lo
  pida explícitamente, y evita la complejidad de un cron nuevo para un v1 simple.
- **Q:** ¿Campos nuevos en `AplicacionConexion` vía migración, con qué forma?
  **Decisión:** `ultimaVerificacionFecha` (DateTime, nullable), `ultimaVerificacionEstado`
  (enum `EstadoVerificacionConexion`: `SIN_VERIFICAR` default / `OK` / `FALLO` /
  `MANUAL`), `ultimaVerificacionNota` (String, nullable, corto). **Por qué:** el
  proyecto ya usa enums de Prisma para estados de sistema computados (no texto
  libre del usuario) — `EstadoFactura`, `EstadoCotizacion`, etc. — y `estado` aquí
  es exactamente ese caso: un valor cerrado que decide el propio backend, no algo
  que el usuario escribe.
