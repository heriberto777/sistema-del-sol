---
type: spec
title: Spec — Stack técnico de Aplicacion como lista buscable/creable
description: WHAT y WHY para convertir Aplicacion.stackTecnico de texto libre a una lista editable con selector de búsqueda y creación inline.
tags: [sdd, spec]
timestamp: 2027-01-01T00:00:00Z
topic: sdd
slug: aplicaciones-stack-tecnico
status: approved
branch: feature/aplicaciones-stack-tecnico
---

# Spec — Stack técnico de Aplicacion como lista buscable/creable

> Slug: `aplicaciones-stack-tecnico` · Status: approved · Created: 2027-01-01
> Inherits: [constitution](../constitution.md)
> Extensión pequeña y acotada sobre el módulo ya en producción
> [Registro de Aplicaciones](registro-aplicaciones.md). Pedida y aprobada en el mismo
> intercambio de chat ("vamos a comenzar" + descripción del comportamiento deseado) —
> este documento se escribe para satisfacer el gate de `rsc risk` tier 2 (la rama
> incluye una migración de esquema), no como un spec redactado antes del código. Las
> decisiones que normalmente pasarían por `clarify` (una sola, sobre migración de
> datos) se hicieron en vivo con el usuario vía `AskUserQuestion` antes de tocar
> `schema.prisma` — quedan documentadas abajo en *Clarifications*.

## Problem & why

`Aplicacion.stackTecnico` era un campo de texto libre de una sola línea. El dueño de
la plataforma quería poder cargar varios valores a la vez (ej. "NestJS", "Prisma",
"PostgreSQL" como entradas separadas, no una frase), eligiendo entre los que ya usó en
otras aplicaciones del catálogo para mantener consistencia, o agregando uno nuevo sin
salir del mismo campo.

## Cost of not building it

El campo seguía siendo texto libre: cada aplicación podía escribir el mismo stack con
variaciones distintas ("NestJS + Prisma" vs "Prisma, NestJS" vs "nestjs/prisma"), sin
forma de filtrar o agrupar aplicaciones por tecnología en el futuro. Costo bajo pero
real: el catálogo pierde valor como fuente de verdad consistente a medida que crece.

## The cheapest alternative

Reusar el patrón ya existente en `AplicacionConexion.variablesEntorno` (texto
separado por coma, sin componente de UI propio). Se descartó porque el usuario pidió
explícitamente búsqueda + creación inline en el mismo input — la coma-separada no
sugiere valores ya usados ni evita variaciones de escritura del mismo valor.

## Goals

- Cargar varios valores de stack técnico por aplicación, no solo uno.
- Sugerir, al escribir, los valores ya usados en otras aplicaciones del catálogo.
- Permitir crear un valor nuevo que no está en las sugerencias, sin salir del input.

## Non-goals / out of scope

- Normalización/deduplicación automática de valores con grafía distinta (ej.
  "NestJS" vs "nestjs") — se confía en que las sugerencias ya evitan la mayoría de
  los duplicados accidentales.
- Taxonomía cerrada de stacks soportados — sigue siendo texto libre (constitución
  1.4), la lista de sugerencias es solo lo que el propio catálogo ya acumuló.
- Migrar o re-interpretar datos existentes más allá de lo que la migración de
  esquema ya hace (ver *Clarifications*) — no había datos cargados en producción.

## Users & context

El mismo usuario único de `registro-aplicaciones`: el dueño de la plataforma, al
cargar o editar una aplicación de su catálogo.

## What the user can do

- Al crear o editar una aplicación, escribir en el campo "Stack técnico" para ver
  sugerencias filtradas de valores ya usados en otras aplicaciones.
- Elegir una sugerencia de la lista para agregarla como un valor más.
- Escribir un valor que no está en las sugerencias y presionar Enter o coma para
  crearlo ahí mismo, como un valor más.
- Quitar cualquier valor ya agregado con un botón dentro de su propia etiqueta.

## What result they get

Un campo con etiquetas ("chips") por cada valor agregado, un input de texto para
seguir escribiendo, y un desplegable con las sugerencias que matchean lo escrito más
(si no hay match exacto) una opción "Crear "<texto>"" — mismo lenguaje visual que el
resto de selectores del catálogo (`ComboboxBusqueda`, paleta sol/slate, modo oscuro).

## What it must respect

- Sigue siendo texto libre, nunca una lista cerrada — constitución 1.4.
- Ningún cambio a los permisos (`platform.aplicaciones.ver`/`.gestionar`) ya
  existentes — esta extensión no agrega ni quita capacidades de acceso.
- El catálogo de sugerencias no expone datos de ningún otro módulo ni tenant — solo
  valores ya guardados en `Aplicacion.stackTecnico` del propio catálogo de
  plataforma.

## How it proves it

- e2e (`plataforma-aplicaciones.e2e-spec.ts`, Postgres real): crear una aplicación con
  varios valores de stack técnico y confirmar que persisten como array y se ven en su
  detalle (`GET /:id`); el envío de un `stackTecnico` que no es array responde 400
  (valida el DTO realmente, no solo de nombre); el endpoint de sugerencias devuelve
  los valores únicos y en orden alfabético exacto (no solo "los contiene") ya usados
  en el catálogo.
- El comportamiento de búsqueda/filtrado y creación inline dentro del input
  (`SelectorMultipleConCrear`) no tiene test automatizado — ningún componente de
  frontend lo tiene todavía en este proyecto (no es una omisión nueva de esta
  feature). Se prueba por verificación manual en `/plataforma/aplicaciones`
  (crear/editar con el selector).

## Behaviour

- Main: escribir texto → ver sugerencias filtradas → elegir una o crear el texto
  tipeado → queda como una etiqueta más en la lista.
- Edge: escribir un valor que coincide exactamente (sin distinguir mayúsculas) con
  uno ya seleccionado no lo duplica — el selector simplemente limpia el input.
- Error: ninguno nuevo — mismos códigos de error ya existentes del módulo (400 por
  nombre de aplicación duplicado, etc.), sin tocar esa lógica.

## Acceptance criteria

- Given el formulario de alta/edición de una aplicación, When el usuario escribe un
  texto que coincide con un valor ya usado en otra aplicación, Then ese valor
  aparece como sugerencia seleccionable.
- Given el mismo formulario, When el usuario escribe un texto que no coincide con
  ninguna sugerencia y presiona Enter o coma, Then ese texto se agrega como un
  nuevo valor de la lista.
- Given una aplicación con varios valores de stack técnico ya guardados, When se
  consulta su detalle, Then los valores se muestran todos, no solo uno.
- Given el catálogo con al menos una aplicación con stack técnico cargado, When se
  consulta `GET /platform/aplicaciones/valores-stack-tecnico`, Then devuelve los
  valores únicos y ordenados alfabéticamente.

## Points to clarify

- **pregunta abierta, resuelta en vivo** — ¿había ya aplicaciones en producción con
  `stackTecnico` cargado, y en qué formato (frase libre vs. separado por coma)? →
  Respuesta del usuario (vía `AskUserQuestion`, antes de tocar `schema.prisma`):
  ninguna aplicación tenía el campo cargado todavía. *Por qué importaba:* de haber
  datos, la migración habría tenido que decidir cómo partirlos (coma vs. frase
  completa) sin arriesgar pérdida de información.

## Clarifications

- 2027-01-01 — Q: ¿hay datos existentes de `stackTecnico` en producción que la
  migración de esquema pudiera perder? → Decisión: no hay ninguno; la migración de
  todas formas preserva cualquier valor existente como único elemento de la lista
  nueva (y NULL como lista vacía), por si hubiera datos de prueba locales, en vez de
  asumir un delimitador que nadie confirmó. Por qué: no arriesgar datos reales aunque
  la respuesta del usuario ya los descartara.
