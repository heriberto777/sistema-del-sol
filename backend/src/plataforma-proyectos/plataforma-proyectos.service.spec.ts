import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PlataformaProyectosService } from './plataforma-proyectos.service';
import { PlataformaProyectosRepository } from './plataforma-proyectos.repository';

describe('PlataformaProyectosService', () => {
  let service: PlataformaProyectosService;
  let repository: jest.Mocked<PlataformaProyectosRepository>;

  beforeEach(() => {
    repository = {
      listar: jest.fn(),
      obtenerPorId: jest.fn(),
      crear: jest.fn(),
      actualizar: jest.fn(),
      eliminar: jest.fn(),
      listarTenants: jest.fn(),
      listarProyectosDeTenant: jest.fn(),
      obtenerProyectoDeTenant: jest.fn(),
      sumarHorasDeProyecto: jest.fn(),
      sumarCostoDeProyecto: jest.fn(),
    } as unknown as jest.Mocked<PlataformaProyectosRepository>;

    service = new PlataformaProyectosService(repository);
  });

  describe('crear', () => {
    it('crea un proyecto con alta manual, sin origen de tenant', async () => {
      repository.crear.mockResolvedValue({ id: '1' } as never);

      await service.crear({ nombre: 'Proyecto interno', estado: 'EN_CURSO' } as never);

      expect(repository.crear).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: 'Proyecto interno', estado: 'EN_CURSO' }),
      );
    });
  });

  describe('obtener', () => {
    it('lanza NotFoundException si no existe', async () => {
      repository.obtenerPorId.mockResolvedValue(null);
      await expect(service.obtener('x')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('actualizar', () => {
    it('lanza NotFoundException si no existe antes de actualizar', async () => {
      repository.obtenerPorId.mockResolvedValue(null);
      await expect(service.actualizar('x', { nombre: 'Nuevo' } as never)).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.actualizar).not.toHaveBeenCalled();
    });

    it('omite los campos no enviados (no los pisa con undefined)', async () => {
      repository.obtenerPorId.mockResolvedValue({ id: '1' } as never);
      repository.actualizar.mockResolvedValue({ id: '1' } as never);

      await service.actualizar('1', { cliente: 'Nuevo cliente' } as never);

      expect(repository.actualizar).toHaveBeenCalledWith('1', { cliente: 'Nuevo cliente' });
    });
  });

  describe('eliminar', () => {
    it('lanza NotFoundException si no existe', async () => {
      repository.obtenerPorId.mockResolvedValue(null);
      await expect(service.eliminar('x')).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.eliminar).not.toHaveBeenCalled();
    });
  });

  describe('copiarDesdeTenant', () => {
    it('lanza NotFoundException si el tenant no existe', async () => {
      repository.listarTenants.mockResolvedValue([]);
      await expect(service.copiarDesdeTenant({ tenantId: 'x', proyectoId: 'y' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lanza NotFoundException si el proyecto no pertenece a ese tenant', async () => {
      repository.listarTenants.mockResolvedValue([{ id: 't1', nombre: 'Tenant Uno' }]);
      repository.obtenerProyectoDeTenant.mockResolvedValue(null);
      await expect(service.copiarDesdeTenant({ tenantId: 't1', proyectoId: 'y' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('mapea los campos y suma horas/costo al copiar', async () => {
      repository.listarTenants.mockResolvedValue([{ id: 't1', nombre: 'Tenant Uno' }]);
      repository.obtenerProyectoDeTenant.mockResolvedValue({
        id: 'p1',
        nombre: 'Migración ERP',
        descripcion: 'Desc',
        presupuesto: new Prisma.Decimal(5000),
        estado: 'EN_CURSO',
        fechaInicio: new Date('2027-01-01'),
        fechaFinEstimada: null,
      } as never);
      repository.sumarHorasDeProyecto.mockResolvedValue(new Prisma.Decimal(42));
      repository.sumarCostoDeProyecto.mockResolvedValue(new Prisma.Decimal(1500));
      repository.crear.mockResolvedValue({ id: 'nuevo' } as never);

      await service.copiarDesdeTenant({ tenantId: 't1', proyectoId: 'p1' });

      expect(repository.crear).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Migración ERP',
          cliente: 'Tenant Uno',
          estado: 'EN_CURSO',
          horasAcumuladas: new Prisma.Decimal(42),
          costoAcumulado: new Prisma.Decimal(1500),
          origenTenantId: 't1',
          origenTenantNombre: 'Tenant Uno',
          origenProyectoId: 'p1',
          origenProyectoNombre: 'Migración ERP',
        }),
      );
    });
  });
});
