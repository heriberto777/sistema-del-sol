import { NotFoundException } from '@nestjs/common';
import { InmobiliariaPublicaService } from './inmobiliaria-publica.service';
import * as resolverModule from './resolver-tenant-publico-inmobiliaria';

describe('InmobiliariaPublicaService', () => {
  let service: InmobiliariaPublicaService;
  let prisma: {
    propiedad: { findMany: jest.Mock; count: jest.Mock; findFirst: jest.Mock };
    alertaBusquedaPropiedad: { create: jest.Mock };
    configuracion: { findMany: jest.Mock };
  };
  const TENANT = { id: 't1', nombre: 'Inmobiliaria Vega', logo: 'data:image/png;base64,xxx' };

  beforeEach(() => {
    prisma = {
      propiedad: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), findFirst: jest.fn() },
      alertaBusquedaPropiedad: { create: jest.fn().mockResolvedValue({ id: 'al1' }) },
      configuracion: { findMany: jest.fn().mockResolvedValue([]) },
    };
    jest.spyOn(resolverModule, 'resolverTenantPublicoInmobiliaria').mockResolvedValue(TENANT as never);
    service = new InmobiliariaPublicaService(prisma as never);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('config', () => {
    it('sin personalización guardada, devuelve nombre/logo del tenant + plantilla y tema por defecto', async () => {
      const resultado = await service.config('vega');
      expect(resultado).toEqual({
        nombre: 'Inmobiliaria Vega',
        logo: TENANT.logo,
        banner: undefined,
        colorAcento: undefined,
        whatsapp: undefined,
        plantilla: 'CLASICA',
        tema: {
          colorAcento: null,
          colorFondo: null,
          colorSuperficie: null,
          colorTexto: null,
          fuenteDisplay: null,
          fuenteBody: null,
          tamanoFuente: 'MEDIANO',
          radioTarjeta: 'SUAVE',
          sombraTarjeta: true,
          proporcionImagen: 'CUADRADA',
        },
        bannerAnuncio: { mensajes: [], intervaloSegundos: 5 },
      });
    });

    it('un INMOBILIARIA_LOGO propio pisa el logo general del tenant', async () => {
      prisma.configuracion.findMany.mockResolvedValue([{ clave: 'INMOBILIARIA_LOGO', valor: 'data:image/png;base64,propio' }]);
      const resultado = await service.config('vega');
      expect(resultado.logo).toBe('data:image/png;base64,propio');
    });

    it('una INMOBILIARIA_PLANTILLA inválida cae al default CLASICA', async () => {
      prisma.configuracion.findMany.mockResolvedValue([{ clave: 'INMOBILIARIA_PLANTILLA', valor: 'NO_EXISTE' }]);
      const resultado = await service.config('vega');
      expect(resultado.plantilla).toBe('CLASICA');
    });

    it('una INMOBILIARIA_PLANTILLA válida se refleja', async () => {
      prisma.configuracion.findMany.mockResolvedValue([{ clave: 'INMOBILIARIA_PLANTILLA', valor: 'LUJO' }]);
      const resultado = await service.config('vega');
      expect(resultado.plantilla).toBe('LUJO');
    });
  });

  describe('listar', () => {
    it('siempre filtra por tenantId resuelto y estado ACTIVA — nunca expone pausadas/vendidas', async () => {
      await service.listar('vega', {});
      const [where] = prisma.propiedad.findMany.mock.calls[0];
      expect(where.where).toEqual(expect.objectContaining({ tenantId: 't1', estado: 'ACTIVA' }));
    });

    it('aplica el rango de precio si viene informado', async () => {
      await service.listar('vega', { precioMin: 100000, precioMax: 300000 } as never);
      const [where] = prisma.propiedad.findMany.mock.calls[0];
      expect(where.where.precio).toEqual({ gte: 100000, lte: 300000 });
    });
  });

  describe('buscarPorId', () => {
    it('rechaza con 404 si no existe o pertenece a otro tenant (findFirst con tenantId ya resuelto)', async () => {
      prisma.propiedad.findFirst.mockResolvedValue(null);
      await expect(service.buscarPorId('vega', 'p1')).rejects.toThrow(NotFoundException);
    });

    it('rechaza con 404 si existe pero no está ACTIVA (filtrado en el where, no en código)', async () => {
      prisma.propiedad.findFirst.mockResolvedValue(null);
      await expect(service.buscarPorId('vega', 'p1')).rejects.toThrow('Propiedad no encontrada');
      expect(prisma.propiedad.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', tenantId: 't1', estado: 'ACTIVA' } }));
    });

    it('devuelve la propiedad si existe, es del tenant y está ACTIVA', async () => {
      prisma.propiedad.findFirst.mockResolvedValue({ id: 'p1' });
      const resultado = await service.buscarPorId('vega', 'p1');
      expect(resultado).toEqual({ id: 'p1' });
    });
  });

  describe('crearAlerta', () => {
    it('guarda la alerta con el tenantId ya resuelto por subdominio', async () => {
      await service.crearAlerta('vega', { email: 'visitante@example.com', precioMax: 200000 } as never);
      expect(prisma.alertaBusquedaPropiedad.create).toHaveBeenCalledWith({
        data: { email: 'visitante@example.com', precioMax: 200000, tenantId: 't1' },
      });
    });
  });
});
