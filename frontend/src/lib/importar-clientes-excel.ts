export interface FilaClienteImportada {
  nombre: string;
  tipo?: string;
  rncCedula?: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  nombreContacto?: string;
  telefonoSecundario?: string;
  limiteCredito?: number;
  categoria?: string;
  listaPrecio?: string;
  terminoPago?: string;
  plazoPagoDias?: number;
  comprobanteFiscalPorDefecto?: string;
  condicionPagoPorDefecto?: string;
  notificacionesEmailHabilitadas?: boolean;
  notificacionesWhatsappHabilitadas?: boolean;
  errores: string[];
}

type ClaveFila = keyof Omit<FilaClienteImportada, 'errores'>;

/** Mismos encabezados que produce GET /clientes/exportar — ver docstring de parsearYValidarExcelProductos para el porqué de ExcelJS en vez de xlsx/SheetJS. */
const COLUMNAS: Record<string, ClaveFila> = {
  'nombre': 'nombre',
  'tipo': 'tipo',
  'rnc/cédula': 'rncCedula',
  'rnc/cedula': 'rncCedula',
  'rnc': 'rncCedula',
  'cédula': 'rncCedula',
  'cedula': 'rncCedula',
  'email': 'email',
  'correo': 'email',
  'teléfono': 'telefono',
  'telefono': 'telefono',
  'dirección': 'direccion',
  'direccion': 'direccion',
  'nombre de contacto': 'nombreContacto',
  'teléfono secundario': 'telefonoSecundario',
  'telefono secundario': 'telefonoSecundario',
  'límite de crédito': 'limiteCredito',
  'limite de credito': 'limiteCredito',
  'categoría': 'categoria',
  'categoria': 'categoria',
  'lista de precio': 'listaPrecio',
  'término de pago': 'terminoPago',
  'termino de pago': 'terminoPago',
  'plazo de pago (días)': 'plazoPagoDias',
  'plazo de pago (dias)': 'plazoPagoDias',
  'plazo de pago': 'plazoPagoDias',
  'comprobante fiscal': 'comprobanteFiscalPorDefecto',
  'condición de pago': 'condicionPagoPorDefecto',
  'condicion de pago': 'condicionPagoPorDefecto',
  'notif. email': 'notificacionesEmailHabilitadas',
  'notif email': 'notificacionesEmailHabilitadas',
  'notif. whatsapp': 'notificacionesWhatsappHabilitadas',
  'notif whatsapp': 'notificacionesWhatsappHabilitadas',
};

const ALIAS_TIPO: Record<string, string> = {
  FISICA: 'PERSONA_FISICA',
  PERSONA_FISICA: 'PERSONA_FISICA',
  JURIDICA: 'PERSONA_JURIDICA',
  PERSONA_JURIDICA: 'PERSONA_JURIDICA',
};

const TIPOS_COMPROBANTE = ['CONSUMO', 'CREDITO_FISCAL', 'REGIMEN_ESPECIAL', 'GUBERNAMENTAL'];
const CONDICIONES_PAGO = ['CONTADO', 'CREDITO'];

function normalizarEncabezado(valor: unknown): string {
  return String(valor ?? '').trim().toLowerCase();
}

function celdaTexto(valor: unknown): string | undefined {
  const texto = String(valor ?? '').trim();
  return texto || undefined;
}

function celdaNumero(valor: unknown): number | undefined {
  if (valor === null || valor === undefined || valor === '') return undefined;
  const numero = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(numero) ? numero : NaN;
}

function celdaBooleana(valor: unknown): boolean | undefined {
  const texto = celdaTexto(valor)?.toUpperCase();
  if (texto === undefined) return undefined;
  if (['SI', 'SÍ', 'TRUE', '1', 'YES'].includes(texto)) return true;
  if (['NO', 'FALSE', '0'].includes(texto)) return false;
  return undefined; // valor no reconocido — se valida/reporta aparte, se ignora como "no vino"
}

/**
 * Parsea el .xlsx de clientes en el navegador — mismo criterio que
 * `parsearYValidarExcelProductos` (ExcelJS, import dinámico, validación
 * completa ANTES de mandar nada al backend). A diferencia de Productos,
 * `Cliente` no tiene una clave única — el duplicado dentro del MISMO
 * archivo solo se puede detectar quando dos filas comparten RNC/Cédula o
 * email no vacíos (teléfono no se usa para esto: es la prioridad más
 * baja de dedup y más propenso a coincidir por error de tipeo).
 */
export async function parsearYValidarExcelClientes(archivo: File): Promise<FilaClienteImportada[]> {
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

  const filas: FilaClienteImportada[] = [];
  for (let i = 2; i <= hoja.rowCount; i++) {
    const fila = hoja.getRow(i);
    if (fila.cellCount === 0 || fila.actualCellCount === 0) continue;

    const datos: Partial<Record<ClaveFila, unknown>> = {};
    encabezados.forEach((columna, colNumero) => {
      datos[columna] = fila.getCell(colNumero).value;
    });

    const limiteCredito = celdaNumero(datos.limiteCredito);
    const plazoPagoDias = celdaNumero(datos.plazoPagoDias);
    const filaCliente: FilaClienteImportada = {
      nombre: celdaTexto(datos.nombre) ?? '',
      tipo: ALIAS_TIPO[celdaTexto(datos.tipo)?.toUpperCase().replace(/\s+/g, '_') ?? ''],
      rncCedula: celdaTexto(datos.rncCedula),
      email: celdaTexto(datos.email),
      telefono: celdaTexto(datos.telefono),
      direccion: celdaTexto(datos.direccion),
      nombreContacto: celdaTexto(datos.nombreContacto),
      telefonoSecundario: celdaTexto(datos.telefonoSecundario),
      limiteCredito,
      categoria: celdaTexto(datos.categoria),
      listaPrecio: celdaTexto(datos.listaPrecio),
      terminoPago: celdaTexto(datos.terminoPago),
      plazoPagoDias,
      comprobanteFiscalPorDefecto: celdaTexto(datos.comprobanteFiscalPorDefecto)?.toUpperCase().replace(/\s+/g, '_'),
      condicionPagoPorDefecto: celdaTexto(datos.condicionPagoPorDefecto)?.toUpperCase(),
      notificacionesEmailHabilitadas: celdaBooleana(datos.notificacionesEmailHabilitadas),
      notificacionesWhatsappHabilitadas: celdaBooleana(datos.notificacionesWhatsappHabilitadas),
      errores: [],
    };

    if (!filaCliente.nombre) filaCliente.errores.push('Nombre vacío');
    const tipoCrudo = celdaTexto(datos.tipo);
    if (tipoCrudo && !filaCliente.tipo) filaCliente.errores.push(`Tipo "${tipoCrudo}" inválido (usá PERSONA_FISICA o PERSONA_JURIDICA)`);
    if (filaCliente.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(filaCliente.email)) filaCliente.errores.push('Email inválido');
    if (limiteCredito !== undefined && (Number.isNaN(limiteCredito) || limiteCredito < 0)) {
      filaCliente.errores.push('Límite de crédito inválido (debe ser un número mayor o igual a 0)');
    }
    if (plazoPagoDias !== undefined && (Number.isNaN(plazoPagoDias) || plazoPagoDias < 1 || !Number.isInteger(plazoPagoDias))) {
      filaCliente.errores.push('Plazo de pago inválido (debe ser un número entero mayor o igual a 1)');
    }
    if (filaCliente.comprobanteFiscalPorDefecto && !TIPOS_COMPROBANTE.includes(filaCliente.comprobanteFiscalPorDefecto)) {
      filaCliente.errores.push(`Comprobante fiscal "${filaCliente.comprobanteFiscalPorDefecto}" inválido`);
    }
    if (filaCliente.condicionPagoPorDefecto && !CONDICIONES_PAGO.includes(filaCliente.condicionPagoPorDefecto)) {
      filaCliente.errores.push(`Condición de pago "${filaCliente.condicionPagoPorDefecto}" inválida`);
    }
    const notifEmailCrudo = celdaTexto(datos.notificacionesEmailHabilitadas);
    if (notifEmailCrudo && filaCliente.notificacionesEmailHabilitadas === undefined) filaCliente.errores.push('Notif. Email inválido (usá SI o NO)');
    const notifWhatsappCrudo = celdaTexto(datos.notificacionesWhatsappHabilitadas);
    if (notifWhatsappCrudo && filaCliente.notificacionesWhatsappHabilitadas === undefined) filaCliente.errores.push('Notif. WhatsApp inválido (usá SI o NO)');

    filas.push(filaCliente);
  }

  const rncVistos = new Set<string>();
  const emailsVistos = new Set<string>();
  for (const fila of filas) {
    if (fila.rncCedula) {
      if (rncVistos.has(fila.rncCedula)) fila.errores.push('RNC/Cédula duplicado dentro del archivo');
      rncVistos.add(fila.rncCedula);
    }
    if (fila.email) {
      if (emailsVistos.has(fila.email)) fila.errores.push('Email duplicado dentro del archivo');
      emailsVistos.add(fila.email);
    }
  }

  return filas;
}
