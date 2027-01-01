import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PlataformaAplicacionesService } from './plataforma-aplicaciones.service';
import { PlataformaAplicacionesRepository } from './plataforma-aplicaciones.repository';

describe('PlataformaAplicacionesService', () => {
  let service: PlataformaAplicacionesService;
  let repository: jest.Mocked<PlataformaAplicacionesRepository>;

  beforeEach(() => {
    repository = {
      listarAplicaciones: jest.fn(),
      buscarAplicacionPorId: jest.fn(),
      buscarAplicacionPorNombre: jest.fn(),
      crearAplicacion: jest.fn(),
      actualizarAplicacion: jest.fn(),
      eliminarAplicacion: jest.fn(),
      crearConexion: jest.fn(),
      buscarConexionPorId: jest.fn(),
      actualizarConexion: jest.fn(),
      eliminarConexion: jest.fn(),
      crearObjetoBd: jest.fn(),
      buscarObjetoBdPorId: jest.fn(),
      actualizarObjetoBd: jest.fn(),
      eliminarObjetoBd: jest.fn(),
      crearDocumento: jest.fn(),
      buscarDocumentoPorId: jest.fn(),
      actualizarDocumento: jest.fn(),
      eliminarDocumento: jest.fn(),
      registrarCambio: jest.fn(),
      listarHistorial: jest.fn(),
    } as unknown as jest.Mocked<PlataformaAplicacionesRepository>;
    service = new PlataformaAplicacionesService(repository);
  });

  describe('crearAplicacion', () => {
    it('rechaza (400) si ya existe una aplicación con ese nombre', async () => {
      repository.buscarAplicacionPorNombre.mockResolvedValue({ id: 'a-otra' } as never);

      await expect(service.crearAplicacion({ nombre: 'Sistema del Sol' })).rejects.toThrow(BadRequestException);
      expect(repository.crearAplicacion).not.toHaveBeenCalled();
    });

    it('crea la aplicación cuando el nombre está disponible', async () => {
      repository.buscarAplicacionPorNombre.mockResolvedValue(null);
      repository.crearAplicacion.mockResolvedValue({ id: 'a1', nombre: 'Sistema del Sol' } as never);

      await service.crearAplicacion({ nombre: 'Sistema del Sol' });

      expect(repository.crearAplicacion).toHaveBeenCalledWith({ nombre: 'Sistema del Sol' });
    });
  });

  describe('actualizarAplicacion', () => {
    it('rechaza (404) si la aplicación no existe', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue(null);

      await expect(service.actualizarAplicacion('a1', { nombre: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('permite renombrar a su propio nombre actual (no se cuenta como duplicado)', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', nombre: 'Sistema del Sol' } as never);
      repository.buscarAplicacionPorNombre.mockResolvedValue({ id: 'a1', nombre: 'Sistema del Sol' } as never);
      repository.actualizarAplicacion.mockResolvedValue({ id: 'a1' } as never);

      await service.actualizarAplicacion('a1', { nombre: 'Sistema del Sol' });

      expect(repository.actualizarAplicacion).toHaveBeenCalledWith('a1', { nombre: 'Sistema del Sol' });
    });

    it('rechaza (400) si el nuevo nombre ya lo usa otra aplicación', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', nombre: 'Viejo' } as never);
      repository.buscarAplicacionPorNombre.mockResolvedValue({ id: 'a-otra', nombre: 'Nuevo' } as never);

      await expect(service.actualizarAplicacion('a1', { nombre: 'Nuevo' })).rejects.toThrow(BadRequestException);
    });

    it('permite marcar una aplicación como inactiva sin tocar el nombre', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', nombre: 'X' } as never);
      repository.actualizarAplicacion.mockResolvedValue({ id: 'a1', activo: false } as never);

      await service.actualizarAplicacion('a1', { activo: false });

      expect(repository.buscarAplicacionPorNombre).not.toHaveBeenCalled();
      expect(repository.actualizarAplicacion).toHaveBeenCalledWith('a1', { activo: false });
    });
  });

  describe('actualizarConexion / eliminarConexion', () => {
    it('rechaza (404) si la conexión pertenece a OTRA aplicación', async () => {
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a-otra' } as never);

      await expect(service.actualizarConexion('a1', 'c1', { nombre: 'X' })).rejects.toThrow(NotFoundException);
      expect(repository.actualizarConexion).not.toHaveBeenCalled();
    });

    it('actualiza la conexión cuando pertenece a la aplicación indicada', async () => {
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a1' } as never);
      repository.actualizarConexion.mockResolvedValue({ id: 'c1' } as never);

      await service.actualizarConexion('a1', 'c1', { nombre: 'Nueva' });

      expect(repository.actualizarConexion).toHaveBeenCalledWith('c1', { nombre: 'Nueva' });
    });
  });

  describe('registrarCambio', () => {
    it('resuelve el snapshot del nombre de cada objeto/conexión tocado antes de crear el cambio', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1' } as never);
      repository.buscarObjetoBdPorId.mockResolvedValue({ id: 'o1', aplicacionId: 'a1', nombre: 'tabla_clientes' } as never);
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a1', nombre: 'BD Producción' } as never);
      repository.registrarCambio.mockResolvedValue({ id: 'cambio1' } as never);

      await service.registrarCambio('a1', {
        tipo: 'feature',
        resumen: 'Agrega columna nueva',
        objetosBdIds: ['o1'],
        conexionesIds: ['c1'],
      });

      expect(repository.registrarCambio).toHaveBeenCalledWith(
        'a1',
        { version: undefined, tipo: 'feature', resumen: 'Agrega columna nueva', detalle: undefined, notasRollback: undefined },
        [{ objetoBdId: 'o1', nombreObjetoSnapshot: 'tabla_clientes' }],
        [{ conexionId: 'c1', nombreConexionSnapshot: 'BD Producción' }],
      );
    });

    it('acepta arreglos vacíos de objetos/conexiones tocados', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1' } as never);
      repository.registrarCambio.mockResolvedValue({ id: 'cambio1' } as never);

      await service.registrarCambio('a1', { tipo: 'fix', resumen: 'Corrige bug menor' });

      expect(repository.registrarCambio).toHaveBeenCalledWith(
        'a1',
        { version: undefined, tipo: 'fix', resumen: 'Corrige bug menor', detalle: undefined, notasRollback: undefined },
        [],
        [],
      );
    });

    it('rechaza (404) si un objeto de BD referenciado no pertenece a la aplicación', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1' } as never);
      repository.buscarObjetoBdPorId.mockResolvedValue({ id: 'o1', aplicacionId: 'a-otra', nombre: 'x' } as never);

      await expect(service.registrarCambio('a1', { tipo: 'feature', resumen: 'x', objetosBdIds: ['o1'] })).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.registrarCambio).not.toHaveBeenCalled();
    });
  });

  describe('listarHistorial', () => {
    it('rechaza (404) si la aplicación no existe', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue(null);

      await expect(service.listarHistorial('a1', {})).rejects.toThrow(NotFoundException);
    });

    it('pagina el historial de cambios', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1' } as never);
      repository.listarHistorial.mockResolvedValue([[{ id: 'cambio1' }], 1] as never);

      const resultado = await service.listarHistorial('a1', { pagina: 2, tamanoPagina: 10 });

      expect(repository.listarHistorial).toHaveBeenCalledWith('a1', { skip: 10, take: 10 });
      expect(resultado).toEqual({ datos: [{ id: 'cambio1' }], total: 1, pagina: 2, tamanoPagina: 10 });
    });
  });
});
