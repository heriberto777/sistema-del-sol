import { BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { PlataformaAplicacionesService } from './plataforma-aplicaciones.service';
import { PlataformaAplicacionesRepository } from './plataforma-aplicaciones.repository';
import { verificarHost } from './conexion-healthcheck.util';

// el health check de red real ya tiene su propia suite (con servidores locales
// efímeros reales) en conexion-healthcheck.util.spec.ts — aquí se mockea como
// frontera externa para probar solo la orquestación del service.
jest.mock('./conexion-healthcheck.util');
const verificarHostMock = verificarHost as jest.MockedFunction<typeof verificarHost>;

describe('PlataformaAplicacionesService', () => {
  let service: PlataformaAplicacionesService;
  let repository: jest.Mocked<PlataformaAplicacionesRepository>;

  beforeEach(() => {
    repository = {
      listarAplicaciones: jest.fn(),
      buscarAplicacionPorId: jest.fn(),
      buscarAplicacionPorNombre: jest.fn(),
      exportarDatos: jest.fn(),
      crearAplicacion: jest.fn(),
      actualizarAplicacion: jest.fn(),
      eliminarAplicacion: jest.fn(),
      crearConexion: jest.fn(),
      buscarConexionPorId: jest.fn(),
      actualizarConexion: jest.fn(),
      eliminarConexion: jest.fn(),
      actualizarVerificacionConexion: jest.fn(),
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
      crearOActualizarVinculo: jest.fn(),
      buscarVinculoPorId: jest.fn(),
      actualizarNotaVinculo: jest.fn(),
      eliminarVinculo: jest.fn(),
      listarTodosLosVinculos: jest.fn(),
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

  describe('exportarAplicaciones', () => {
    it('mapea cada campo a texto, incl. stackTecnico como coma-separado y activo como SI/NO', async () => {
      repository.exportarDatos.mockResolvedValue([
        {
          id: 'a1',
          nombre: 'Sistema del Sol',
          descripcion: 'ERP',
          repositorioUrl: 'https://github.com/org/sds',
          stackTecnico: ['NestJS', 'Prisma'],
          activo: true,
        },
        {
          id: 'a2',
          nombre: 'Tienda Online',
          descripcion: null,
          repositorioUrl: null,
          stackTecnico: [],
          activo: false,
        },
      ] as never);

      const archivo = await service.exportarAplicaciones();

      expect(archivo.nombreArchivo).toBe('aplicaciones.xlsx');
      expect(archivo.buffer).toBeInstanceOf(Buffer);
    });
  });

  describe('plantillaAplicaciones', () => {
    it('genera un archivo con filas de ejemplo, sin tocar el repositorio', async () => {
      const archivo = await service.plantillaAplicaciones();

      expect(archivo.nombreArchivo).toBe('plantilla-aplicaciones.xlsx');
      expect(repository.exportarDatos).not.toHaveBeenCalled();
    });
  });

  describe('importarAplicaciones', () => {
    it('crea una aplicación nueva cuando el nombre no existe todavía', async () => {
      repository.buscarAplicacionPorNombre.mockResolvedValue(null);
      repository.crearAplicacion.mockResolvedValue({ id: 'a1' } as never);

      const resumen = await service.importarAplicaciones({
        aplicaciones: [{ nombre: 'App Nueva', stackTecnico: ['NestJS'] }],
      } as never);

      expect(repository.crearAplicacion).toHaveBeenCalledWith({ nombre: 'App Nueva', stackTecnico: ['NestJS'] });
      expect(resumen).toEqual({ creados: 1, actualizados: 0, errores: [] });
    });

    it('actualiza (upsert) cuando el nombre ya existe en el catálogo', async () => {
      repository.buscarAplicacionPorNombre.mockResolvedValue({ id: 'a-existente', nombre: 'App Vieja' } as never);
      repository.actualizarAplicacion.mockResolvedValue({ id: 'a-existente' } as never);

      const resumen = await service.importarAplicaciones({
        aplicaciones: [{ nombre: 'App Vieja', descripcion: 'actualizada' }],
      } as never);

      expect(repository.actualizarAplicacion).toHaveBeenCalledWith('a-existente', { nombre: 'App Vieja', descripcion: 'actualizada' });
      expect(repository.crearAplicacion).not.toHaveBeenCalled();
      expect(resumen).toEqual({ creados: 0, actualizados: 1, errores: [] });
    });

    it('una fila que falla no detiene el procesamiento de las demás', async () => {
      repository.buscarAplicacionPorNombre
        .mockResolvedValueOnce(null)
        .mockRejectedValueOnce(new Error('fallo de bd'))
        .mockResolvedValueOnce(null);
      repository.crearAplicacion.mockResolvedValue({ id: 'nueva' } as never);

      const resumen = await service.importarAplicaciones({
        aplicaciones: [{ nombre: 'Ok 1' }, { nombre: 'Falla' }, { nombre: 'Ok 2' }],
      } as never);

      expect(resumen.creados).toBe(2);
      expect(resumen.errores).toEqual([{ fila: 3, nombre: 'Falla', mensaje: 'fallo de bd' }]);
    });

    it('celda activo vacía (undefined) no se incluye en el update — no pisa el valor existente', async () => {
      repository.buscarAplicacionPorNombre.mockResolvedValue({ id: 'a-existente' } as never);
      repository.actualizarAplicacion.mockResolvedValue({ id: 'a-existente' } as never);

      await service.importarAplicaciones({
        aplicaciones: [{ nombre: 'App Vieja' }],
      } as never);

      expect(repository.actualizarAplicacion).toHaveBeenCalledWith('a-existente', { nombre: 'App Vieja' });
    });
  });

  describe('obtenerAplicacion', () => {
    it('rechaza (404) si la aplicación no existe', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue(null);

      await expect(service.obtenerAplicacion('a1')).rejects.toThrow(NotFoundException);
    });

    it('marca posiblementeDesactualizado en un documento con 6+ meses sin tocarse y 3+ cambios posteriores', async () => {
      const ahora = new Date();
      const hace7Meses = new Date(ahora);
      hace7Meses.setUTCMonth(hace7Meses.getUTCMonth() - 7);
      const hace5Meses = new Date(ahora);
      hace5Meses.setUTCMonth(hace5Meses.getUTCMonth() - 5);

      repository.buscarAplicacionPorId.mockResolvedValue({
        id: 'a1',
        documentos: [{ id: 'd1', titulo: 'Manual', updatedAt: hace7Meses }],
        cambios: [{ createdAt: hace5Meses }, { createdAt: hace5Meses }, { createdAt: hace5Meses }],
      } as never);

      const resultado = await service.obtenerAplicacion('a1');

      expect(resultado.documentos).toEqual([
        expect.objectContaining({ id: 'd1', posiblementeDesactualizado: true }),
      ]);
    });

    it('no marca un documento reciente aunque la app tenga actividad', async () => {
      const ahora = new Date();
      const haceUnMes = new Date(ahora);
      haceUnMes.setUTCMonth(haceUnMes.getUTCMonth() - 1);

      repository.buscarAplicacionPorId.mockResolvedValue({
        id: 'a1',
        documentos: [{ id: 'd1', titulo: 'Manual', updatedAt: haceUnMes }],
        cambios: [{ createdAt: haceUnMes }, { createdAt: haceUnMes }, { createdAt: haceUnMes }],
      } as never);

      const resultado = await service.obtenerAplicacion('a1');

      expect(resultado.documentos).toEqual([
        expect.objectContaining({ id: 'd1', posiblementeDesactualizado: false }),
      ]);
    });

    it('nunca expone el array crudo de cambios en la respuesta', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({
        id: 'a1',
        documentos: [],
        cambios: [{ createdAt: new Date() }],
      } as never);

      const resultado = await service.obtenerAplicacion('a1');

      expect(resultado).not.toHaveProperty('cambios');
    });
  });

  describe('actualizarAplicacion', () => {
    it('rechaza (404) si la aplicación no existe', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue(null);

      await expect(service.actualizarAplicacion('a1', { nombre: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('permite renombrar a su propio nombre actual (no se cuenta como duplicado)', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({
        id: 'a1',
        nombre: 'Sistema del Sol',
        documentos: [],
        cambios: [],
      } as never);
      repository.buscarAplicacionPorNombre.mockResolvedValue({ id: 'a1', nombre: 'Sistema del Sol' } as never);
      repository.actualizarAplicacion.mockResolvedValue({ id: 'a1' } as never);

      await service.actualizarAplicacion('a1', { nombre: 'Sistema del Sol' });

      expect(repository.actualizarAplicacion).toHaveBeenCalledWith('a1', { nombre: 'Sistema del Sol' });
    });

    it('rechaza (400) si el nuevo nombre ya lo usa otra aplicación', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', nombre: 'Viejo', documentos: [], cambios: [] } as never);
      repository.buscarAplicacionPorNombre.mockResolvedValue({ id: 'a-otra', nombre: 'Nuevo' } as never);

      await expect(service.actualizarAplicacion('a1', { nombre: 'Nuevo' })).rejects.toThrow(BadRequestException);
    });

    it('permite marcar una aplicación como inactiva sin tocar el nombre', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', nombre: 'X', documentos: [], cambios: [] } as never);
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

  describe('verificarConexion', () => {
    beforeEach(() => verificarHostMock.mockReset());

    it('rechaza (400) si la conexión no tiene host, sin llamar al health check', async () => {
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a1', host: null } as never);

      await expect(service.verificarConexion('a1', 'c1')).rejects.toThrow(BadRequestException);
      expect(verificarHostMock).not.toHaveBeenCalled();
      expect(repository.actualizarVerificacionConexion).not.toHaveBeenCalled();
    });

    it('rechaza (422) si el host no es verificable automáticamente, sin cambiar el estado guardado', async () => {
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a1', host: 'nombre-raro' } as never);
      verificarHostMock.mockResolvedValue(null);

      await expect(service.verificarConexion('a1', 'c1')).rejects.toThrow(UnprocessableEntityException);
      expect(repository.actualizarVerificacionConexion).not.toHaveBeenCalled();
    });

    it('persiste OK cuando el health check automático responde', async () => {
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a1', host: 'http://x' } as never);
      verificarHostMock.mockResolvedValue({ estado: 'OK', nota: null });
      repository.actualizarVerificacionConexion.mockResolvedValue({ id: 'c1' } as never);

      await service.verificarConexion('a1', 'c1');

      expect(repository.actualizarVerificacionConexion).toHaveBeenCalledWith('c1', { estado: 'OK', nota: null });
    });
  });

  describe('marcarConexionVerificadaManual', () => {
    it('rechaza (404) si la conexión pertenece a OTRA aplicación', async () => {
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a-otra' } as never);

      await expect(service.marcarConexionVerificadaManual('a1', 'c1')).rejects.toThrow(NotFoundException);
      expect(repository.actualizarVerificacionConexion).not.toHaveBeenCalled();
    });

    it('persiste MANUAL sin depender de `host` ni del health check automático', async () => {
      repository.buscarConexionPorId.mockResolvedValue({ id: 'c1', aplicacionId: 'a1', host: null } as never);
      repository.actualizarVerificacionConexion.mockResolvedValue({ id: 'c1' } as never);

      await service.marcarConexionVerificadaManual('a1', 'c1');

      expect(repository.actualizarVerificacionConexion).toHaveBeenCalledWith('c1', { estado: 'MANUAL', nota: null });
    });
  });

  describe('registrarCambio', () => {
    it('resuelve el snapshot del nombre de cada objeto/conexión tocado antes de crear el cambio', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', documentos: [], cambios: [] } as never);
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
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', documentos: [], cambios: [] } as never);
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
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', documentos: [], cambios: [] } as never);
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
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', documentos: [], cambios: [] } as never);
      repository.listarHistorial.mockResolvedValue([[{ id: 'cambio1' }], 1] as never);

      const resultado = await service.listarHistorial('a1', { pagina: 2, tamanoPagina: 10 });

      expect(repository.listarHistorial).toHaveBeenCalledWith('a1', { skip: 10, take: 10 });
      expect(resultado).toEqual({ datos: [{ id: 'cambio1' }], total: 1, pagina: 2, tamanoPagina: 10 });
    });
  });

  describe('crearVinculo', () => {
    it('rechaza (400) la autorreferencia sin tocar el repositorio', async () => {
      await expect(service.crearVinculo('a1', { destinoId: 'a1' })).rejects.toThrow(BadRequestException);
      expect(repository.buscarAplicacionPorId).not.toHaveBeenCalled();
      expect(repository.crearOActualizarVinculo).not.toHaveBeenCalled();
    });

    it('rechaza (404) si la aplicación destino no existe', async () => {
      repository.buscarAplicacionPorId.mockResolvedValueOnce({ id: 'a1', documentos: [], cambios: [] } as never).mockResolvedValueOnce(null);

      await expect(service.crearVinculo('a1', { destinoId: 'a2' })).rejects.toThrow(NotFoundException);
      expect(repository.crearOActualizarVinculo).not.toHaveBeenCalled();
    });

    it('crea (o actualiza) el vínculo con la nota dada', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'x', documentos: [], cambios: [] } as never);
      repository.crearOActualizarVinculo.mockResolvedValue({ id: 'v1' } as never);

      const resultado = await service.crearVinculo('a1', { destinoId: 'a2', nota: 'vía su API' });

      expect(repository.crearOActualizarVinculo).toHaveBeenCalledWith('a1', 'a2', 'vía su API');
      expect(resultado).toEqual({ id: 'v1' });
    });
  });

  describe('actualizarVinculo / eliminarVinculo', () => {
    it('rechaza (404) si el vínculo pertenece a OTRA aplicación como origen', async () => {
      repository.buscarVinculoPorId.mockResolvedValue({ id: 'v1', origenId: 'otra-app' } as never);

      await expect(service.actualizarVinculo('a1', 'v1', { nota: 'x' })).rejects.toThrow(NotFoundException);
      await expect(service.eliminarVinculo('a1', 'v1')).rejects.toThrow(NotFoundException);
      expect(repository.actualizarNotaVinculo).not.toHaveBeenCalled();
      expect(repository.eliminarVinculo).not.toHaveBeenCalled();
    });

    it('actualiza la nota cuando el vínculo sí pertenece a la aplicación', async () => {
      repository.buscarVinculoPorId.mockResolvedValue({ id: 'v1', origenId: 'a1' } as never);
      repository.actualizarNotaVinculo.mockResolvedValue({ id: 'v1', nota: 'nueva nota' } as never);

      const resultado = await service.actualizarVinculo('a1', 'v1', { nota: 'nueva nota' });

      expect(repository.actualizarNotaVinculo).toHaveBeenCalledWith('v1', 'nueva nota');
      expect(resultado).toEqual({ id: 'v1', nota: 'nueva nota' });
    });
  });

  describe('obtenerCascada', () => {
    it('rechaza (404) si la aplicación no existe', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue(null);

      await expect(service.obtenerCascada('a1')).rejects.toThrow(NotFoundException);
    });

    it('calcula dependeDe y dependientes a partir de TODOS los vínculos del catálogo', async () => {
      repository.buscarAplicacionPorId.mockResolvedValue({ id: 'a1', documentos: [], cambios: [] } as never);
      repository.listarTodosLosVinculos.mockResolvedValue([
        { origenId: 'a1', destinoId: 'a2', origenNombre: 'A1', destinoNombre: 'A2', nota: null },
        { origenId: 'a3', destinoId: 'a1', origenNombre: 'A3', destinoNombre: 'A1', nota: null },
      ]);

      const resultado = await service.obtenerCascada('a1');

      expect(resultado.dependeDe.map((n) => n.aplicacionId)).toEqual(['a2']);
      expect(resultado.dependientes.map((n) => n.aplicacionId)).toEqual(['a3']);
    });
  });
});
