---
type: spec
title: Spec — Registro de Aplicaciones y Trazabilidad de Cambios
description: WHAT y WHY para un catálogo de aplicaciones propias (conexiones, objetos de BD, documentos, bitácora de cambios) en el espacio de Plataforma.
tags: [sdd, spec]
timestamp: 2026-12-31T00:00:00Z
topic: sdd
slug: registro-aplicaciones
status: clarified
---

# Spec — Registro de Aplicaciones y Trazabilidad de Cambios

> Slug: `registro-aplicaciones` · Status: clarified · Created: 2026-12-31
> Inherits: [constitution](../constitution.md)
> Aprobado en autopilot (respuesta "Si" a aprobación de spec + modo de ejecución
> combinados en un mismo mensaje — ver `decisions.md`). El resto de la cadena corre sin
> pausa entre fases hasta `implement`, donde la pregunta de rama de este proyecto sigue
> siendo obligatoria antes de tocar código.

## Problem & why

El dueño de la plataforma construye y mantiene varias aplicaciones a la vez (este SaaS y
otras). Al volver a una de ellas para hacer un cambio, pierde de vista qué conexiones
externas tiene configuradas, qué tablas/vistas/procedimientos de base de datos usa, dónde
está su documentación técnica, y qué se tocó la última vez que se modificó. Hoy esa
información vive solo en su memoria y en el propio código — no hay un lugar único donde
consultarla antes de tocar algo.

## Cost of not building it

Sin esto, cada cambio empieza con una fase de "redescubrimiento": releer código o
recordar de memoria qué depende de qué. El riesgo real es tocar una conexión u objeto de
base de datos sin saber qué otra parte de la aplicación lo usa, y el costo recurrente es
tiempo perdido repitiendo esa exploración cada vez que se retoma un proyecto después de
un tiempo sin tocarlo.

## The cheapest alternative

Un archivo de texto (ej. un documento por aplicación) actualizado a mano junto al
código. Es más barato de construir — cero desarrollo — pero no resuelve el problema de
fondo: nada obliga a mantenerlo al día, y no permite responder preguntas relacionales
("¿qué cambios tocaron esta tabla?", "¿cuántas conexiones tiene esta app?") sin releer el
documento entero cada vez. Se reconoce esta alternativa como válida y más barata; se
decide seguir adelante con el catálogo de todas formas porque la disciplina de
mantenerlo al día importa más que el costo de construirlo.

## Goals

- Tener, para cada aplicación propia, un lugar único que resuma sus conexiones externas,
  los objetos de base de datos que usa, su documentación de referencia y su historial de
  cambios.
- Poder registrar un cambio nuevo (qué se hizo, qué tocó, cómo revertirlo si hace falta)
  en el momento en que se hace, sin fricción.
- Poder ver, antes de tocar algo, qué conexiones u objetos de base de datos existen hoy
  para una aplicación y qué cambios los tocaron antes.

## Non-goals / out of scope

- Descubrimiento automático de objetos de base de datos (introspección de un motor real)
  — todo se carga a mano en esta versión.
- Verificación en vivo de que una conexión sigue funcionando (health check).
- Relación explícita entre aplicaciones (ej. "esta app depende de aquella").
- Alertas de documentación desactualizada.
- Exportar/Importar el catálogo vía archivo.
- Filtro o búsqueda sobre el historial de cambios — se consulta cronológicamente.
- Acceso de roles de Plataforma distintos del dueño/Super Admin.
- Guardar el valor de un secreto o credencial — nunca se registra ni se muestra, solo el
  nombre de referencia (ej. el nombre de una variable de entorno).
- Cualquier exposición de esto a los clientes del SaaS (tenants) — es una herramienta
  interna del dueño de la plataforma, no un producto vendible en este ciclo.

## Users & context

El dueño de la plataforma (hoy, una sola persona con el rol de mayor jerarquía dentro de
Plataforma), en el momento de retomar o modificar cualquiera de sus aplicaciones —
incluidas las que no son este mismo sistema.

## What the user can do

- Dar de alta una aplicación nueva en el catálogo, con su información general.
- Ver el listado de todas sus aplicaciones, con un resumen rápido de cada una (cuántas
  conexiones tiene, cuántos objetos de base de datos tiene mapeados, cuándo fue el último
  cambio registrado).
- Entrar al detalle de una aplicación y, dentro de él: ver/editar su información general,
  dar de alta o editar sus conexiones externas (cada una asociada a un entorno —
  producción, staging, desarrollo, u otro nombre libre que el usuario defina), dar de
  alta o editar los objetos de base de datos que usa (con su tipo de uso), dar de alta o
  editar sus documentos de referencia, y ver su historial de cambios. Ver cuántas
  conexiones tiene cada entorno es simplemente agrupar las conexiones ya cargadas por su
  entorno — el entorno no es una entidad separada ni se carga aparte.
- Registrar un cambio nuevo sobre una aplicación en cualquier momento, indicando qué
  conexiones y/o objetos de base de datos tocó ese cambio; el campo de versión es de
  carga libre y puede quedar vacío — el historial siempre se ordena por fecha, nunca por
  versión.
- Filtrar el listado de objetos de base de datos de una aplicación por su tipo (tabla,
  vista, procedimiento almacenado, función).
- Marcar una aplicación como inactiva (dejó de mantenerse) sin borrarla, y volver a
  marcarla activa después. Una aplicación inactiva conserva todo su catálogo e historial,
  solo cambia su estado visible en el listado.
- Borrar una aplicación, una conexión, un objeto de base de datos o un documento, con una
  confirmación explícita. Borrar algo que ya fue referenciado por un cambio pasado no
  borra esa referencia del historial — el historial sigue mostrando el nombre de lo que
  se tocó en su momento, aunque ese elemento ya no exista en el catálogo vivo.

Solo el dueño de la plataforma (rol de mayor jerarquía) puede ver o modificar cualquier
parte de este catálogo — ningún otro rol de Plataforma tiene acceso en esta versión.

## What result they get

La experiencia visual y de navegación coincide con el mockup aprobado en esta misma
conversación (artifact `https://claude.ai/artifact/SiUmhuyvRzSayh37kFPAGH`, usado como
referencia de diseño, no como código): un listado principal con tarjetas de aplicaciones
y sus contadores; al entrar a una, una vista de detalle organizada en secciones (resumen
general con sus conexiones agrupadas por entorno, conexiones, objetos de base de datos
filtrables por tipo, documentos, historial de cambios); un formulario corto para
registrar un cambio, accesible desde la propia vista de detalle sin salir de ella.

## What it must respect

- Vive dentro del espacio de Plataforma (super-admin), nunca asociado a un tenant — ya
  decidido en esta conversación y registrado en `02-DOCS/wiki/sdd/decisions.md`.
- Ningún valor de secreto/credencial se guarda ni se muestra — solo nombres de
  referencia.
- Ningún campo que represente una clasificación abierta del mundo real (el stack técnico
  de una aplicación, el motor de base de datos de una conexión) restringe las opciones a
  una lista cerrada — constitución, principio 1.4.
- Crear/editar una aplicación es una acción de página propia, no un formulario dentro de
  una ventana flotante — constitución, principio 3.3. Aplicación es la única entidad de
  este catálogo con página propia de alta/edición: tiene identidad y navegación propia
  (aparece en el listado principal, tiene su propia URL de detalle).
- Dar de alta o editar una conexión, un objeto de base de datos o un documento ocurre
  siempre embebido dentro del detalle de la aplicación a la que pertenecen (ventana
  flotante o panel inline, sin navegar a una URL separada) — igual que "registrar un
  cambio", caen en la excepción de "alta rápida embebida dentro de otro formulario en
  curso" del principio 3.3: no son entidades de navegación independiente, son datos que
  solo tienen sentido en el contexto de la aplicación ya abierta.

## How it proves it

Cada criterio de aceptación se prueba con datos reales contra el sistema en
ejecución (API real + base de datos real, y recorrido visual de cada pantalla descrita),
dejando como evidencia la respuesta real observada (no solo "se implementó"). El
historial de la ejecución de esas pruebas queda en el archivo de verificación de esta
feature dentro de `02-DOCS/wiki/sdd/verifications/`.

## Behaviour

- Camino principal: el usuario da de alta una aplicación, le agrega conexiones/objetos/
  documentos a medida que los va necesitando, y registra un cambio cada vez que modifica
  algo real en esa aplicación.
- Casos de borde: una aplicación recién creada, sin ninguna conexión/objeto/documento/
  cambio todavía, se ve con sus contadores en cero y sus secciones vacías, nunca con un
  error. Un cambio registrado puede no tocar ningún objeto ni conexión (ej. un cambio
  puramente de configuración externa) y eso es válido. Un cambio registrado sin versión
  sigue apareciendo correctamente ordenado por fecha. Una aplicación marcada inactiva
  sigue mostrando su catálogo e historial completos al entrar a su detalle — "inactiva"
  afecta solo su visibilidad en el listado, no oculta sus datos.
- Caminos de error: intentar ver o modificar el catálogo sin ser el dueño de la
  plataforma se rechaza sin revelar ningún dato del catálogo.

## Acceptance criteria

- Given el catálogo vacío, When el usuario da de alta su primera aplicación, Then la ve
  aparecer en el listado principal con sus contadores en cero.
- Given una aplicación existente, When el usuario le agrega una conexión, un objeto de
  base de datos y un documento, Then los contadores del listado principal para esa
  aplicación reflejan esas altas sin recargar manualmente ningún otro dato.
- Given una aplicación con varios objetos de base de datos de distinto tipo, When el
  usuario filtra por un tipo puntual (ej. solo procedimientos almacenados), Then solo ve
  los objetos de ese tipo.
- Given el detalle de una aplicación abierto, When el usuario registra un cambio
  indicando qué objetos y conexiones tocó, Then ese cambio aparece de inmediato al tope
  del historial de cambios de esa aplicación, con esos objetos/conexiones asociados
  visibles.
- Given un usuario que no es el dueño de la plataforma, When intenta acceder a cualquier
  parte de este catálogo, Then la operación se rechaza y no revela ningún dato del
  catálogo.
- Given cualquier conexión registrada, When el usuario la ve en el detalle, Then nunca
  aparece el valor de ninguna credencial — solo el nombre de referencia que apunta a
  ella.
- Given una aplicación activa, When el usuario la marca como inactiva, Then deja de
  contarse entre las aplicaciones activas del listado principal pero su detalle sigue
  siendo accesible con todo su catálogo e historial intactos.
- Given un objeto de base de datos que ya fue tocado por un cambio registrado, When el
  usuario borra ese objeto del catálogo, Then el cambio histórico sigue mostrando el
  nombre de ese objeto en su detalle, aunque el objeto ya no exista en el catálogo vivo
  de la aplicación.
- Given un cambio registrado sin indicar versión, When el usuario ve el historial, Then
  ese cambio aparece en su posición cronológica correcta junto a los que sí tienen
  versión.

## Points to clarify

- **suposición tomada** — el nombre de una aplicación es único dentro del catálogo (no
  puede haber dos con el mismo nombre). *Base:* el catálogo tiene un solo dueño y un
  volumen chico de aplicaciones; un nombre repetido es casi siempre un error de tipeo, no
  un caso real. *Riesgo:* si alguna vez hace falta registrar dos proyectos distintos con
  el mismo nombre comercial, habría que diferenciarlos con un nombre ligeramente distinto
  (ej. agregando el año o el cliente) en vez de permitir el duplicado exacto.
- **suposición tomada** — cada aplicación, conexión, objeto de base de datos y documento
  se puede editar después de creado (no son de solo-alta). *Base:* es información que
  cambia con el tiempo (una conexión puede migrar de host, un documento puede
  reemplazarse) y es el patrón ya usado en el resto del sistema para catálogos similares.
  *Riesgo:* si en realidad se prefiere "versionar" en vez de editar en sitio (como si
  fuera parte del historial de cambios), el criterio de aceptación de edición cambiaría.
- **suposición tomada** — borrar una conexión, objeto de base de datos o documento ya
  referenciado por un cambio pasado no borra esa referencia: el historial conserva el
  nombre de lo tocado en su momento, aunque el elemento ya no exista en el catálogo vivo.
  Borrar una aplicación completa sí es definitivo (se lleva todo su catálogo e
  historial) — para retirar una aplicación sin perder sus datos existe "marcar
  inactiva" en su lugar. *Base:* preserva la trazabilidad histórica que es el propósito
  mismo de la bitácora de cambios, sin necesitar una papelera de reciclaje para cada
  sub-entidad. *Riesgo:* si en algún momento se necesita poder "deshacer" el borrado de
  un objeto/conexión/documento puntual (no solo mantener su rastro histórico), esta
  suposición tendría que revisarse.
- **decisión diferida** — las 4 mejoras sugeridas (verificación en vivo de conexiones,
  relación entre aplicaciones, alertas de documentación vencida, exportar/importar el
  catálogo) quedan fuera de este ciclo a propósito — confirmado con el usuario.
- **área no formulable** — si en algún momento el dueño de la plataforma quisiera
  compartir una aplicación puntual de este catálogo con otra persona (sin darle acceso a
  todo el catálogo), todavía no hay una pregunta precisa que formular sobre cómo sería
  eso. No graduó durante este pase de `clarify` — se mantiene anotada para cuando
  aparezca un caso real.

## Clarifications

- 2026-12-31 — Q: ¿nombre de aplicación único? → Decisión: sí, único dentro del
  catálogo. Por qué: catálogo de un solo dueño, volumen chico, un duplicado exacto es
  casi siempre un error de tipeo (resuelto en autopilot, ver *Points to clarify*).
- 2026-12-31 — Q: ¿puede quedar vacío el campo de versión al registrar un cambio? →
  Decisión: sí, es opcional; el historial siempre ordena por fecha, nunca por versión.
  Por qué: la versión es informativa, no es la clave de orden del historial.
- 2026-12-31 — Q: ¿qué pasa con un cambio histórico cuando se borra el objeto/conexión
  que tocó? → Decisión: el historial conserva el nombre de lo tocado aunque el elemento
  ya no exista en el catálogo vivo; borrar una aplicación completa sí es definitivo,
  "marcar inactiva" es la alternativa para retirarla sin perder nada. Por qué: preserva
  la trazabilidad histórica, que es el propósito mismo de la bitácora.
- 2026-12-31 — Gap encontrado por el gap checklist (no estaba en los puntos originales
  de `specify`): el mockup aprobado mostraba aplicaciones "Activas"/"Inactivas" pero el
  spec no explicaba ese estado. Decisión: una aplicación se puede marcar
  inactiva/activa sin borrarla; inactiva solo cambia su visibilidad en el listado
  principal, nunca oculta su detalle, catálogo ni historial.
