---
slug: aplicaciones-importar-exportar-excel
status: approved
branch: feature/aplicaciones-mejoras
timestamp: 2027-01-02T00:00:00Z
type: spec
---

# Spec — Exportar/Importar el catálogo de Aplicaciones vía Excel

## Problem & why

El catálogo de `Aplicacion` (Registro de Aplicaciones, plataforma, super admin) hoy solo se
carga una por una vía el formulario "Nueva aplicación". Cuando el super admin ya tiene, en
cualquier otro lado (una hoja de cálculo propia, un inventario previo), la lista completa de
sistemas que quiere documentar, no hay forma de cargarla de golpe.

## Cost of not building it

Cargar un catálogo inicial de varias decenas de aplicaciones a mano, una por una, es lento y
propenso a typos — pero el costo real solo aparece al cargar un catálogo grande de una sola
vez; para agregar una o dos aplicaciones sueltas, el formulario actual ya alcanza y seguirá
siendo el camino más corto.

## The cheapest alternative

Seguir usando "Nueva aplicación" (ya existe, funcional) para cada alta. Es exactamente lo que
se hace hoy — la alternativa más barata es no construir nada.

## Goals

- Exportar el catálogo actual de `Aplicacion` a un `.xlsx`.
- Descargar una plantilla `.xlsx` (mismas columnas, con filas de ejemplo) para quien parte de
  cero.
- Importar un `.xlsx`: cada fila crea una `Aplicacion` nueva o actualiza una ya existente
  (upsert por `nombre`, la única columna con restricción `@unique` real del modelo).

## Non-goals / out of scope

- **Conexiones, Objetos de BD, Documentos y Cambios de cada aplicación** — quedan fuera de este
  ciclo, decisión explícita confirmada vía `AskUserQuestion` (ver Clarifications). Siguen
  cargándose a mano desde el detalle de cada aplicación, como hoy. Ningún importador existente
  en el proyecto (Productos/Clientes/Gastos Menores) maneja hojas relacionadas — extenderlo a
  esas 4 tablas hijas es una decisión diferida, no descartada para siempre.
- **Vínculos app-a-app** (`AplicacionVinculo`, ítem 2 del backlog) — fuera de alcance, se arman
  a mano una vez que las aplicaciones ya existen.
- **Eliminar aplicaciones vía Excel** — el import solo crea o actualiza; no hay ninguna fila ni
  columna que borre una `Aplicacion` (mismo criterio que Clientes/Productos/Gastos Menores).
- **Subida de archivo como `multipart/form-data`** — el `.xlsx` se parsea y valida 100% en el
  navegador (mismo patrón que los 3 importadores ya existentes); el backend recibe un arreglo
  JSON ya validado, nunca un archivo binario.
- **Historial/auditoría de quién importó qué** — ya lo cubre `AuditLogInterceptor` genérico
  (mutaciones hacia `PlatformAuditLog`); no se duplica esa bitácora acá.
- **Permiso nuevo** — reutiliza `platform.aplicaciones.gestionar` (importar) y
  `platform.aplicaciones.ver` (exportar/plantilla), ya existentes desde `registro-aplicaciones`.

## Users & context

El super admin de plataforma, en `/plataforma/aplicaciones` (el listado), con
`platform.aplicaciones.gestionar` para importar o `platform.aplicaciones.ver` para
exportar/descargar la plantilla.

## What the user can do

- Descargar la plantilla `.xlsx` (columnas vacías + 2 filas de ejemplo).
- Descargar el catálogo actual completo como `.xlsx`.
- Elegir un `.xlsx` desde su disco; el navegador lo parsea y muestra una previsualización
  fila por fila, con los errores de cada una resaltados.
- Confirmar la importación solo cuando el archivo no tiene ninguna fila con error.

## What result they get

- Cada fila válida crea una `Aplicacion` nueva (si el `nombre` no existía en el catálogo) o
  actualiza una ya existente (si el `nombre` coincide exactamente con una ya catalogada).
- Un resumen final: `{ creados, actualizados, errores: [{ fila, nombre, mensaje }] }` — igual
  forma que el resumen de Clientes/Productos/Gastos Menores.
- Una fila con error (ej. `nombre` vacío) no aborta el resto del lote — se reporta sola en
  `errores`, las demás filas válidas del mismo archivo se procesan igual.

## What it must respect

- `Aplicacion.nombre` es la única columna `@unique` del modelo — el upsert se resuelve por esa
  columna exacta, sin la lógica de prioridad multi-campo que tiene Cliente (que no tiene
  ninguna columna única real).
- Reutiliza `generarExcel`/`ColumnaReporte`
  (`backend/src/reportes/exportadores/excel-exportador.ts`) en el backend para
  exportar/plantilla, y el mismo patrón de `parsearYValidarExcelClientes` (ExcelJS, import
  dinámico, validación completa en el navegador antes de mandar nada) para el parseo en el
  frontend.
- Sin migración Prisma — todos los campos (`nombre`, `descripcion`, `repositorioUrl`,
  `stackTecnico`, `activo`) ya existen en el modelo `Aplicacion`.
- El modal de importación en el listado `/plataforma/aplicaciones` es la misma excepción ya
  aceptada de facto para Clientes/Productos/Gastos Menores a la regla "modal solo para
  notificaciones, todo lo demás es página" (`CLAUDE.md` → Convenciones de código): no es
  crear/editar UNA entidad en un modal, es una herramienta de carga masiva con previsualización
  antes de confirmar, sin campos editables uno por uno.
- `stackTecnico` (array) se representa en el Excel como una sola celda con valores separados
  por coma — mismo formato que ya usa la exportación de Productos para códigos de barra
  (decisión confirmada vía `AskUserQuestion`, ver Clarifications).

## How it proves it

- **Unitario** (service, mockeando el repositorio): upsert por nombre crea cuando no existe,
  actualiza cuando existe; una fila con `nombre` vacío queda en `errores` sin detener el
  procesamiento de las demás; `stackTecnico` se parte y recorta (`trim`) por coma.
- **e2e** (Postgres real): un lote con una fila de alta, una fila que actualiza una aplicación
  ya creada y una fila inválida en el mismo archivo — confirma que las dos primeras se
  procesan bien y la tercera queda en `errores`; RBAC (`platform.aplicaciones.gestionar`
  vs. `platform.aplicaciones.ver`).
- **Manual en navegador**: exportar el catálogo real, editarlo a mano, reimportarlo y
  confirmar que las aplicaciones existentes se actualizan sin duplicarse.

## Behaviour

- `GET /platform/aplicaciones/exportar` (`platform.aplicaciones.ver`) — `.xlsx` con todo el
  catálogo actual, una fila por `Aplicacion`.
- `GET /platform/aplicaciones/plantilla` (`platform.aplicaciones.ver`) — `.xlsx` con las mismas
  columnas y 2 filas de ejemplo (datos ficticios, no el catálogo real).
- `POST /platform/aplicaciones/importar` (`platform.aplicaciones.gestionar`) — recibe
  `{ aplicaciones: FilaImportarAplicacionDto[] }` ya parseado y validado por el navegador;
  procesa cada fila de forma independiente y devuelve el resumen.
- Ambas rutas `GET` van antes de `:id` en el controller (mismo motivo documentado ya en el
  propio controller para `valores-stack-tecnico`).

## Acceptance criteria

- AC1: Given el catálogo tiene N aplicaciones, When se llama `GET
  /platform/aplicaciones/exportar`, Then el `.xlsx` devuelto tiene N filas con las columnas
  nombre/descripción/repositorio/stack técnico/activo.
- AC2: Given ninguna aplicación con ese nombre existe todavía, When se importa una fila con
  ese nombre, Then se crea una `Aplicacion` nueva.
- AC3: Given una aplicación con ese nombre ya existe, When se importa una fila con el mismo
  nombre pero otros datos, Then se actualiza esa aplicación (no se duplica, ni se crea una
  segunda con el mismo nombre).
- AC4: Given una fila sin `nombre` (vacío), When se importa junto con otras filas válidas,
  Then esa fila queda reportada en `errores` y las demás filas válidas del mismo archivo se
  procesan igual.
- AC5: Given `stackTecnico` viene como `"NestJS, Prisma, PostgreSQL"` en una celda, When se
  importa esa fila, Then la `Aplicacion` resultante tiene `stackTecnico: ["NestJS", "Prisma",
  "PostgreSQL"]`.
- AC6: Given un admin de plataforma con solo `platform.aplicaciones.ver` (sin `.gestionar`),
  When llama `POST /platform/aplicaciones/importar`, Then responde 403; `GET .../exportar` y
  `GET .../plantilla` sí responden 200 para ese mismo admin.

## Points to clarify

- **decisión diferida** — extender el alcance a Conexiones/Objetos de BD/Documentos vía hojas
  adicionales del mismo `.xlsx`, si el catálogo plano de solo `Aplicacion` resulta insuficiente
  en la práctica. Confirmado vía `AskUserQuestion` (ver Clarifications).
- **suposición tomada** — `activo` se representa en el Excel como texto `"SI"`/`"NO"` (mismo
  formato que los booleanos de notificaciones de Cliente). *Base:* precedente exacto ya en el
  proyecto. *Riesgo:* bajo — si el usuario prefiriera `true`/`false` literal, es un cambio
  cosmético en el parser del frontend, no en el contrato del backend.
- **suposición tomada** — una celda de `activo` vacía en una fila que actualiza una aplicación
  ya existente NO toca el `activo` actual de esa aplicación (solo los campos con valor
  explícito en la fila se incluyen en el update, mismo patrón `datosComunes` de
  `ClientesService.importarFila`). *Base:* evita que una fila incompleta desactive sin
  querer una aplicación ya documentada. *Riesgo:* bajo — una celda vacía a propósito para
  "no tocar este campo" es justamente el comportamiento esperado por quien ya usó el
  importador de Clientes.

## Clarifications

### 2027-01-02

- **Q: ¿El Excel abarca solo el catálogo de `Aplicacion`, o también Conexiones/Objetos de
  BD/Documentos vía hojas adicionales?**
  **Decisión:** Solo `Aplicacion` (nombre/descripción/repositorio/stack técnico/activo).
  **Por qué:** mismo patrón ya probado de Clientes/Productos/Gastos Menores (una sola hoja);
  extenderlo a las 4 tablas hijas de `Aplicacion` no tiene precedente de importador multi-hoja
  en el proyecto y queda como decisión diferida, no descartada.

- **Q: ¿Reimportar un nombre ya existente actualiza (upsert) o rechaza la fila?**
  **Decisión:** Actualiza (upsert por `nombre`).
  **Por qué:** mismo patrón que Productos (upsert por `código`, la columna `@unique` real del
  modelo) — `Aplicacion.nombre` cumple ese mismo rol acá, a diferencia de `Cliente` que no
  tiene ninguna columna única real.

- **Q: ¿Cómo se representa `stackTecnico` (array) en una celda del Excel?**
  **Decisión:** Una sola celda, valores separados por coma.
  **Por qué:** mismo formato que ya usa la exportación de Productos para códigos de barra de
  variantes (`join(', ')`), aunque ahí es solo de salida — acá también se parsea al importar
  (`split(',').map(trim)`).
