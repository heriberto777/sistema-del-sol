---
slug: aplicaciones-vinculo-app-a-app
status: approved
branch: feature/aplicaciones-mejoras
timestamp: 2027-01-01T00:00:00Z
type: spec
---

# Spec — Vínculo app-a-app (Registro de Aplicaciones)

## Problem & why

El catálogo de Aplicaciones documenta cada aplicación propia por separado (conexiones,
objetos de BD, documentos, cambios), pero no sabe que una aplicación usa a otra. Hoy, antes
de modificar o retirar una aplicación, el dueño de la plataforma no tiene forma de ver —
dentro del propio catálogo — qué otras aplicaciones se verían afectadas en cascada.

## Cost of not building it

El riesgo real es tocar o apagar una aplicación sin saber que otra depende de ella (directa
o indirectamente), descubriéndolo recién cuando la dependiente falla. El costo recurrente es
la misma fase de "redescubrimiento" que ya motivó el catálogo original, pero ahora a nivel
de relaciones entre aplicaciones en vez de dentro de una sola.

## The cheapest alternative

Anotarlo en el campo `descripcion` de cada aplicación (texto libre ya existente), del tipo
"depende de X". Es gratis, pero no es consultable ni en cascada: no hay forma de preguntar
"¿qué se ve afectado si toco esta aplicación?" sin releer la descripción de todas las demás.
Se reconoce como alternativa válida y más barata; se decide construir el vínculo explícito
porque la pregunta de impacto es justamente la que el catálogo existe para responder.

## Goals

- Declarar que una aplicación del catálogo depende de otra aplicación del catálogo, con una
  nota de texto libre sobre cómo (ej. "vía su API", "vía base de datos compartida").
- Al ver una aplicación, saber de qué depende y qué depende de ella — incluyendo cadenas
  indirectas (si A depende de B y B depende de C, ver esa cadena al consultar C).

## Non-goals / out of scope

- Vínculos hacia sistemas externos que no están en este catálogo (ej. "depende de Stripe")
  — esos ya se documentan en `01-TOOLS/`, no en este módulo.
- Descubrimiento automático de dependencias (análisis de código/tráfico real) — el vínculo
  se declara a mano, igual que el resto del catálogo.
- Peso o criticidad del vínculo (ej. "dependencia crítica" vs "opcional") — todo vínculo
  pesa igual en esta versión.
- Alertas o notificaciones al tocar una aplicación con dependientes — esta versión solo
  muestra la información al consultarla, no interrumpe ni avisa proactivamente.
- Visualización tipo grafo/diagrama — la cadena se muestra como lista, no como diagrama.

## Users & context

El dueño de la plataforma (Super Admin), en el momento de consultar una aplicación antes de
modificarla o retirarla, o al documentar una aplicación nueva que ya sabe que depende de
otra existente.

## What the user can do

Desde la ficha de una aplicación (`AplicacionVer.tsx`), el Super Admin puede declarar que
esa aplicación depende de otra aplicación ya existente en el catálogo, con una nota de texto
libre sobre el tipo de dependencia. Puede editar o borrar un vínculo que haya creado.

## What result they get

En la ficha de una aplicación aparece una pestaña "Vínculos" con dos listas:

- **Depende de** — las aplicaciones de las que esta depende, directa o indirectamente, cada
  una con la cadena que la conecta (ej. "Tienda Online → vía su API → Sistema del Sol").
- **Aplicaciones que dependen de esta** — el mismo cálculo en sentido inverso: quién se ve
  afectado, directa o indirectamente, si esta aplicación cambia.

Ambas listas se recalculan en el momento de consultarlas (no quedan desactualizadas porque
no hay nada que cachear — se recorre el grafo de vínculos guardados cada vez).

## What it must respect

- Mismo permiso ya existente del módulo: `platform.aplicaciones.ver` para consultar,
  `platform.aplicaciones.gestionar` para crear/editar/borrar un vínculo — no hay permiso
  nuevo (constitución 3.7, backlog ya aprobado: "una sola rama, un PR al cierre").
- El campo de tipo/nota del vínculo es texto libre, nunca un enum cerrado (constitución 1.4
  — es una clasificación abierta que el usuario elige, igual que `tipo`/`entorno` en
  `AplicacionConexion`).
- Crear/editar un vínculo es alta rápida embebida en la pestaña ya abierta de la aplicación,
  no una página propia (constitución 3.3, excepción válida: alta rápida embebida en un
  formulario/flujo ya abierto — mismo criterio que el modal "Registrar cambio").
- Borrar una aplicación borra también sus vínculos (como origen y como destino) — a
  diferencia de `AplicacionCambio` (que SÍ conserva el nombre histórico tras un borrado),
  el vínculo es un grafo vivo de estado actual, no una bitácora de auditoría.

## How it proves it

Cada criterio de aceptación de abajo se prueba con un test automatizado (unitario para la
lógica de cálculo de cadena, e2e para el camino HTTP completo incluyendo aislamiento de
permisos) más, al cerrar la tarea de frontend, un recorrido manual real en navegador contra
datos reales (mismo patrón ya usado en `aplicaciones-healthcheck-conexiones`).

## Behaviour

- **Alta**: el usuario elige, desde la ficha de la aplicación A, otra aplicación B del
  catálogo y escribe una nota libre ("vía su API"). Se crea el vínculo "A depende de B".
- **Rechazo de autorreferencia**: una aplicación no puede depender de sí misma — se rechaza
  con 400.
- **Rechazo de duplicado**: no se puede crear dos veces el mismo par (A depende de B) — si
  ya existe, se edita el existente (actualiza la nota) en vez de crear uno nuevo.
- **Ciclos permitidos**: A puede depender de B y B puede depender de A (dependencia
  circular real, ej. dos servicios que se llaman mutuamente) — el cálculo de cascada visita
  cada aplicación una sola vez por recorrido para no entrar en bucle infinito, y la muestra
  como parte de la cadena en vez de fallar.
- **Cascada al consultar**: al ver la aplicación C, "Aplicaciones que dependen de esta"
  incluye tanto a quien depende directo de C como a quien depende de un dependiente de C
  (transitivo), cada uno con la cadena completa que lo conecta.
- **Borrado**: borrar la aplicación A borra todos los vínculos donde A es origen o destino.

## Acceptance criteria

- AC1 — Given dos aplicaciones A y B en el catálogo, When el usuario crea "A depende de B"
  con una nota, Then el vínculo queda guardado y aparece en "Depende de" de A y en
  "Aplicaciones que dependen de esta" de B.
- AC2 — Given una aplicación A, When el usuario intenta crear "A depende de A", Then la
  petición se rechaza con 400 y no se crea ningún vínculo.
- AC3 — Given que ya existe "A depende de B", When el usuario intenta crear el mismo par de
  nuevo, Then no se crea un segundo vínculo (se edita la nota del existente).
- AC4 — Given la cadena A depende de B y B depende de C, When el usuario consulta C, Then
  "Aplicaciones que dependen de esta" incluye tanto a B (directo) como a A (transitivo, vía
  B), cada uno con su cadena.
- AC5 — Given la cadena A depende de B y B depende de A (ciclo), When el usuario consulta
  cualquiera de las dos, Then el cálculo de cascada termina sin error y sin repetir
  aplicaciones ya visitadas en la misma cadena.
- AC6 — Given la aplicación A con vínculos como origen y como destino, When se borra A,
  Then todos esos vínculos desaparecen también.
- AC7 — Given un usuario de plataforma sin `platform.aplicaciones.gestionar` (solo `.ver`),
  When intenta crear, editar o borrar un vínculo, Then la petición se rechaza con 403 y
  puede seguir consultando las listas sin problema.

## Points to clarify

- **decisión diferida** — si en el futuro se agrega un tercer destino (sistemas externos no
  catalogados), será una extensión separada del modelo, no una modificación de este campo
  de texto libre — fuera de este ciclo.
- **suposición tomada** — el vínculo no tiene estado `activo`/`inactivo` propio, solo existe
  o no existe (se borra, no se desactiva). *Base:* simplicidad — no hay un caso de uso
  descrito para "desactivar temporalmente" un vínculo sin borrarlo. *Riesgo:* si aparece ese
  caso de uso más adelante, habría que agregar el campo.

## Clarifications

### 2027-01-01

- **Q** — ¿El vínculo puede apuntar también a sistemas externos que nunca van a estar en
  este catálogo (ej. "depende de Stripe"), o solo entre aplicaciones ya catalogadas?
  **Decisión:** solo entre aplicaciones ya catalogadas (FK real a `Aplicacion`). **Por qué:**
  los proveedores externos ya se documentan en `01-TOOLS/`; mezclar ambos destinos en un
  mismo campo complica el modelo sin necesidad real planteada.
- **Q** — Para "ver impacto en cascada", ¿calculamos la cadena completa (transitiva) o solo
  el vínculo directo (un salto)? **Decisión:** cadena completa. **Por qué:** un salto no
  cumple literalmente "cascada" — el objetivo explícito del usuario es ver qué se afecta
  indirectamente, y el catálogo es chico (decenas de aplicaciones, no miles), así que
  calcularlo en memoria al consultar es barato.
