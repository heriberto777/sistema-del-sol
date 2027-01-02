import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { parsearYValidarExcelAplicaciones } from './importar-aplicaciones-excel';

async function construirArchivo(filas: Record<string, unknown>[], encabezados: string[]): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const hoja = workbook.addWorksheet('Aplicaciones');
  hoja.addRow(encabezados);
  for (const fila of filas) {
    hoja.addRow(encabezados.map((encabezado) => fila[encabezado] ?? ''));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return {
    arrayBuffer: async () => buffer as ArrayBuffer,
  } as unknown as File;
}

const ENCABEZADOS = ['Nombre', 'Descripción', 'Repositorio', 'Stack técnico', 'Activo'];

describe('parsearYValidarExcelAplicaciones', () => {
  it('parte stackTecnico por coma y recorta cada valor', async () => {
    const archivo = await construirArchivo(
      [{ Nombre: 'Sistema del Sol', 'Stack técnico': 'NestJS,  Prisma , PostgreSQL' }],
      ENCABEZADOS,
    );

    const filas = await parsearYValidarExcelAplicaciones(archivo);

    expect(filas).toHaveLength(1);
    expect(filas[0].stackTecnico).toEqual(['NestJS', 'Prisma', 'PostgreSQL']);
    expect(filas[0].errores).toEqual([]);
  });

  it('convierte activo "SI"/"NO" a booleano', async () => {
    const archivo = await construirArchivo(
      [
        { Nombre: 'App Activa', Activo: 'SI' },
        { Nombre: 'App Inactiva', Activo: 'NO' },
      ],
      ENCABEZADOS,
    );

    const filas = await parsearYValidarExcelAplicaciones(archivo);

    expect(filas[0].activo).toBe(true);
    expect(filas[1].activo).toBe(false);
  });

  it('celda activo vacía queda undefined, sin error', async () => {
    const archivo = await construirArchivo([{ Nombre: 'App Sin Activo' }], ENCABEZADOS);

    const filas = await parsearYValidarExcelAplicaciones(archivo);

    expect(filas[0].activo).toBeUndefined();
    expect(filas[0].errores).toEqual([]);
  });

  it('marca error cuando el nombre viene vacío', async () => {
    const archivo = await construirArchivo([{ Nombre: '' }], ENCABEZADOS);

    const filas = await parsearYValidarExcelAplicaciones(archivo);

    expect(filas[0].errores).toContain('Nombre vacío');
  });

  it('marca error cuando dos filas del mismo archivo repiten el nombre', async () => {
    const archivo = await construirArchivo(
      [{ Nombre: 'Duplicada' }, { Nombre: 'Duplicada' }],
      ENCABEZADOS,
    );

    const filas = await parsearYValidarExcelAplicaciones(archivo);

    expect(filas[0].errores).toEqual([]);
    expect(filas[1].errores).toContain('Nombre duplicado dentro del archivo');
  });

  it('rechaza un archivo sin la columna Nombre', async () => {
    const archivo = await construirArchivo([{ Descripción: 'algo' }], ['Descripción']);

    await expect(parsearYValidarExcelAplicaciones(archivo)).rejects.toThrow('Nombre');
  });
});
