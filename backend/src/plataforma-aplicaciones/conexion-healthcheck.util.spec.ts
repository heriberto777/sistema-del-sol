import { createServer as createHttpServer, Server as HttpServer } from 'http';
import { createServer as createTcpServer, Server as TcpServer } from 'net';
import { verificarHost } from './conexion-healthcheck.util';

describe('verificarHost', () => {
  it('devuelve null sin tocar red cuando no hay host', async () => {
    expect(await verificarHost(null)).toBeNull();
    expect(await verificarHost(undefined)).toBeNull();
    expect(await verificarHost('')).toBeNull();
  });

  it('devuelve null cuando el formato no es URL ni host:puerto reconocible', async () => {
    expect(await verificarHost('nombre-sin-puerto-ni-esquema')).toBeNull();
  });

  describe('HTTP', () => {
    let servidor: HttpServer;
    let puerto: number;

    beforeAll(async () => {
      servidor = createHttpServer((_req, res) => res.end('ok'));
      await new Promise<void>((resolve) => servidor.listen(0, '127.0.0.1', resolve));
      puerto = (servidor.address() as { port: number }).port;
    });

    afterAll(() => new Promise<void>((resolve) => servidor.close(() => resolve())));

    it('responde OK cuando el servidor HTTP contesta', async () => {
      const resultado = await verificarHost(`http://127.0.0.1:${puerto}`);
      expect(resultado).toEqual({ estado: 'OK', nota: null });
    });

    it('responde FALLO con nota cuando el puerto está cerrado (conexión rechazada)', async () => {
      const resultado = await verificarHost('http://127.0.0.1:1');
      expect(resultado?.estado).toBe('FALLO');
      expect(resultado?.nota).toBeTruthy();
    });
  });

  describe('TCP', () => {
    let servidor: TcpServer;
    let puerto: number;

    beforeAll(async () => {
      servidor = createTcpServer((socket) => socket.end());
      await new Promise<void>((resolve) => servidor.listen(0, '127.0.0.1', resolve));
      puerto = (servidor.address() as { port: number }).port;
    });

    afterAll(() => new Promise<void>((resolve) => servidor.close(() => resolve())));

    it('responde OK cuando el socket TCP conecta', async () => {
      const resultado = await verificarHost(`127.0.0.1:${puerto}`);
      expect(resultado).toEqual({ estado: 'OK', nota: null });
    });

    it('responde FALLO con nota cuando el puerto TCP está cerrado', async () => {
      const resultado = await verificarHost('127.0.0.1:1');
      expect(resultado?.estado).toBe('FALLO');
      expect(resultado?.nota).toBeTruthy();
    });
  });
});
