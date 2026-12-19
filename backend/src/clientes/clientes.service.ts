import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ClientesRepository } from './clientes.repository';
import { ListasPrecioRepository } from '../listas-precio/listas-precio.repository';
import { CategoriasClienteRepository } from '../categorias-cliente/categorias-cliente.repository';
import { TerminosPagoRepository } from '../terminos-pago/terminos-pago.repository';
import { EventBusService } from '../event-bus/event-bus.service';
import { EVENTOS } from '../event-bus/events';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { EnviarEstadoCuentaDto } from './dto/enviar-estado-cuenta.dto';
import { ImportarClientesDto, FilaImportarClienteDto } from './dto/importar-clientes.dto';
import { ListadoQueryDto } from '../common/dto/listado-query.dto';
import { paginar } from '../common/types/pagina-resultado';
import { PrismaService } from '../prisma/prisma.service';
import { EmailChannel } from '../notificaciones/canales/email.channel';
import { WhatsAppChannel } from '../notificaciones/canales/whatsapp.channel';
import { resolverPersonalizacionDocumento } from '../common/impresion/resolver-personalizacion-documento';
import { generarEstadoCuentaPdf, LineaEstadoCuentaPdf } from '../common/pdf/estado-cuenta-pdf';
import { construirEmailEstadoCuentaHtml } from './construir-email-estado-cuenta-html';
import { ConfiguracionesService } from '../configuraciones/configuraciones.service';
import { CONFIGURACIONES_BASE } from '../tenants/roles-base';
import { generarExcel } from '../reportes/exportadores/excel-exportador';
import type { ArchivoGenerado } from '../reportes/reportes.service';

export interface ResumenImportacionClientes {
  creados: number;
  actualizados: number;
  errores: { fila: number; nombre: string; mensaje: string }[];
}

/** Compartidas por exportar() y plantilla() — mismos encabezados que reconoce `COLUMNAS` en importar-clientes-excel.ts (frontend). */
const COLUMNAS_CLIENTE = [
  { header: 'Nombre', key: 'nombre', width: 28 },
  { header: 'Tipo', key: 'tipo' },
  { header: 'RNC/Cédula', key: 'rncCedula', width: 16 },
  { header: 'Email', key: 'email', width: 24 },
  { header: 'Teléfono', key: 'telefono' },
  { header: 'Dirección', key: 'direccion', width: 28 },
  { header: 'Nombre de contacto', key: 'nombreContacto', width: 20 },
  { header: 'Teléfono secundario', key: 'telefonoSecundario' },
  { header: 'Límite de crédito', key: 'limiteCredito' },
  { header: 'Categoría', key: 'categoria', width: 18 },
  { header: 'Lista de precio', key: 'listaPrecio', width: 18 },
  { header: 'Término de pago', key: 'terminoPago', width: 18 },
  { header: 'Plazo de pago (días)', key: 'plazoPagoDias' },
  { header: 'Comprobante fiscal', key: 'comprobanteFiscalPorDefecto', width: 18 },
  { header: 'Condición de pago', key: 'condicionPagoPorDefecto', width: 16 },
  { header: 'Notif. Email', key: 'notificacionesEmailHabilitadas' },
  { header: 'Notif. WhatsApp', key: 'notificacionesWhatsappHabilitadas' },
];

export interface LineaEstadoCuenta {
  id: string;
  numero: string | null;
  ncf: string | null;
  tipoFactura: string;
  fecha: Date;
  total: number;
  pagada: boolean;
  saldoPendiente: number;
}

export interface EstadoCuentaCliente {
  cliente: { id: string; nombre: string; rncCedula: string | null; email: string | null; telefono: string | null };
  desde: Date | null;
  hasta: Date | null;
  facturas: LineaEstadoCuenta[];
  totalFacturado: number;
  totalPagado: number;
  saldoPendiente: number;
}

@Injectable()
export class ClientesService {
  constructor(
    private readonly clientesRepository: ClientesRepository,
    private readonly listasPrecioRepository: ListasPrecioRepository,
    private readonly categoriasClienteRepository: CategoriasClienteRepository,
    private readonly terminosPagoRepository: TerminosPagoRepository,
    private readonly eventBus: EventBusService,
    private readonly prisma: PrismaService,
    private readonly emailChannel: EmailChannel,
    private readonly whatsAppChannel: WhatsAppChannel,
    private readonly configuracionesService: ConfiguracionesService,
  ) {}

  async crear(dto: CrearClienteDto, tenantId: string) {
    // findUniqueOrThrow tenant-scoped: si listaPrecioId/categoriaId es de otro tenant, 404 —
    // mismo patrón de prevención de IDOR ya documentado para FKs cliente-suministradas.
    if (dto.listaPrecioId) {
      await this.listasPrecioRepository.buscarPorId(dto.listaPrecioId);
    }
    if (dto.categoriaId) {
      await this.categoriasClienteRepository.buscarPorId(dto.categoriaId);
    }
    // Parámetro "Plazo de pago por defecto" (catálogo de configuraciones) —
    // si el cliente no trae plazoPagoDias explícito (ni Término de Pago, que
    // lo precarga en el frontend sin reemplazarlo nunca), antes caía al
    // default hardcodeado de la columna (30), ignorando lo que el tenant
    // configuró. Solo aplica al crear — nunca pisa un valor ya guardado.
    const plazoPagoDias = dto.plazoPagoDias ?? Number(await this.configuracionesService.buscarValor('PLAZO_PAGO_DIAS', tenantId, CONFIGURACIONES_BASE.PLAZO_PAGO_DIAS));
    const cliente = await this.clientesRepository.crear({ ...dto, plazoPagoDias }, tenantId);
    this.eventBus.emit(EVENTOS.CLIENTE_CREADO, { tenantId, clienteId: cliente.id });
    return cliente;
  }

  async listar(query: ListadoQueryDto) {
    const { pagina, tamanoPagina, skip, take } = paginar(query.pagina, query.tamanoPagina);
    const [datos, total] = await this.clientesRepository.listar({ skip, take, busqueda: query.busqueda });
    return { datos, total, pagina, tamanoPagina };
  }

  buscarPorId(id: string) {
    return this.clientesRepository.buscarPorId(id);
  }

  buscarConsumidorFinal() {
    return this.clientesRepository.buscarConsumidorFinal();
  }

  async actualizar(id: string, dto: Partial<CrearClienteDto>) {
    if (dto.listaPrecioId) {
      await this.listasPrecioRepository.buscarPorId(dto.listaPrecioId);
    }
    if (dto.categoriaId) {
      await this.categoriasClienteRepository.buscarPorId(dto.categoriaId);
    }
    return this.clientesRepository.actualizar(id, dto);
  }

  /**
   * Todas las facturas del cliente en el período (crédito y contado,
   * pagadas y pendientes) + el saldo actual — no solo lo que debe (eso
   * ya lo cubre Cuentas por Cobrar, que es global, no por cliente).
   */
  async estadoCuenta(id: string, desde?: string, hasta?: string): Promise<EstadoCuentaCliente> {
    const cliente = await this.clientesRepository.buscarPorId(id);
    const desdeDate = desde ? new Date(desde) : undefined;
    const hastaDate = hasta ? new Date(hasta) : undefined;

    const facturas = await this.clientesRepository.buscarFacturasParaEstadoCuenta(id, desdeDate, hastaDate);
    const pendientes = facturas.filter((f) => !f.pagada);
    const pagos = await this.clientesRepository.sumaPagosPorFacturas(pendientes.map((f) => f.id));
    const pagadoPorFactura = new Map(pagos.map((p) => [p.facturaId, Number(p._sum.monto ?? 0)]));

    const lineas: LineaEstadoCuenta[] = facturas.map((f) => {
      const total = Number(f.total);
      const pagado = f.pagada ? total : (pagadoPorFactura.get(f.id) ?? 0);
      return {
        id: f.id,
        numero: f.numero,
        ncf: f.ncf,
        tipoFactura: f.tipoFactura,
        fecha: f.fecha,
        total,
        pagada: f.pagada,
        saldoPendiente: total - pagado,
      };
    });

    const totalFacturado = lineas.reduce((acc, l) => acc + l.total, 0);
    const saldoPendiente = lineas.reduce((acc, l) => acc + l.saldoPendiente, 0);

    return {
      cliente: { id: cliente.id, nombre: cliente.nombre, rncCedula: cliente.rncCedula, email: cliente.email, telefono: cliente.telefono },
      desde: desdeDate ?? null,
      hasta: hastaDate ?? null,
      facturas: lineas,
      totalFacturado,
      totalPagado: totalFacturado - saldoPendiente,
      saldoPendiente,
    };
  }

  async estadoCuentaPdf(id: string, tenantId: string, desde?: string, hasta?: string): Promise<Buffer> {
    const estadoCuenta = await this.estadoCuenta(id, desde, hasta);
    const personalizacion = await resolverPersonalizacionDocumento(this.prisma, tenantId);
    const lineasPdf: LineaEstadoCuentaPdf[] = estadoCuenta.facturas.map((f) => ({
      numero: f.numero,
      ncf: f.ncf,
      tipoFactura: f.tipoFactura,
      fecha: f.fecha,
      total: f.total,
      saldoPendiente: f.saldoPendiente,
    }));
    return generarEstadoCuentaPdf({
      cliente: {
        nombre: estadoCuenta.cliente.nombre,
        rncCedula: estadoCuenta.cliente.rncCedula ?? undefined,
        email: estadoCuenta.cliente.email ?? undefined,
        telefono: estadoCuenta.cliente.telefono ?? undefined,
      },
      emisor: personalizacion.emisor,
      logo: personalizacion.logo,
      notaPie: personalizacion.notaPie,
      desde: estadoCuenta.desde,
      hasta: estadoCuenta.hasta,
      facturas: lineasPdf,
      totalFacturado: estadoCuenta.totalFacturado,
      totalPagado: estadoCuenta.totalPagado,
      saldoPendiente: estadoCuenta.saldoPendiente,
    });
  }

  /**
   * Envío manual (no hay automático para esto, a diferencia de
   * "factura_creada") — llama a EmailChannel/WhatsAppChannel directo,
   * sin pasar por NotificacionesService/NotificacionPlantilla, mismo
   * criterio que CategoriasIncentivoService.enviarResumen: es un reporte
   * puntual, no tiene sentido exigirle al tenant que configure una
   * plantilla antes de poder usar esto. Por WhatsApp va solo el resumen
   * en texto — ese canal no soporta adjuntar el PDF (ver WhatsAppChannel).
   */
  async enviarEstadoCuenta(id: string, tenantId: string, dto: EnviarEstadoCuentaDto) {
    const estadoCuenta = await this.estadoCuenta(id, dto.desde, dto.hasta);
    const periodoTexto =
      estadoCuenta.desde || estadoCuenta.hasta
        ? `${estadoCuenta.desde?.toLocaleDateString('es-DO') ?? 'inicio'} — ${estadoCuenta.hasta?.toLocaleDateString('es-DO') ?? 'hoy'}`
        : 'Histórico completo';

    let enviado: boolean;
    if (dto.canal === 'EMAIL') {
      const pdf = await this.estadoCuentaPdf(id, tenantId, dto.desde, dto.hasta);
      const cuerpo = construirEmailEstadoCuentaHtml({
        clienteNombre: estadoCuenta.cliente.nombre,
        periodoTexto,
        totalFacturado: estadoCuenta.totalFacturado,
        totalPagado: estadoCuenta.totalPagado,
        saldoPendiente: estadoCuenta.saldoPendiente,
        cantidadFacturas: estadoCuenta.facturas.length,
      });
      enviado = await this.emailChannel.enviar(
        dto.destinatario,
        'Estado de cuenta',
        cuerpo,
        [{ filename: 'estado-de-cuenta.pdf', content: pdf }],
        tenantId,
      );
    } else {
      const mensaje = [
        `📄 *Estado de cuenta* — ${estadoCuenta.cliente.nombre}`,
        `Período: ${periodoTexto}`,
        `Total facturado: RD$ ${estadoCuenta.totalFacturado.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`,
        `Total pagado: RD$ ${estadoCuenta.totalPagado.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`,
        `*Saldo pendiente: RD$ ${estadoCuenta.saldoPendiente.toLocaleString('es-DO', { minimumFractionDigits: 2 })}*`,
      ].join('\n');
      enviado = await this.whatsAppChannel.enviar(dto.destinatario, 'Estado de cuenta', mensaje, tenantId);
    }

    if (!enviado) {
      throw new ServiceUnavailableException(
        dto.canal === 'EMAIL'
          ? 'No se pudo enviar el email — revisá la configuración SMTP en Plataforma.'
          : 'No se pudo enviar el WhatsApp — revisá la configuración de Twilio en Integraciones o en Plataforma.',
      );
    }
    return { enviado: true };
  }

  /** Cargador de clientes desde Excel — exporta el catálogo real y sirve también de plantilla (mismo criterio que ProductosService.exportar). */
  async exportar(): Promise<ArchivoGenerado> {
    const clientes = await this.clientesRepository.exportarDatos();
    const filas = clientes.map((c) => ({
      nombre: c.nombre,
      tipo: c.tipo,
      rncCedula: c.rncCedula ?? '',
      email: c.email ?? '',
      telefono: c.telefono ?? '',
      direccion: c.direccion ?? '',
      nombreContacto: c.nombreContacto ?? '',
      telefonoSecundario: c.telefonoSecundario ?? '',
      limiteCredito: Number(c.limiteCredito).toFixed(2),
      categoria: c.categoria?.nombre ?? '',
      listaPrecio: c.listaPrecio?.nombre ?? '',
      terminoPago: c.terminoPago?.nombre ?? '',
      plazoPagoDias: c.plazoPagoDias.toString(),
      comprobanteFiscalPorDefecto: c.comprobanteFiscalPorDefecto ?? '',
      condicionPagoPorDefecto: c.condicionPagoPorDefecto ?? '',
      notificacionesEmailHabilitadas: c.notificacionesEmailHabilitadas ? 'SI' : 'NO',
      notificacionesWhatsappHabilitadas: c.notificacionesWhatsappHabilitadas ? 'SI' : 'NO',
    }));

    const buffer = await generarExcel('Clientes', COLUMNAS_CLIENTE, filas);
    return {
      buffer,
      nombreArchivo: 'clientes.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  /**
   * Plantilla de importación — mismas columnas que `exportar()`, pero con
   * filas de ejemplo fijas (no datos reales del tenant) para ilustrar los
   * valores válidos de los enums/catálogos. `listaPrecio` queda vacío en
   * ambos ejemplos a propósito: a diferencia de Categoría/Término de Pago,
   * nunca se auto-crea — un nombre de ejemplo ahí induciría a error.
   */
  async plantilla(): Promise<ArchivoGenerado> {
    const filas = [
      {
        nombre: 'Juan Pérez',
        tipo: 'PERSONA_FISICA',
        rncCedula: '001-1234567-8',
        email: 'juan.perez@ejemplo.com',
        telefono: '809-555-0101',
        direccion: 'Calle Principal #12, Santiago',
        nombreContacto: '',
        telefonoSecundario: '',
        limiteCredito: '0.00',
        categoria: 'Minorista',
        listaPrecio: '',
        terminoPago: 'Contado',
        plazoPagoDias: '0',
        comprobanteFiscalPorDefecto: 'CONSUMO',
        condicionPagoPorDefecto: 'CONTADO',
        notificacionesEmailHabilitadas: 'SI',
        notificacionesWhatsappHabilitadas: 'SI',
      },
      {
        nombre: 'Constructora Ejemplo SRL',
        tipo: 'PERSONA_JURIDICA',
        rncCedula: '101-88231-4',
        email: 'contacto@constructoraejemplo.com',
        telefono: '809-555-0202',
        direccion: 'Av. Independencia #45, Santo Domingo',
        nombreContacto: 'María Rodríguez',
        telefonoSecundario: '809-555-0303',
        limiteCredito: '50000.00',
        categoria: 'Mayorista',
        listaPrecio: '',
        terminoPago: '30 días',
        plazoPagoDias: '30',
        comprobanteFiscalPorDefecto: 'CREDITO_FISCAL',
        condicionPagoPorDefecto: 'CREDITO',
        notificacionesEmailHabilitadas: 'SI',
        notificacionesWhatsappHabilitadas: 'NO',
      },
    ];

    const buffer = await generarExcel('Plantilla Clientes', COLUMNAS_CLIENTE, filas);
    return {
      buffer,
      nombreArchivo: 'plantilla-clientes.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  /**
   * Cargador de clientes desde Excel — cada fila se procesa de forma
   * independiente (un error en una no aborta las demás). A diferencia de
   * Productos (upsert por `codigo`, clave única real), `Cliente` no tiene
   * ninguna columna única — la resolución de "ya existe" es por
   * prioridad explícita: RNC/Cédula primero, email después, teléfono al
   * final; el primero que coincide con un cliente YA existente del
   * tenant gana la actualización. Si ninguno coincide (o la fila no trae
   * ninguno de los tres), se crea un cliente nuevo siempre — decisión
   * explícita del usuario, no un default inventado.
   */
  async importar(dto: ImportarClientesDto, tenantId: string): Promise<ResumenImportacionClientes> {
    const resumen: ResumenImportacionClientes = { creados: 0, actualizados: 0, errores: [] };

    for (let i = 0; i < dto.clientes.length; i++) {
      const fila = dto.clientes[i];
      try {
        await this.importarFila(fila, tenantId, resumen);
      } catch (err) {
        resumen.errores.push({ fila: i + 2, nombre: fila.nombre, mensaje: err instanceof Error ? err.message : 'Error desconocido' });
      }
    }

    return resumen;
  }

  private async importarFila(fila: FilaImportarClienteDto, tenantId: string, resumen: ResumenImportacionClientes) {
    let categoriaId: string | undefined;
    if (fila.categoria) {
      const existente = await this.categoriasClienteRepository.buscarPorNombre(fila.categoria);
      categoriaId = existente ? existente.id : (await this.categoriasClienteRepository.crear({ nombre: fila.categoria }, tenantId)).id;
    }

    let listaPrecioId: string | undefined;
    if (fila.listaPrecio) {
      const existente = await this.listasPrecioRepository.buscarPorNombre(fila.listaPrecio);
      if (!existente) throw new Error(`Lista de precio "${fila.listaPrecio}" no existe — creala primero en Precios → Listas de Precio`);
      listaPrecioId = existente.id;
    }

    let terminoPagoId: string | undefined;
    if (fila.terminoPago) {
      const existente = await this.terminosPagoRepository.buscarPorNombre(fila.terminoPago);
      terminoPagoId = existente
        ? existente.id
        : (await this.terminosPagoRepository.crear({ nombre: fila.terminoPago, dias: fila.plazoPagoDias ?? 30 }, tenantId)).id;
    }

    // Prioridad de dedup: rncCedula > email > teléfono — ver docstring de `importar`.
    let existente = fila.rncCedula ? await this.clientesRepository.buscarPorRncCedula(fila.rncCedula) : null;
    if (!existente && fila.email) existente = await this.clientesRepository.buscarPorEmail(fila.email);
    if (!existente && fila.telefono) existente = await this.clientesRepository.buscarPorTelefono(fila.telefono);

    const datosComunes = {
      nombre: fila.nombre,
      ...(fila.rncCedula !== undefined ? { rncCedula: fila.rncCedula } : {}),
      ...(fila.email !== undefined ? { email: fila.email } : {}),
      ...(fila.telefono !== undefined ? { telefono: fila.telefono } : {}),
      ...(fila.direccion !== undefined ? { direccion: fila.direccion } : {}),
      ...(fila.nombreContacto !== undefined ? { nombreContacto: fila.nombreContacto } : {}),
      ...(fila.telefonoSecundario !== undefined ? { telefonoSecundario: fila.telefonoSecundario } : {}),
      ...(fila.limiteCredito !== undefined ? { limiteCredito: fila.limiteCredito } : {}),
      ...(categoriaId !== undefined ? { categoriaId } : {}),
      ...(listaPrecioId !== undefined ? { listaPrecioId } : {}),
      ...(terminoPagoId !== undefined ? { terminoPagoId } : {}),
      ...(fila.plazoPagoDias !== undefined ? { plazoPagoDias: fila.plazoPagoDias } : {}),
      ...(fila.comprobanteFiscalPorDefecto !== undefined ? { comprobanteFiscalPorDefecto: fila.comprobanteFiscalPorDefecto } : {}),
      ...(fila.condicionPagoPorDefecto !== undefined ? { condicionPagoPorDefecto: fila.condicionPagoPorDefecto } : {}),
      ...(fila.notificacionesEmailHabilitadas !== undefined ? { notificacionesEmailHabilitadas: fila.notificacionesEmailHabilitadas } : {}),
      ...(fila.notificacionesWhatsappHabilitadas !== undefined ? { notificacionesWhatsappHabilitadas: fila.notificacionesWhatsappHabilitadas } : {}),
    };

    if (existente) {
      await this.actualizar(existente.id, datosComunes);
      resumen.actualizados++;
    } else {
      await this.crear({ tipo: fila.tipo ?? 'PERSONA_FISICA', ...datosComunes }, tenantId);
      resumen.creados++;
    }
  }
}
