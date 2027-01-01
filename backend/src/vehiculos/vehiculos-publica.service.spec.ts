import { NotFoundException } from '@nestjs/common';
import { VehiculosPublicaService } from './vehiculos-publica.service';
import * as resolverModule from './resolver-tenant-publico-vehiculos';

describe('VehiculosPublicaService', () => {
  let service: VehiculosPublicaService;
  let prisma: { vehiculo: { findMany: jest.Mock; count: jest.Mock; findFirst: jest.Mock }; configuracion: { findMany: jest.Mock } };
  const TENANT = { id: 't1', nombre: 'Lote El Sol', logo: 'data:image/png;base64,xxx' };

  beforeEach(() => {
    prisma = {
      vehiculo: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), findFirst: jest.fn() },
      configuracion: { findMany: jest.fn().mockResolvedValue([]) },
    };
    jest.spyOn(resolverModule, 'resolverTenantPublicoVehiculos').mockResolvedValue(TENANT as never);
    service = new VehiculosPublicaService(prisma as never);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('config', () => {
    it('sin personalización guardada, devuelve nombre/logo del tenant + plantilla por defecto', async () => {
      const resultado = await service.config('lote-sol');
      expect(resultado.nombre).toBe('Lote El Sol');
      expect(resultado.logo).toBe(TENANT.logo);
      expect(resultado.plantilla).toBe('CLASICO_LOTE');
    });

    it('una VEHICULOS_PLANTILLA válida se refleja', async () => {
      prisma.configuracion.findMany.mockResolvedValue([{ clave: 'VEHICULOS_PLANTILLA', valor: 'LOTE_RAPIDO' }]);
      const resultado = await service.config('lote-sol');
      expect(resultado.plantilla).toBe('LOTE_RAPIDO');
    });
  });

  describe('listar', () => {
    it('siempre filtra por tenantId resuelto, estado ACTIVO y visibleEnPortal — nunca expone pausados/vendidos/ocultos', async () => {
      await service.listar('lote-sol', {});
      expect(prisma.vehiculo.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ tenantId: 't1', estado: 'ACTIVO', visibleEnPortal: true }) }),
      );
    });

    it('aplica el rango de precio si viene informado', async () => {
      await service.listar('lote-sol', { precioMin: 10000, precioMax: 30000 } as never);
      expect(prisma.vehiculo.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ precio: { gte: 10000, lte: 30000 } }) }),
      );
    });
  });

  describe('buscarPorId', () => {
    it('rechaza con 404 si no existe, es de otro tenant, no está ACTIVO o está oculto del portal', async () => {
      prisma.vehiculo.findFirst.mockResolvedValue(null);
      await expect(service.buscarPorId('lote-sol', 'v1')).rejects.toThrow(NotFoundException);
    });

    it('devuelve el vehículo si existe, es del tenant, está ACTIVO y visible', async () => {
      prisma.vehiculo.findFirst.mockResolvedValue({ id: 'v1' });
      const resultado = await service.buscarPorId('lote-sol', 'v1');
      expect(resultado).toEqual({ id: 'v1' });
    });
  });
});
