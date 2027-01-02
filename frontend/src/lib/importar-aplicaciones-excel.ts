export interface FilaAplicacionImportada {
  nombre: string;
  descripcion?: string;
  repositorioUrl?: string;
  stackTecnico?: string[];
  activo?: boolean;
  errores: string[];
}

type ClaveFila = keyof Omit<FilaAplicacionImportada, 'errores'>;

/** Mismos encabezados que produce GET /platform/aplicaciones/exportar. */
const COLUMNAS: Record<string, ClaveFila> = {
  'nombre': 'nombre',
  'descripción': 'descripcion',
  'descripcion': 'descripcion',
  'repositorio': 'repositorioUrl',
  'repositorio url': 'repositorioUrl',
  'stack técnico': 'stackTecnico',
  'stack tecnico': 'stackTecnico',
  'activo': 'activo',
};

function normalizarEncabezado(valor: unknown): string {
  return String(valor ?? '').trim().toLowerCase();
}

function celdaTexto(valor: unknown): string | undefined {
  const texto = String(valor ?? '').trim();
  return texto || undefined;
}

function celdaStackTecnico(valor: unknown): string[] | undefined {
  const texto = celdaTexto(valor);
  if (texto === undefined) return undefined;
  const valores = texto
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
  return valores.length > 0 ? valores : undefined;
}

function celdaBooleana(valor: unknown): boolean | undefined {
  const texto = celdaTexto(valor)?.toUpperCase();
  if (texto === undefined) return undefined;
  if (['SI', 'SÍ', 'TRUE', '1', 'YES'].includes(texto)) return true;
  if (['NO', 'FALSE', '0'].includes(texto)) return false;
  return undefined; // valor no reconocido — se valida/reporta aparte, se ignora como "no vino"
}

/**
 * Parsea el .xlsx de Aplicaciones en el navegador — mismo criterio que
 * `parsearYValidarExcelClientes` (ExcelJS, import dinámico, validación
 * completa ANTES de mandar nada al backend). `Aplicacion.nombre` es la
 * única columna `@unique` real del modelo, así que el dedup (dentro del
 * MISMO archivo) es simple: dos filas con el mismo nombre es un error.
 */
export async function parsearYValidarExcelAplicaciones(archivo: File): Promise<FilaAplicacionImportada[]> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load((await archivo.arrayBuffer()) as never);
  const hoja = workbook.worksheets[0];
  if (!hoja) throw new Error('El archivo no tiene ninguna hoja');

  const encabezados = new Map<number, ClaveFila>();
  hoja.getRow(1).eachCell((celda, colNumero) => {
    const columna = COLUMNAS[normalizarEncabezado(celda.value)];
    if (columna) encabezados.set(colNumero, columna);
  });
  if (![...encabezados.values()].includes('nombre')) {
    throw new Error('El archivo debe tener al menos la columna "Nombre"');
  }

  const filas: FilaAplicacionImportada[] = [];
  for (let i = 2; i <= hoja.rowCount; i++) {
    const fila = hoja.getRow(i);
    if (fila.cellCount === 0 || fila.actualCellCount === 0) continue;

    const datos: Partial<Record<ClaveFila, unknown>> = {};
    encabezados.forEach((columna, colNumero) => {
      datos[columna] = fila.getCell(colNumero).value;
    });

    const filaAplicacion: FilaAplicacionImportada = {
      nombre: celdaTexto(datos.nombre) ?? '',
      descripcion: celdaTexto(datos.descripcion),
      repositorioUrl: celdaTexto(datos.repositorioUrl),
      stackTecnico: celdaStackTecnico(datos.stackTecnico),
      activo: celdaBooleana(datos.activo),
      errores: [],
    };

    if (!filaAplicacion.nombre) filaAplicacion.errores.push('Nombre vacío');
    const activoCrudo = celdaTexto(datos.activo);
    if (activoCrudo && filaAplicacion.activo === undefined) filaAplicacion.errores.push('Activo inválido (usá SI o NO)');

    filas.push(filaAplicacion);
  }

  const nombresVistos = new Set<string>();
  for (const fila of filas) {
    if (fila.nombre) {
      if (nombresVistos.has(fila.nombre)) fila.errores.push('Nombre duplicado dentro del archivo');
      nombresVistos.add(fila.nombre);
    }
  }

  return filas;
}
