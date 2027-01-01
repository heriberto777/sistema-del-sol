import { CombustibleVehiculo, CondicionVehiculo, TipoVehiculo, TransmisionVehiculo } from '@prisma/client';
import { VehiculosService } from './vehiculos.service';
import { VehiculosRepository } from './vehiculos.repository';
import { EmpleadosRepository } from '../nomina/empleados.repository';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';

describe('VehiculosService', () => {
  let service: VehiculosService;
  let repository: jest.Mocked<VehiculosRepository>;
  let empleadosRepository: jest.Mocked<EmpleadosRepository>;

  const dto: CrearVehiculoDto = {
    codigo: 'VH-001',
    titulo: 'Toyota Corolla 2022 XLE',
    marca: 'Toyota',
    modelo: 'Corolla',
    anio: 2022,
    tipo: TipoVehiculo.AUTOMOVIL,
    condicion: CondicionVehiculo.USADO,
    transmision: TransmisionVehiculo.AUTOMATICA,
    combustible: CombustibleVehiculo.GASOLINA,
    precio: 18500,
    ubicacion: 'Santo Domingo',
  };

  beforeEach(() => {
    repository = {
      resumen: jest.fn(),
      crearVehiculo: jest.fn(),
      listarVehiculos: jest.fn(),
      buscarVehiculoPorId: jest.fn(),
      actualizarVehiculo: jest.fn(),
      eliminarVehiculo: jest.fn(),
    } as unknown as jest.Mocked<VehiculosRepository>;
    empleadosRepository = {
      buscarPorId: jest.fn().mockResolvedValue({ id: 'e1' }),
      listarActivos: jest.fn(),
    } as unknown as jest.Mocked<EmpleadosRepository>;
    service = new VehiculosService(repository, empleadosRepository);
  });

  describe('crear', () => {
    it('crea el vehículo con el tenantId', async () => {
      repository.crearVehiculo.mockResolvedValue({ id: 'v1' } as never);
      await service.crear(dto, 't1');
      expect(repository.crearVehiculo).toHaveBeenCalledWith(dto, 't1');
    });

    it('con agenteId, valida que el empleado exista y sea del tenant (previene IDOR)', async () => {
      repository.crearVehiculo.mockResolvedValue({ id: 'v1' } as never);
      await service.crear({ ...dto, agenteId: 'e1' }, 't1');
      expect(empleadosRepository.buscarPorId).toHaveBeenCalledWith('e1');
    });

    it('sin agenteId, no valida ningún empleado', async () => {
      repository.crearVehiculo.mockResolvedValue({ id: 'v1' } as never);
      await service.crear(dto, 't1');
      expect(empleadosRepository.buscarPorId).not.toHaveBeenCalled();
    });

    it('si el empleado no existe o es de otro tenant, propaga el 404 sin crear el vehículo', async () => {
      empleadosRepository.buscarPorId.mockRejectedValue(new Error('no encontrado'));
      await expect(service.crear({ ...dto, agenteId: 'ajeno' }, 't1')).rejects.toThrow('no encontrado');
      expect(repository.crearVehiculo).not.toHaveBeenCalled();
    });
  });

  describe('listar', () => {
    it('pagina y devuelve datos/total/pagina/tamanoPagina', async () => {
      repository.listarVehiculos.mockResolvedValue([[{ id: 'v1' }], 1] as never);
      const resultado = await service.listar({ pagina: 1, tamanoPagina: 20 } as never);
      expect(resultado).toEqual({ datos: [{ id: 'v1' }], total: 1, pagina: 1, tamanoPagina: 20 });
    });
  });

  describe('actualizar', () => {
    it('con agenteId nuevo, valida que el empleado exista antes de actualizar', async () => {
      repository.actualizarVehiculo.mockResolvedValue({ id: 'v1' } as never);
      await service.actualizar('v1', { agenteId: 'e2' });
      expect(empleadosRepository.buscarPorId).toHaveBeenCalledWith('e2');
      expect(repository.actualizarVehiculo).toHaveBeenCalledWith('v1', { agenteId: 'e2' });
    });
  });

  describe('eliminar', () => {
    it('delega al repositorio', async () => {
      await service.eliminar('v1');
      expect(repository.eliminarVehiculo).toHaveBeenCalledWith('v1');
    });
  });
});
