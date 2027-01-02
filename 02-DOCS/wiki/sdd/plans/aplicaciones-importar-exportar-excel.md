---
slug: aplicaciones-importar-exportar-excel
status: approved
branch: feature/aplicaciones-mejoras
timestamp: 2027-01-02T00:30:00Z
type: plan
---

# Plan — Exportar/Importar el catálogo de Aplicaciones vía Excel

## §0 Global Constraints (verbatim — todo task la hereda)

- `Aplicacion.nombre` es la única columna `@unique` del modelo (`backend/prisma/schema.prisma`,
  línea 6136) — el upsert de importación se resuelve por esa columna exacta, nunca por múltiples
  campos de prioridad.
- Campos exportados/importados: `nombre` (string, requerido), `descripcion` (string, opcional),
  `repositorioUrl` (string, opcional), `stackTecnico` (celda única, valores separados por coma),
  `activo` (texto `"SI"`/`"NO"`, opcional — celda vacía no toca el valor existente al actualizar).
- **Ningún campo nuevo en `schema.prisma` — sin migración Prisma.**
- Reutiliza `generarExcel`/`ColumnaReporte` (`backend/src/reportes/exportadores/excel-exportador.ts`)
  para exportar/plantilla — **no** escribir un generador de `.xlsx` nuevo.
- Reutiliza `PlataformaAplicacionesRepository.buscarAplicacionPorNombre`,
  `.crearAplicacion`, `.actualizarAplicacion` ya existentes
  (`backend/src/plataforma-aplicaciones/plataforma-aplicaciones.repository.ts:43-56`) para el
  upsert de cada fila — no duplicar esa lógica.
- Permisos ya existentes, ningún permiso nuevo: `platform.aplicaciones.ver` (exportar, plantilla),
  `platform.aplicaciones.gestionar` (importar).
- El parseo/validación del `.xlsx` es 100% en el navegador (ExcelJS, import dinámico) — el backend
  recibe `{ aplicaciones: FilaImportarAplicacionDto[] }` como JSON, nunca `multipart/form-data`.
  Mismo patrón que `frontend/src/lib/importar-clientes-excel.ts` +
  `backend/src/clientes/dto/importar-clientes.dto.ts`.
- Las rutas `GET /platform/aplicaciones/exportar` y `GET /platform/aplicaciones/plantilla` se
  declaran **antes** de `GET /platform/aplicaciones/:id` en el controller (mismo motivo ya
  documentado ahí para `valores-stack-tecnico`: si no, Nest las matchea como un `:id` literal).
- Controller: `backend/src/plataforma-aplicaciones/plataforma-aplicaciones.controller.ts` ya usa
  `@Public()` + `@UseGuards(PlatformAuthGuard, PlatformPermissionsGuard)` a nivel de clase — las
  rutas nuevas heredan eso, solo necesitan su propio `@PlatformPermissions(...)`.
- Commits en español, autoría humana (Heriberto Gonzalez), sin co-autoría de IA, uno por tarea o
  grupo lógico de tareas relacionadas — mismo criterio que los ítems 1-3 ya cerrados en esta rama.

## 1. Context & constraints

Spec: `02-DOCS/wiki/sdd/specs/aplicaciones-importar-exportar-excel.md` (aprobado, 3 decisiones
confirmadas vía `AskUserQuestion`: alcance solo `Aplicacion`, upsert por nombre, `stackTecnico`
como celda separada por coma). Constitución del proyecto (`CLAUDE.md`): patrón
`Controller → Service → Repository`, `ListadoQueryDto`/`PaginaResultado<T>` para listados (no
aplica acá — exportar trae el catálogo completo, sin paginar, ver §7 Riesgos), nombres en español.

Precedente técnico ya existente y verificado en esta misma investigación (commits `fa8ee8c`/
`d1fe976`, rama `feature/importador-clientes-excel`, ya mergeada a `main`): tres importadores
idénticos en forma (Productos, Clientes, Gastos Menores), todos con la misma secuencia
exportar → plantilla → importar, el mismo generador de Excel compartido
(`backend/src/reportes/exportadores/excel-exportador.ts`), y el mismo patrón de parseo en el
navegador con resumen de `creados`/`actualizados`/`errores` por fila.

## 2. Architecture

```text
┌─────────────────────────────┐      GET  /platform/aplicaciones/exportar   ┌──────────────────────┐
│ AplicacionesListado.tsx     │ ───────────────────────────────────────────▶│ PlataformaAplicaciones│
│ (botón "Exportar")          │      GET  /platform/aplicaciones/plantilla  │ Controller            │
│                              │ ◀─────────────────────────────────────────│                        │
│ ImportarAplicacionesModal   │      POST /platform/aplicaciones/importar  │                        │
│  - input .xlsx               │ ───────────────────────────────────────────▶│                        │
│  - parsearYValidarExcel      │◀─────────────────────────────────────────│                        │
│    Aplicaciones() (navegador)│      resumen {creados,actualizados,errores}│                        │
└─────────────────────────────┘                                            └──────────┬─────────────┘
                                                                                        │
                                                                                        ▼
                                                                    PlataformaAplicacionesService
                                                                    .exportarAplicaciones()
                                                                    .plantillaAplicaciones()
                                                                    .importarAplicaciones()
                                                                                        │
                                                                                        ▼
                                                                    PlataformaAplicacionesRepository
                                                                    .exportarDatos() [nuevo]
                                                                    .buscarAplicacionPorNombre() [ya existe]
                                                                    .crearAplicacion() [ya existe]
                                                                    .actualizarAplicacion() [ya existe]
```

Tres piezas nuevas, cero piezas rediseñadas:

1. **Repositorio** — un método nuevo, `exportarDatos()` (lectura plana, sin paginar — catálogo
   chico de un solo dueño, igual razonamiento que `valoresStackTecnicoUnicos()` ya documentado en
   el mismo archivo).
2. **Servicio** — tres métodos nuevos (`exportarAplicaciones`, `plantillaAplicaciones`,
   `importarAplicaciones`), reusando los tres métodos de repositorio ya existentes para el upsert.
3. **Frontend** — un modal nuevo (`ImportarAplicacionesModal`) + un lib de parseo nuevo
   (`importar-aplicaciones-excel.ts`), insertados en la página de listado existente
   (`frontend/src/pages/plataforma/Aplicaciones.tsx`) — sin tocar el resto de esa página.

**Decisión de diseño que importa:** el `importarAplicaciones` del servicio reutiliza
`validarNombreDisponible`... **no** — al revés: el upsert de importación es deliberadamente *más
simple* que `crearAplicacion`/`actualizarAplicacion` (que rechazan un nombre duplicado con 400,
porque ahí el usuario está creando UNA aplicación a mano y un duplicado es un error de tipeo). En
el import, un nombre que ya existe es el camino feliz esperado (actualiza). Por eso
`importarFila` llama directo a `buscarAplicacionPorNombre` → si existe, `actualizarAplicacion`; si
no, `crearAplicacion` — sin pasar por `validarNombreDisponible` (que lanzaría 400 exactamente en
el caso que acá se quiere permitir).

## 3. Interfaces & contracts

**Repositorio — nuevo método:**

```ts
// backend/src/plataforma-aplicaciones/plataforma-aplicaciones.repository.ts
exportarDatos() {
  return this.prisma.aplicacion.findMany({ orderBy: { nombre: 'asc' } });
}
```

**DTO — nuevo archivo `dto/importar-aplicaciones.dto.ts`:**

```ts
export class FilaImportarAplicacionDto {
  @IsString() @MinLength(1)
  nombre: string;

  @IsOptional() @IsString()
  descripcion?: string;

  @IsOptional() @IsString()
  repositorioUrl?: string;

  @IsOptional() @IsArray() @IsString({ each: true })
  stackTecnico?: string[]; // ya viene partido por coma desde el frontend

  @IsOptional() @IsBoolean()
  activo?: boolean; // ya viene convertido de "SI"/"NO" desde el frontend
}

export class ImportarAplicacionesDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => FilaImportarAplicacionDto)
  aplicaciones: FilaImportarAplicacionDto[];
}
```

**Servicio — tres métodos nuevos:**

```ts
// backend/src/plataforma-aplicaciones/plataforma-aplicaciones.service.ts
async exportarAplicaciones(): Promise<ArchivoGenerado> {
  const aplicaciones = await this.repository.exportarDatos();
  const filas = aplicaciones.map((a) => ({
    nombre: a.nombre,
    descripcion: a.descripcion ?? '',
    repositorioUrl: a.repositorioUrl ?? '',
    stackTecnico: a.stackTecnico.join(', '),
    activo: a.activo ? 'SI' : 'NO',
  }));
  const buffer = await generarExcel('Aplicaciones', COLUMNAS_APLICACION, filas);
  return { buffer, nombreArchivo: 'aplicaciones.xlsx', mimeType: XLSX_MIME };
}

async plantillaAplicaciones(): Promise<ArchivoGenerado> {
  const filas = [
    { nombre: 'Sistema del Sol', descripcion: 'ERP de facturación', repositorioUrl: 'https://github.com/org/sistema-del-sol', stackTecnico: 'NestJS, Prisma, PostgreSQL, React', activo: 'SI' },
    { nombre: 'Tienda Online', descripcion: 'Plugin e-commerce del tenant', repositorioUrl: '', stackTecnico: 'React, Vite', activo: 'SI' },
  ];
  const buffer = await generarExcel('Plantilla Aplicaciones', COLUMNAS_APLICACION, filas);
  return { buffer, nombreArchivo: 'plantilla-aplicaciones.xlsx', mimeType: XLSX_MIME };
}

async importarAplicaciones(dto: ImportarAplicacionesDto): Promise<ResumenImportacionAplicaciones> {
  const resumen: ResumenImportacionAplicaciones = { creados: 0, actualizados: 0, errores: [] };
  for (let i = 0; i < dto.aplicaciones.length; i++) {
    const fila = dto.aplicaciones[i];
    try {
      const existente = await this.repository.buscarAplicacionPorNombre(fila.nombre);
      const datos = {
        nombre: fila.nombre,
        ...(fila.descripcion !== undefined ? { descripcion: fila.descripcion } : {}),
        ...(fila.repositorioUrl !== undefined ? { repositorioUrl: fila.repositorioUrl } : {}),
        ...(fila.stackTecnico !== undefined ? { stackTecnico: fila.stackTecnico } : {}),
        ...(fila.activo !== undefined ? { activo: fila.activo } : {}),
      };
      if (existente) {
        await this.repository.actualizarAplicacion(existente.id, datos);
        resumen.actualizados++;
      } else {
        await this.repository.crearAplicacion(datos);
        resumen.creados++;
      }
    } catch (err) {
      resumen.errores.push({ fila: i + 2, nombre: fila.nombre, mensaje: err instanceof Error ? err.message : 'Error desconocido' });
    }
  }
  return resumen;
}
```

`COLUMNAS_APLICACION` (`ColumnaReporte[]`): `nombre`, `descripcion`, `repositorioUrl`,
`stackTecnico`, `activo` — mismo orden en export/plantilla/import, igual a `COLUMNAS_CLIENTE`.

**Controller — tres rutas nuevas** (antes de `:id`, junto a `valores-stack-tecnico`):

```ts
@Get('exportar')
@PlatformPermissions('platform.aplicaciones.ver')
async exportar(@Res() res: Response) { /* set headers + res.send(buffer), igual a ClientesController.exportar */ }

@Get('plantilla')
@PlatformPermissions('platform.aplicaciones.ver')
async plantilla(@Res() res: Response) { /* idéntico patrón */ }

@Post('importar')
@PlatformPermissions('platform.aplicaciones.gestionar')
importar(@Body() dto: ImportarAplicacionesDto) {
  return this.service.importarAplicaciones(dto);
}
```

**Frontend — lib de parseo, `frontend/src/lib/importar-aplicaciones-excel.ts`:**

```ts
export interface FilaAplicacionImportada {
  nombre: string;
  descripcion?: string;
  repositorioUrl?: string;
  stackTecnico?: string[];
  activo?: boolean;
  errores: string[];
}
export async function parsearYValidarExcelAplicaciones(archivo: File): Promise<FilaAplicacionImportada[]>;
```

Mapeo de encabezados (insensible a mayúsculas/acentos, igual a `COLUMNAS` de
`importar-clientes-excel.ts`): `nombre`, `descripción`/`descripcion`, `repositorio`/`repositorio url`,
`stack técnico`/`stack tecnico`, `activo`. `stackTecnico` se parte por coma y se recorta (`trim`)
cada valor, descartando vacíos. `activo`: `"SI"/"SÍ"/"TRUE"/"1"` → `true`, `"NO"/"FALSE"/"0"` →
`false`, celda vacía → `undefined` (no se incluye en el PATCH/POST). Validación de fila: `nombre`
vacío → error; nombre duplicado **dentro del mismo archivo** → error en la segunda ocurrencia (igual
al patrón de `rncVistos`/`emailsVistos` en Clientes, acá un solo `Set<string>` de nombres).

**Frontend — modal, `frontend/src/components/organisms/ImportarAplicacionesModal/ImportarAplicacionesModal.tsx`:**
mismo esqueleto exacto que `ImportarClientesModal.tsx` (descargar plantilla, input `.xlsx`,
previsualización con tabla de errores, botón "Confirmar importación" deshabilitado si hay errores,
resumen final con `Badge`s de creados/actualizados/errores) — columnas de previsualización:
Nombre, Repositorio, Stack técnico, Activo, Errores.

## 4. Data model & flow

Sin migración — `Aplicacion.nombre/descripcion/repositorioUrl/stackTecnico/activo` ya existen
(`schema.prisma:6134-6153`). Flujo de una fila de importación:

```text
fila del .xlsx → parsearYValidarExcelAplicaciones (navegador, valida + parte stackTecnico)
             → POST /platform/aplicaciones/importar { aplicaciones: [...] }
             → class-validator (ImportarAplicacionesDto)
             → PlataformaAplicacionesService.importarAplicaciones
                 → buscarAplicacionPorNombre(fila.nombre)
                    existe    → actualizarAplicacion(id, datosConValorExplicito)
                    no existe → crearAplicacion(datos)
             → resumen { creados, actualizados, errores[] }
```

## 5. Testing strategy

| AC (spec) | Nivel | Qué prueba | Qué fakea |
| --- | --- | --- | --- |
| AC1 (exportar N filas) | unitario (service, mock repo) | `exportarAplicaciones` mapea cada campo correctamente, incl. `stackTecnico.join(', ')` y `activo` → `'SI'/'NO'` | `generarExcel` (no se testea el .xlsx binario acá, ya lo prueba Clientes) |
| AC2 (crea si no existe) | unitario + e2e | `importarAplicaciones` llama `crearAplicacion` cuando `buscarAplicacionPorNombre` devuelve `null` | — |
| AC3 (actualiza si existe) | unitario + e2e | llama `actualizarAplicacion` con el `id` existente, no duplica | — |
| AC4 (fila inválida no aborta el lote) | unitario + e2e | una fila con `nombre` vacío cae en `dto` (400 a nivel de esa fila vía `class-validator` en el arreglo completo — ver riesgo en §7) o, si pasa la validación de DTO, una fila cuyo `crearAplicacion` lanza por otro motivo queda en `errores` sin detener las demás | — |
| AC5 (stackTecnico parseado) | unitario (frontend lib) | `parsearYValidarExcelAplicaciones` parte `"NestJS, Prisma"` en `['NestJS', 'Prisma']` | — |
| AC6 (RBAC) | e2e | admin con solo `.ver` → 403 en `POST importar`, 200 en `GET exportar`/`GET plantilla` | — |

`stackTecnico`/`activo` se parsean y validan en el **frontend** antes de llegar al backend (§0) —
el backend los recibe ya tipados (`string[]`/`boolean`), así que AC5 es un test del lib de
frontend, no del DTO.

## 6. Sequencing & dependencies

| Orden | Pieza | Depende de |
| --- | --- | --- |
| 1 | `exportarDatos()` en el repositorio | — |
| 2 | `COLUMNAS_APLICACION` + `exportarAplicaciones`/`plantillaAplicaciones` en el servicio | 1 |
| 3 | Rutas `GET exportar`/`GET plantilla` en el controller | 2 |
| 4 | `ImportarAplicacionesDto` | — (paralelizable con 1-3) |
| 5 | `importarAplicaciones` en el servicio | 4, reutiliza métodos de repo ya existentes |
| 6 | Ruta `POST importar` en el controller | 5 |
| 7 | Tests unitarios (service) | 2, 5 |
| 8 | Tests e2e | 3, 6 |
| 9 | `importar-aplicaciones-excel.ts` (lib de parseo, frontend) | — (paralelizable con 1-8) |
| 10 | `ImportarAplicacionesModal.tsx` | 9 |
| 11 | Insertar modal + botón exportar en `Aplicaciones.tsx` (listado) | 6, 10 |
| 12 | Verificación manual en navegador | 11 |
| 13 | Cierre: lint + test + e2e completos, progress file, decisions.md, index.md | todo lo anterior |

## 7. Risks & open decisions

- **Riesgo — `ArrayMinSize`/`ValidateNested` de `class-validator` valida el arreglo completo antes
  de tocar el service.** Si UNA fila del arreglo `aplicaciones` falla su propio DTO (ej. `nombre`
  vacío, ya que `@MinLength(1)` lo rechaza), Nest devuelve 400 para **todo el POST**, no solo para
  esa fila — distinto del comportamiento "una fila mala no aborta el lote" que sí tiene Clientes.
  **Mitigación:** el frontend ya filtra esto (el botón "Confirmar importación" está deshabilitado
  mientras `filasConError.length > 0`, igual a Clientes) — en la práctica, una fila con `nombre`
  vacío nunca llega al backend. El AC4 se prueba entonces a nivel de `errores` que SÍ puede generar
  el service después del DTO (ej. una violación de constraint de Postgres en una fila rara) — la
  independencia fila-por-fila del *backend* es sobre errores post-validación, no sobre
  `nombre` vacío (que ya se filtró en el navegador). Documentar esto explícitamente en el progress
  file para que no se lea como una regresión frente a Clientes.
- **Riesgo — catálogo sin paginar en `exportarDatos()`.** Aceptado a propósito (igual a
  `valoresStackTecnicoUnicos()`, ya documentado ahí): es un catálogo de plataforma de un solo
  dueño, no un listado de miles de filas por tenant.
- **Decisión diferida (de la spec)** — extender a Conexiones/ObjetosBd/Documentos vía hojas
  adicionales, si el alcance actual resulta insuficiente en la práctica.

## Review Workload Forecast

| Dimensión | Pronóstico | Por qué |
| --- | --- | --- |
| Líneas cambiadas estimadas | ~450-550 | DTO + 3 métodos de repo/service + 3 rutas + lib de parseo + modal + tests (unit+e2e) |
| Archivos/áreas | ~9: repository, service, service.spec, dto nuevo, controller, lib nuevo, modal nuevo, e2e, página de listado | backend (repo/service/controller/tests) + frontend (lib/modal/página) |
| Riesgo | tier 1 máximo — sin auth/billing/CI/migraciones/secretos nuevos | mismo patrón ya probado 3 veces en el proyecto, reutiliza código existente |
| Entrega sugerida | single-pr (ya acumulado con los ítems 1-3 en la misma rama, un solo PR al cierre del backlog) | decisión ya tomada por el usuario al arrancar este backlog |

## Tasks

<!-- generated by tasks on 2027-01-02; IDs are stable, do not renumber -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 |  | Agregar `exportarDatos()` al repositorio + `COLUMNAS_APLICACION`/`exportarAplicaciones`/`plantillaAplicaciones` al servicio | `pnpm --filter ./backend exec tsc --noEmit` limpio; test unitario nuevo verde (mapeo de campos, incl. `stackTecnico.join(', ')` y `activo` → `'SI'/'NO'`) | — | AC1 | 1 |
| T002 |  | Rutas `GET /platform/aplicaciones/exportar` y `GET /platform/aplicaciones/plantilla` en el controller | request manual (o e2e) devuelve `.xlsx` con `Content-Type`/`Content-Disposition` correctos | T001 | AC1 | 1 |
| T003 | [P] | `ImportarAplicacionesDto`/`FilaImportarAplicacionDto` | `tsc --noEmit` limpio; `class-validator` rechaza fila sin `nombre` | — | AC2-AC5 | 1 |
| T004 |  | `importarAplicaciones` en el servicio (upsert por nombre vía `buscarAplicacionPorNombre`/`crearAplicacion`/`actualizarAplicacion`) | tests unitarios verdes: crea si no existe, actualiza si existe, fila con error no detiene las demás | T003 | AC2,AC3,AC4 | 1 |
| T005 |  | Ruta `POST /platform/aplicaciones/importar` en el controller | e2e: 200 con resumen `{creados,actualizados,errores}` | T002,T004 | AC2,AC3,AC4,AC6 | 1 |
| T006 |  | e2e completo: AC1-AC6 contra Postgres real | `pnpm --filter ./backend test:e2e` verde (suite de `plataforma-aplicaciones`) | T005 | AC1-AC6 | 1 |
| T007 | [P] | `frontend/src/lib/importar-aplicaciones-excel.ts` (`parsearYValidarExcelAplicaciones`) | test unitario (Vitest) verde: parte `stackTecnico` por coma, detecta nombre vacío/duplicado en el archivo | — | AC5 | 0 |
| T008 |  | `ImportarAplicacionesModal.tsx` (mismo esqueleto que `ImportarClientesModal`) | `pnpm --filter ./frontend exec tsc --noEmit` limpio | T007 | AC2-AC4 | 0 |
| T009 |  | Insertar botón "Exportar" + modal de importar en `Aplicaciones.tsx` (listado) + verificación manual en navegador | captura/confirmación manual: exportar descarga `.xlsx` real, importar un archivo editado actualiza el catálogo visible | T005,T008 | AC1-AC4,AC6 | 1 |
| T010 |  | Cierre: `pnpm lint` + `pnpm test` + `pnpm --filter ./backend test:e2e` completos; progress file; `decisions.md` si hubo alguna decisión no obvia; `index.md` | las tres suites en verde, todo documentado | T001-T009 | todos | — |
