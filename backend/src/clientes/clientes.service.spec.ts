import { ServiceUnavailableException } from '@nestjs/common';
import { ClientesService } from './clientes.service';
import { ClientesRepository } from './clientes.repository';
import { ListasPrecioRepository } from '../listas-precio/listas-precio.repository';
import { CategoriasClienteRepository } from '../categorias-cliente/categorias-cliente.repository';
import { TerminosPagoRepository } from '../terminos-pago/terminos-pago.repository';
import { EventBusService } from '../event-bus/event-bus.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailChannel } from '../notificaciones/canales/email.channel';
import { WhatsAppChannel } from '../notificaciones/canales/whatsapp.channel';
import { ConfiguracionesService } from '../configuraciones/configuraciones.service';

const CLIENTE = { id: 'c1', nombre: 'Constructora Rivas', rncCedula: '101-88231-4', email: 'rivas@ejemplo.com', telefono: '+18095551234' };

describe('ClientesService', () => {
  let service: ClientesService;
  let repository: jest.Mocked<
    Pick<
      ClientesRepository,
      | 'buscarPorId'
      | 'buscarFacturasParaEstadoCuenta'
      | 'sumaPagosPorFacturas'
      | 'crear'
      | 'actualizar'
      | 'buscarPorRncCedula'
      | 'buscarPorEmail'
      | 'buscarPorTelefono'
    >
  >;
  let listasPrecioRepository: jest.Mocked<Pick<ListasPrecioRepository, 'buscarPorId' | 'buscarPorNombre'>>;
  let categoriasClienteRepository: jest.Mocked<Pick<CategoriasClienteRepository, 'buscarPorId' | 'buscarPorNombre' | 'crear'>>;
  let terminosPagoRepository: jest.Mocked<Pick<TerminosPagoRepository, 'buscarPorNombre' | 'crear'>>;
  let prisma: { tenant: { findUnique: jest.Mock }; configuracion: { findUnique: jest.Mock } };
  let emailChannel: jest.Mocked<Pick<EmailChannel, 'enviar'>>;
  let whatsAppChannel: jest.Mocked<Pick<WhatsAppChannel, 'enviar'>>;
  let configuracionesService: jest.Mocked<ConfiguracionesService>;

  beforeEach(() => {
    repository = {
      buscarPorId: jest.fn().mockResolvedValue(CLIENTE),
      buscarFacturasParaEstadoCuenta: jest.fn().mockResolvedValue([]),
      sumaPagosPorFacturas: jest.fn().mockResolvedValue([]),
      crear: jest.fn().mockResolvedValue(CLIENTE),
      actualizar: jest.fn().mockResolvedValue(CLIENTE),
      buscarPorRncCedula: jest.fn().mockResolvedValue(null),
      buscarPorEmail: jest.fn().mockResolvedValue(null),
      buscarPorTelefono: jest.fn().mockResolvedValue(null),
    };
    listasPrecioRepository = { buscarPorId: jest.fn(), buscarPorNombre: jest.fn().mockResolvedValue(null) };
    categoriasClienteRepository = { buscarPorId: jest.fn(), buscarPorNombre: jest.fn().mockResolvedValue(null), crear: jest.fn() };
    terminosPagoRepository = { buscarPorNombre: jest.fn().mockResolvedValue(null), crear: jest.fn() };
    prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ logo: null, nombre: 'Ferretería Demo', rnc: null, direccion: null, telefono: null }) },
      configuracion: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    emailChannel = { enviar: jest.fn().mockResolvedValue(true) };
    whatsAppChannel = { enviar: jest.fn().mockResolvedValue(true) };
    configuracionesService = { buscarValor: jest.fn().mockResolvedValue('30') } as unknown as jest.Mocked<ConfiguracionesService>;
    service = new ClientesService(
      repository as unknown as ClientesRepository,
      listasPrecioRepository as unknown as ListasPrecioRepository,
      categoriasClienteRepository as unknown as CategoriasClienteRepository,
      terminosPagoRepository as unknown as TerminosPagoRepository,
      { emit: jest.fn() } as unknown as EventBusService,
      prisma as unknown as PrismaService,
      emailChannel as unknown as EmailChannel,
      whatsAppChannel as unknown as WhatsAppChannel,
      configuracionesService,
    );
  });

  describe('crear — PLAZO_PAGO_DIAS (parámetro operativo — plan de parámetros generales)', () => {
    it('usa el plazoPagoDias explícito del DTO cuando viene, sin consultar la configuración', async () => {
      await service.crear({ nombre: 'Cliente X', plazoPagoDias: 45 } as never, 't1');

      expect(configuracionesService.buscarValor).not.toHaveBeenCalled();
      expect(repository.crear).toHaveBeenCalledWith(expect.objectContaining({ plazoPagoDias: 45 }), 't1');
    });

    it('sin plazoPagoDias explícito, resuelve el default configurado del tenant en vez del hardcodeado de la columna', async () => {
      configuracionesService.buscarValor.mockResolvedValue('60');

      await service.crear({ nombre: 'Cliente Y' } as never, 't1');

      expect(configuracionesService.buscarValor).toHaveBeenCalledWith('PLAZO_PAGO_DIAS', 't1', '30');
      expect(repository.crear).toHaveBeenCalledWith(expect.objectContaining({ plazoPagoDias: 60 }), 't1');
    });
  });

  describe('estadoCuenta', () => {
    it('una factura pagada cuenta como saldoPendiente 0, sin consultar Pago', async () => {
      repository.buscarFacturasParaEstadoCuenta.mockResolvedValue([
        { id: 'f1', numero: '001', ncf: 'B0100000001', tipoFactura: 'CONTADO', fecha: new Date('2026-09-01'), total: 1000 as never, pagada: true },
      ]);

      const resultado = await service.estadoCuenta('c1');

      expect(resultado.facturas[0].saldoPendiente).toBe(0);
      expect(resultado.totalFacturado).toBe(1000);
      expect(resultado.totalPagado).toBe(1000);
      expect(resultado.saldoPendiente).toBe(0);
      expect(repository.sumaPagosPorFacturas).toHaveBeenCalledWith([]);
    });

    it('una factura CRÉDITO sin pagos registrados cuenta el total completo como pendiente', async () => {
      repository.buscarFacturasParaEstadoCuenta.mockResolvedValue([
        { id: 'f1', numero: '002', ncf: 'B0200000001', tipoFactura: 'CREDITO', fecha: new Date('2026-09-01'), total: 2000 as never, pagada: false },
      ]);
      repository.sumaPagosPorFacturas.mockResolvedValue([]);

      const resultado = await service.estadoCuenta('c1');

      expect(resultado.facturas[0].saldoPendiente).toBe(2000);
      expect(resultado.totalPagado).toBe(0);
      expect(resultado.saldoPendiente).toBe(2000);
    });

    it('una factura CRÉDITO con pago parcial resta lo pagado del total', async () => {
      repository.buscarFacturasParaEstadoCuenta.mockResolvedValue([
        { id: 'f1', numero: '003', ncf: null, tipoFactura: 'CREDITO', fecha: new Date('2026-09-01'), total: 2000 as never, pagada: false },
      ]);
      repository.sumaPagosPorFacturas.mockResolvedValue([{ facturaId: 'f1', _sum: { monto: 800 as never } }] as never);

      const resultado = await service.estadoCuenta('c1');

      expect(resultado.facturas[0].saldoPendiente).toBe(1200);
      expect(resultado.totalPagado).toBe(800);
      expect(resultado.saldoPendiente).toBe(1200);
    });

    it('una nota de crédito (total negativo) reduce el saldo pendiente total, no lo suma', async () => {
      repository.buscarFacturasParaEstadoCuenta.mockResolvedValue([
        { id: 'f1', numero: '004', ncf: null, tipoFactura: 'CREDITO', fecha: new Date('2026-09-01'), total: 2000 as never, pagada: false },
        { id: 'f2', numero: '005', ncf: null, tipoFactura: 'NOTA_CREDITO', fecha: new Date('2026-09-05'), total: -500 as never, pagada: false },
      ]);
      repository.sumaPagosPorFacturas.mockResolvedValue([]);

      const resultado = await service.estadoCuenta('c1');

      expect(resultado.totalFacturado).toBe(1500);
      expect(resultado.saldoPendiente).toBe(1500);
    });

    it('pasa el rango desde/hasta como Date al repositorio', async () => {
      await service.estadoCuenta('c1', '2026-01-01', '2026-01-31');

      expect(repository.buscarFacturasParaEstadoCuenta).toHaveBeenCalledWith('c1', new Date('2026-01-01'), new Date('2026-01-31'));
    });

    it('sin rango, no le pasa fechas al repositorio', async () => {
      await service.estadoCuenta('c1');

      expect(repository.buscarFacturasParaEstadoCuenta).toHaveBeenCalledWith('c1', undefined, undefined);
    });

    it('trae los datos básicos del cliente', async () => {
      const resultado = await service.estadoCuenta('c1');

      expect(resultado.cliente).toEqual(CLIENTE);
    });
  });

  describe('estadoCuentaPdf', () => {
    it('genera un PDF válido', async () => {
      const buffer = await service.estadoCuentaPdf('c1', 'tenant-1');

      expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    });
  });

  describe('enviarEstadoCuenta', () => {
    it('canal EMAIL adjunta el PDF y usa el HTML de resumen', async () => {
      await service.enviarEstadoCuenta('c1', 'tenant-1', { canal: 'EMAIL', destinatario: 'rivas@ejemplo.com' });

      expect(emailChannel.enviar).toHaveBeenCalledTimes(1);
      const [destino, asunto, cuerpo, adjuntos, tenantId] = emailChannel.enviar.mock.calls[0];
      expect(destino).toBe('rivas@ejemplo.com');
      expect(asunto).toBe('Estado de cuenta');
      expect(cuerpo).toContain('Constructora Rivas');
      expect(adjuntos?.[0].filename).toBe('estado-de-cuenta.pdf');
      expect(adjuntos?.[0].content.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(tenantId).toBe('tenant-1');
      expect(whatsAppChannel.enviar).not.toHaveBeenCalled();
    });

    it('canal WHATSAPP manda el resumen en texto, sin adjunto (WhatsApp no soporta adjuntar PDF acá)', async () => {
      await service.enviarEstadoCuenta('c1', 'tenant-1', { canal: 'WHATSAPP', destinatario: '+18095551234' });

      expect(whatsAppChannel.enviar).toHaveBeenCalledTimes(1);
      const [destino, , cuerpo, tenantId] = whatsAppChannel.enviar.mock.calls[0];
      expect(destino).toBe('+18095551234');
      expect(cuerpo).toContain('Saldo pendiente');
      expect(tenantId).toBe('tenant-1');
      expect(emailChannel.enviar).not.toHaveBeenCalled();
    });

    it('si el canal devuelve false, lanza ServiceUnavailableException', async () => {
      whatsAppChannel.enviar.mockResolvedValue(false);

      await expect(service.enviarEstadoCuenta('c1', 'tenant-1', { canal: 'WHATSAPP', destinatario: '+18095551234' })).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe('importar (cargador de clientes desde Excel)', () => {
    it('sin coincidencia por rncCedula/email/teléfono, crea un cliente nuevo', async () => {
      const resumen = await service.importar({ clientes: [{ nombre: 'Cliente Nuevo' } as never] }, 't1');

      expect(resumen).toEqual({ creados: 1, actualizados: 0, errores: [] });
      expect(repository.crear).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Cliente Nuevo', tipo: 'PERSONA_FISICA' }), 't1');
      expect(repository.actualizar).not.toHaveBeenCalled();
    });

    it('con rncCedula coincidente, actualiza en vez de crear — máxima prioridad de dedup', async () => {
      repository.buscarPorRncCedula.mockResolvedValue(CLIENTE as never);

      const resumen = await service.importar({ clientes: [{ nombre: 'Constructora Rivas', rncCedula: '101-88231-4', email: 'otro@ejemplo.com' } as never] }, 't1');

      expect(resumen).toEqual({ creados: 0, actualizados: 1, errores: [] });
      expect(repository.actualizar).toHaveBeenCalledWith('c1', expect.objectContaining({ email: 'otro@ejemplo.com' }));
      expect(repository.buscarPorEmail).not.toHaveBeenCalled();
      expect(repository.crear).not.toHaveBeenCalled();
    });

    it('sin rncCedula en la fila, cae a buscar por email', async () => {
      repository.buscarPorEmail.mockResolvedValue(CLIENTE as never);

      const resumen = await service.importar({ clientes: [{ nombre: 'Constructora Rivas', email: 'rivas@ejemplo.com' } as never] }, 't1');

      expect(resumen.actualizados).toBe(1);
      expect(repository.buscarPorEmail).toHaveBeenCalledWith('rivas@ejemplo.com');
      expect(repository.actualizar).toHaveBeenCalledWith('c1', expect.anything());
    });

    it('sin rncCedula ni email en la fila, cae a buscar por teléfono', async () => {
      repository.buscarPorTelefono.mockResolvedValue(CLIENTE as never);

      const resumen = await service.importar({ clientes: [{ nombre: 'Constructora Rivas', telefono: '+18095551234' } as never] }, 't1');

      expect(resumen.actualizados).toBe(1);
      expect(repository.buscarPorTelefono).toHaveBeenCalledWith('+18095551234');
    });

    it('categoría por nombre: la crea si no existe todavía en el tenant', async () => {
      categoriasClienteRepository.buscarPorNombre.mockResolvedValue(null);
      categoriasClienteRepository.crear.mockResolvedValue({ id: 'cat-1' } as never);

      await service.importar({ clientes: [{ nombre: 'Cliente X', categoria: 'Mayoristas' } as never] }, 't1');

      expect(categoriasClienteRepository.crear).toHaveBeenCalledWith({ nombre: 'Mayoristas' }, 't1');
      expect(repository.crear).toHaveBeenCalledWith(expect.objectContaining({ categoriaId: 'cat-1' }), 't1');
    });

    it('categoría por nombre: reusa la existente sin crear otra', async () => {
      categoriasClienteRepository.buscarPorNombre.mockResolvedValue({ id: 'cat-existente' } as never);

      await service.importar({ clientes: [{ nombre: 'Cliente X', categoria: 'Mayoristas' } as never] }, 't1');

      expect(categoriasClienteRepository.crear).not.toHaveBeenCalled();
      expect(repository.crear).toHaveBeenCalledWith(expect.objectContaining({ categoriaId: 'cat-existente' }), 't1');
    });

    it('término de pago por nombre: lo crea con los días de la misma fila si no existe', async () => {
      terminosPagoRepository.buscarPorNombre.mockResolvedValue(null);
      terminosPagoRepository.crear.mockResolvedValue({ id: 'tp-1' } as never);

      await service.importar({ clientes: [{ nombre: 'Cliente X', terminoPago: '60 días', plazoPagoDias: 60 } as never] }, 't1');

      expect(terminosPagoRepository.crear).toHaveBeenCalledWith({ nombre: '60 días', dias: 60 }, 't1');
      expect(repository.crear).toHaveBeenCalledWith(expect.objectContaining({ terminoPagoId: 'tp-1' }), 't1');
    });

    it('término de pago por nombre: sin plazoPagoDias en la fila, lo crea con 30 días de default', async () => {
      terminosPagoRepository.buscarPorNombre.mockResolvedValue(null);
      terminosPagoRepository.crear.mockResolvedValue({ id: 'tp-1' } as never);

      await service.importar({ clientes: [{ nombre: 'Cliente X', terminoPago: 'Nuevo término' } as never] }, 't1');

      expect(terminosPagoRepository.crear).toHaveBeenCalledWith({ nombre: 'Nuevo término', dias: 30 }, 't1');
    });

    it('lista de precio por nombre: si no existe, la fila queda en error y NUNCA se crea', async () => {
      listasPrecioRepository.buscarPorNombre.mockResolvedValue(null);

      const resumen = await service.importar({ clientes: [{ nombre: 'Cliente X', listaPrecio: 'Mayorista 2026' } as never] }, 't1');

      expect(resumen.creados).toBe(0);
      expect(resumen.errores).toEqual([{ fila: 2, nombre: 'Cliente X', mensaje: expect.stringContaining('Mayorista 2026') }]);
      expect(repository.crear).not.toHaveBeenCalled();
    });

    it('un error en una fila no aborta las demás — cada una cuenta aparte en el resumen', async () => {
      listasPrecioRepository.buscarPorNombre.mockResolvedValue(null);

      const resumen = await service.importar(
        {
          clientes: [{ nombre: 'Con error', listaPrecio: 'No existe' } as never, { nombre: 'Cliente OK' } as never],
        },
        't1',
      );

      expect(resumen.creados).toBe(1);
      expect(resumen.errores).toHaveLength(1);
      expect(resumen.errores[0]).toEqual({ fila: 2, nombre: 'Con error', mensaje: expect.any(String) });
    });
  });
});
