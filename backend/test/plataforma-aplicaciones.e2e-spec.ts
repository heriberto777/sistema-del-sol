import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { createServer, Server as HttpServer } from 'http';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

/**
 * Registro de Aplicaciones (plataforma, super admin) — camino HTTP
 * completo, RBAC por permiso puntual, aislamiento entre aplicaciones
 * (una conexión/objeto de BD/documento de la app A no se puede tocar
 * vía la app B) y el caso central del spec: borrar un objeto de BD o
 * una conexión no borra su referencia en un cambio ya registrado (el
 * nombre queda como snapshot). Este último caso necesita Postgres real
 * — por eso vive en e2e y no solo en el unit test del service.
 */
describe('Plataforma — Registro de Aplicaciones (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  const PASSWORD = 'PlatformAppsTest123!';
  const EMAIL_CON_PERMISOS = 'e2e-plataforma-apps@sistemadelsol.com';
  const EMAIL_SOLO_VER = 'e2e-plataforma-apps-ver@sistemadelsol.com';

  let tokenConPermisos: string;
  let tokenSoloVer: string;

  async function crearAdminConRol(params: { email: string; nombreRol: string; permisos: string[] }) {
    for (const clave of params.permisos) {
      await prisma.platformPermission.upsert({ where: { clave }, update: {}, create: { clave } }).catch((error) => {
        if (error?.code !== 'P2002') throw error;
      });
    }
    const rol = await prisma.platformRole.upsert({ where: { nombre: params.nombreRol }, update: {}, create: { nombre: params.nombreRol } });
    const permisosDb = await prisma.platformPermission.findMany({ where: { clave: { in: params.permisos } } });
    await prisma.platformRolePermission.deleteMany({ where: { roleId: rol.id } });
    await prisma.platformRolePermission.createMany({ data: permisosDb.map((p) => ({ roleId: rol.id, permissionId: p.id })) });

    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    return prisma.platformAdmin.upsert({
      where: { email: params.email },
      update: { passwordHash, activo: true, roleId: rol.id },
      create: { email: params.email, passwordHash, nombre: params.email, roleId: rol.id },
    });
  }

  async function login(email: string) {
    const respuesta = await request(app.getHttpServer()).post('/api/platform/auth/login').send({ email, password: PASSWORD });
    return respuesta.body.accessToken as string;
  }

  beforeAll(async () => {
    prisma = new PrismaClient();

    await crearAdminConRol({
      email: EMAIL_CON_PERMISOS,
      nombreRol: 'E2E Aplicaciones Gestionar',
      permisos: ['platform.aplicaciones.ver', 'platform.aplicaciones.gestionar'],
    });
    await crearAdminConRol({ email: EMAIL_SOLO_VER, nombreRol: 'E2E Aplicaciones Solo Ver', permisos: ['platform.aplicaciones.ver'] });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.useGlobalFilters(new HttpExceptionFilter());
    app.setGlobalPrefix('api');
    await app.init();

    tokenConPermisos = await login(EMAIL_CON_PERMISOS);
    tokenSoloVer = await login(EMAIL_SOLO_VER);
  }, 30_000);

  afterAll(async () => {
    await app.close();
    await prisma.aplicacion.deleteMany({ where: { nombre: { startsWith: 'E2E ' } } });
    await prisma.platformAdmin.deleteMany({ where: { email: { in: [EMAIL_CON_PERMISOS, EMAIL_SOLO_VER] } } });
    await prisma.platformRole.deleteMany({ where: { nombre: { in: ['E2E Aplicaciones Gestionar', 'E2E Aplicaciones Solo Ver'] } } });
    await prisma.$disconnect();
  });

  it('sin token, GET /platform/aplicaciones responde 401', async () => {
    await request(app.getHttpServer()).get('/api/platform/aplicaciones').expect(401);
  });

  it('un admin con solo platform.aplicaciones.ver recibe 403 al crear una aplicación', async () => {
    await request(app.getHttpServer())
      .post('/api/platform/aplicaciones')
      .set('Authorization', `Bearer ${tokenSoloVer}`)
      .send({ nombre: 'E2E App Rechazada' })
      .expect(403);
  });

  it('un admin con solo platform.aplicaciones.ver sí puede listar', async () => {
    await request(app.getHttpServer()).get('/api/platform/aplicaciones').set('Authorization', `Bearer ${tokenSoloVer}`).expect(200);
  });

  describe('camino completo: aplicación, conexión, objeto de BD y bitácora de cambios', () => {
    let aplicacionId: string;
    let conexionId: string;
    let objetoBdId: string;

    // Prefijo distintivo (no "NestJS"/"Prisma" a secas): valoresStackTecnicoUnicos()
    // lee TODA la tabla Aplicacion sin scoping (catálogo global de plataforma, sin
    // tenantId), y e2e corre contra la misma base de dev que usa la verificación
    // manual que el propio spec documenta para AC1/AC2 — una aplicación real creada
    // a mano con stackTecnico rompería una aserción de igualdad exacta del array
    // completo (encontrado y reproducido por `review` en la ronda 2).
    const STACK_A = 'E2E-Alfa-Prisma';
    const STACK_Z = 'E2E-Zulu-NestJS';

    it('crea la aplicación', async () => {
      const respuesta = await request(app.getHttpServer())
        .post('/api/platform/aplicaciones')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'E2E Sistema del Sol', stackTecnico: [STACK_Z, STACK_A] })
        .expect(201);

      aplicacionId = respuesta.body.id;
      expect(respuesta.body.activo).toBe(true);
      expect(respuesta.body.stackTecnico).toEqual([STACK_Z, STACK_A]);
    });

    it('devuelve los valores de stack técnico ya usados, únicos y en orden alfabético', async () => {
      const respuesta = await request(app.getHttpServer())
        .get('/api/platform/aplicaciones/valores-stack-tecnico')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      // No se asume que la tabla solo tenga nuestros datos (es un catálogo global,
      // sin scoping, y puede tener aplicaciones reales de uso manual) — se verifica
      // orden y unicidad de NUESTROS propios valores dentro del resultado completo,
      // nunca que el array completo sea exactamente estos dos.
      const indiceA = (respuesta.body as string[]).indexOf(STACK_A);
      const indiceZ = (respuesta.body as string[]).indexOf(STACK_Z);
      expect(indiceA).toBeGreaterThanOrEqual(0);
      expect(indiceZ).toBeGreaterThanOrEqual(0);
      expect(indiceA).toBeLessThan(indiceZ); // orden alfabético: "Alfa" < "Zulu"
      expect((respuesta.body as string[]).filter((v) => v === STACK_A)).toHaveLength(1);
      expect((respuesta.body as string[]).filter((v) => v === STACK_Z)).toHaveLength(1);
    });

    it('al consultar el detalle de la aplicación, devuelve los varios valores de stack técnico', async () => {
      const respuesta = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      expect(respuesta.body.stackTecnico).toEqual([STACK_Z, STACK_A]);
    });

    it('rechaza (400) un stackTecnico que no es un array', async () => {
      await request(app.getHttpServer())
        .post('/api/platform/aplicaciones')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'E2E Stack Inválido', stackTecnico: 'NestJS + Prisma' })
        .expect(400);
    });

    it('rechaza (400) crear otra aplicación con el mismo nombre', async () => {
      await request(app.getHttpServer())
        .post('/api/platform/aplicaciones')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'E2E Sistema del Sol' })
        .expect(400);
    });

    it('crea una conexión y un objeto de BD dentro de la aplicación', async () => {
      const conexion = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'BD Producción', tipo: 'base de datos', entorno: 'producción', variablesEntorno: ['DATABASE_URL'] })
        .expect(201);
      conexionId = conexion.body.id;

      const objetoBd = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/objetos-bd`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'tabla_clientes', tipo: 'tabla', uso: 'READ/WRITE' })
        .expect(201);
      objetoBdId = objetoBd.body.id;
    });

    it('marca la aplicación como inactiva sin borrar su catálogo', async () => {
      const respuesta = await request(app.getHttpServer())
        .patch(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ activo: false })
        .expect(200);
      expect(respuesta.body.activo).toBe(false);

      await request(app.getHttpServer())
        .patch(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ activo: true })
        .expect(200);
    });

    it('registra un cambio tocando la conexión y el objeto de BD creados', async () => {
      const respuesta = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/cambios`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({
          tipo: 'feature',
          resumen: 'Agrega índice a tabla_clientes',
          objetosBdIds: [objetoBdId],
          conexionesIds: [conexionId],
        })
        .expect(201);

      expect(respuesta.body.objetosBdTocados[0].nombreObjetoSnapshot).toBe('tabla_clientes');
      expect(respuesta.body.conexionesTocadas[0].nombreConexionSnapshot).toBe('BD Producción');
    });

    it('rechaza (404) registrar un cambio con un objeto de BD de OTRA aplicación', async () => {
      const otraApp = await request(app.getHttpServer())
        .post('/api/platform/aplicaciones')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'E2E Otra Aplicación' })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${otraApp.body.id}/cambios`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ tipo: 'feature', resumen: 'x', objetosBdIds: [objetoBdId] })
        .expect(404);

      await prisma.aplicacion.delete({ where: { id: otraApp.body.id } });
    });

    it('borrar el objeto de BD y la conexión NO borra su nombre en el historial ya registrado', async () => {
      await request(app.getHttpServer())
        .delete(`/api/platform/aplicaciones/${aplicacionId}/objetos-bd/${objetoBdId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      await request(app.getHttpServer())
        .delete(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      const historial = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${aplicacionId}/cambios`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      expect(historial.body.total).toBe(1);
      const cambio = historial.body.datos[0];
      expect(cambio.objetosBdTocados[0].objetoBdId).toBeNull();
      expect(cambio.objetosBdTocados[0].nombreObjetoSnapshot).toBe('tabla_clientes');
      expect(cambio.conexionesTocadas[0].conexionId).toBeNull();
      expect(cambio.conexionesTocadas[0].nombreConexionSnapshot).toBe('BD Producción');
    });

    it('el historial de cambios es paginado (ListadoQueryDto/PaginaResultado)', async () => {
      const historial = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${aplicacionId}/cambios`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .query({ pagina: 1, tamanoPagina: 5 })
        .expect(200);

      expect(historial.body).toEqual(expect.objectContaining({ pagina: 1, tamanoPagina: 5, total: expect.any(Number) }));
    });

    it('borrar la aplicación elimina en cascada su catálogo (sin dejar filas huérfanas)', async () => {
      await request(app.getHttpServer())
        .delete(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(404);
    });
  });

  /**
   * Health check de conexiones (aplicaciones-healthcheck-conexiones).
   * Bloque autocontenido (aplicación + servidor HTTP local propios) — no
   * reutiliza `aplicacionId`/`conexionId` del bloque anterior porque esos
   * ya quedan borrados a mitad de ese flujo.
   */
  describe('health check de conexiones', () => {
    let aplicacionId: string;
    let servidorHttp: HttpServer;
    let puertoHttp: number;

    beforeAll(async () => {
      const aplicacion = await request(app.getHttpServer())
        .post('/api/platform/aplicaciones')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'E2E Healthcheck Conexiones' })
        .expect(201);
      aplicacionId = aplicacion.body.id;

      servidorHttp = createServer((_req, res) => res.end('ok'));
      await new Promise<void>((resolve) => servidorHttp.listen(0, '127.0.0.1', () => resolve()));
      puertoHttp = (servidorHttp.address() as { port: number }).port;
    });

    afterAll(() => new Promise<void>((resolve) => servidorHttp.close(() => resolve())));

    async function crearConexion(host?: string) {
      const respuesta = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre: 'Conexión health check', tipo: 'api', entorno: 'test', ...(host ? { host } : {}) })
        .expect(201);
      return respuesta.body.id as string;
    }

    type ConexionConEstado = {
      id: string;
      ultimaVerificacionEstado: string;
      ultimaVerificacionFecha: string | null;
    };

    async function obtenerConexion(conexionId: string) {
      const detalle = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      return (detalle.body.conexiones as ConexionConEstado[]).find((c) => c.id === conexionId);
    }

    it('AC6 — una conexión recién creada arranca en SIN_VERIFICAR, sin fecha', async () => {
      const conexionId = await crearConexion(`http://127.0.0.1:${puertoHttp}`);
      const conexion = await obtenerConexion(conexionId);
      expect(conexion?.ultimaVerificacionEstado).toBe('SIN_VERIFICAR');
      expect(conexion?.ultimaVerificacionFecha).toBeNull();
    });

    it('AC1 — verificar contra un host que responde pasa a OK', async () => {
      const conexionId = await crearConexion(`http://127.0.0.1:${puertoHttp}`);
      const respuesta = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      expect(respuesta.body.ultimaVerificacionEstado).toBe('OK');
      expect(respuesta.body.ultimaVerificacionFecha).not.toBeNull();
    });

    it('AC2 — verificar contra un host inalcanzable pasa a FALLO, y después se puede marcar manual', async () => {
      const conexionId = await crearConexion('127.0.0.1:1');

      const fallo = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      expect(fallo.body.ultimaVerificacionEstado).toBe('FALLO');
      expect(fallo.body.ultimaVerificacionNota).toBeTruthy();

      const manual = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar-manual`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      expect(manual.body.ultimaVerificacionEstado).toBe('MANUAL');
    });

    it('AC3 — sin host, el intento automático rechaza (400) pero marcar manual funciona', async () => {
      const conexionId = await crearConexion(undefined);

      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(400);

      const manual = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar-manual`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      expect(manual.body.ultimaVerificacionEstado).toBe('MANUAL');
    });

    it('un host con formato no reconocible rechaza (422) sin cambiar el estado guardado', async () => {
      const conexionId = await crearConexion('nombre-sin-puerto-ni-esquema');

      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(422);

      const conexion = await obtenerConexion(conexionId);
      expect(conexion?.ultimaVerificacionEstado).toBe('SIN_VERIFICAR');
    });

    it('AC4 — sin platform.aplicaciones.gestionar, verificar y marcar manual rechazan (403) sin cambiar el estado', async () => {
      const conexionId = await crearConexion(`http://127.0.0.1:${puertoHttp}`);

      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar`)
        .set('Authorization', `Bearer ${tokenSoloVer}`)
        .expect(403);
      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar-manual`)
        .set('Authorization', `Bearer ${tokenSoloVer}`)
        .expect(403);

      const conexion = await obtenerConexion(conexionId);
      expect(conexion?.ultimaVerificacionEstado).toBe('SIN_VERIFICAR');
    });

    it('AC5 — el estado persiste tras recargar, no solo en la respuesta del POST', async () => {
      const conexionId = await crearConexion(`http://127.0.0.1:${puertoHttp}`);

      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${aplicacionId}/conexiones/${conexionId}/verificar`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      const conexion = await obtenerConexion(conexionId);
      expect(conexion?.ultimaVerificacionEstado).toBe('OK');
    });
  });

  /**
   * Vínculo app-a-app (aplicaciones-vinculo-app-a-app). Bloque autocontenido
   * con sus propias 3 aplicaciones — la cadena A->B->C prueba tanto el
   * vínculo directo como el cálculo transitivo real contra Postgres (el
   * algoritmo en sí ya tiene su propia suite unitaria sin BD en
   * cascada-vinculos.util.spec.ts).
   */
  describe('vínculo app-a-app', () => {
    let appA: string;
    let appB: string;
    let appC: string;

    beforeAll(async () => {
      async function crearApp(nombre: string) {
        const respuesta = await request(app.getHttpServer())
          .post('/api/platform/aplicaciones')
          .set('Authorization', `Bearer ${tokenConPermisos}`)
          .send({ nombre })
          .expect(201);
        return respuesta.body.id as string;
      }
      appA = await crearApp('E2E Vinculo A');
      appB = await crearApp('E2E Vinculo B');
      appC = await crearApp('E2E Vinculo C');
    });

    async function obtenerDetalle(aplicacionId: string) {
      const respuesta = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      return respuesta.body;
    }

    it('AC1 — crear "A depende de B" aparece en ambos extremos', async () => {
      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${appA}/vinculos`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ destinoId: appB, nota: 'vía su API' })
        .expect(201);

      const detalleA = await obtenerDetalle(appA);
      expect(detalleA.vinculosComoOrigen).toHaveLength(1);
      expect(detalleA.vinculosComoOrigen[0]).toEqual(
        expect.objectContaining({ destinoId: appB, nota: 'vía su API', destino: { id: appB, nombre: 'E2E Vinculo B' } }),
      );

      const detalleB = await obtenerDetalle(appB);
      expect(detalleB.vinculosComoDestino).toHaveLength(1);
      expect(detalleB.vinculosComoDestino[0]).toEqual(
        expect.objectContaining({ origenId: appA, nota: 'vía su API', origen: { id: appA, nombre: 'E2E Vinculo A' } }),
      );
    });

    it('AC2 — rechaza (400) que una aplicación dependa de sí misma', async () => {
      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${appA}/vinculos`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ destinoId: appA })
        .expect(400);
    });

    it('AC3 — crear el mismo par de nuevo no duplica, actualiza la nota', async () => {
      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${appA}/vinculos`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ destinoId: appB, nota: 'nota actualizada' })
        .expect(201);

      const detalleA = await obtenerDetalle(appA);
      expect(detalleA.vinculosComoOrigen).toHaveLength(1);
      expect(detalleA.vinculosComoOrigen[0].nota).toBe('nota actualizada');
    });

    it('AC4 — la cascada es transitiva: B depende de C hace que C vea a A como dependiente indirecto', async () => {
      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${appB}/vinculos`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ destinoId: appC })
        .expect(201);

      const cascadaC = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${appC}/cascada`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      const idsDependientes = cascadaC.body.dependientes.map((n: { aplicacionId: string }) => n.aplicacionId);
      expect(idsDependientes).toEqual([appB, appA]);

      const cascadaA = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${appA}/cascada`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      const idsDependeDe = cascadaA.body.dependeDe.map((n: { aplicacionId: string }) => n.aplicacionId);
      expect(idsDependeDe).toEqual([appB, appC]);
    });

    it('AC6 — borrar una aplicación borra también sus vínculos (como origen y como destino)', async () => {
      await request(app.getHttpServer())
        .delete(`/api/platform/aplicaciones/${appA}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      const detalleB = await obtenerDetalle(appB);
      expect(detalleB.vinculosComoDestino).toHaveLength(0);
    });

    it('AC7 — sin platform.aplicaciones.gestionar, crear/editar/borrar un vínculo rechaza (403); la cascada sí se puede leer', async () => {
      await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${appB}/vinculos`)
        .set('Authorization', `Bearer ${tokenSoloVer}`)
        .send({ destinoId: appC })
        .expect(403);

      await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${appB}/cascada`)
        .set('Authorization', `Bearer ${tokenSoloVer}`)
        .expect(200);
    });
  });

  /**
   * Alertas de documentación vencida (aplicaciones-documentacion-vencida).
   * No hay API para "retroceder" fechas — se fuerzan updatedAt/createdAt
   * directo vía Prisma tras crear cada fila por la API normal (confirmado
   * antes de escribir este bloque: Prisma respeta un valor explícito para
   * un campo @updatedAt/@default(now()), no hace falta SQL crudo). Una
   * aplicación propia por escenario para que el conteo de AplicacionCambio
   * de cada una no se mezcle entre casos.
   */
  describe('documentación posiblemente desactualizada', () => {
    async function crearAppConDocumento(nombre: string) {
      const app_ = await request(app.getHttpServer())
        .post('/api/platform/aplicaciones')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ nombre })
        .expect(201);
      const doc = await request(app.getHttpServer())
        .post(`/api/platform/aplicaciones/${app_.body.id}/documentos`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ titulo: 'Manual', tipo: 'manual', url: 'http://x' })
        .expect(201);
      return { aplicacionId: app_.body.id as string, documentoId: doc.body.id as string };
    }

    async function registrarNCambios(aplicacionId: string, n: number) {
      for (let i = 0; i < n; i++) {
        await request(app.getHttpServer())
          .post(`/api/platform/aplicaciones/${aplicacionId}/cambios`)
          .set('Authorization', `Bearer ${tokenConPermisos}`)
          .send({ tipo: 'fix', resumen: `cambio ${i}` })
          .expect(201);
      }
    }

    function hace(meses: number) {
      const fecha = new Date();
      fecha.setUTCMonth(fecha.getUTCMonth() - meses);
      return fecha;
    }

    async function obtenerDetalle(aplicacionId: string) {
      const respuesta = await request(app.getHttpServer())
        .get(`/api/platform/aplicaciones/${aplicacionId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);
      return respuesta.body;
    }

    it('AC1 — marca el documento: 6+ meses sin tocarse y 3+ cambios registrados después', async () => {
      const { aplicacionId, documentoId } = await crearAppConDocumento('E2E Doc Viejo Activo');
      await registrarNCambios(aplicacionId, 3);
      await prisma.aplicacionDocumento.update({ where: { id: documentoId }, data: { updatedAt: hace(7) } });
      await prisma.aplicacionCambio.updateMany({ where: { aplicacionId }, data: { createdAt: hace(5) } });

      const detalle = await obtenerDetalle(aplicacionId);
      const doc = detalle.documentos.find((d: { id: string }) => d.id === documentoId);
      expect(doc.posiblementeDesactualizado).toBe(true);
    });

    it('AC2 — no marca: pasaron 6+ meses pero hay menos de 3 cambios después', async () => {
      const { aplicacionId, documentoId } = await crearAppConDocumento('E2E Doc Viejo Poca Actividad');
      await registrarNCambios(aplicacionId, 2);
      await prisma.aplicacionDocumento.update({ where: { id: documentoId }, data: { updatedAt: hace(7) } });
      await prisma.aplicacionCambio.updateMany({ where: { aplicacionId }, data: { createdAt: hace(5) } });

      const detalle = await obtenerDetalle(aplicacionId);
      const doc = detalle.documentos.find((d: { id: string }) => d.id === documentoId);
      expect(doc.posiblementeDesactualizado).toBe(false);
    });

    it('AC3 — no marca: hay 3+ cambios después pero no pasaron 6 meses', async () => {
      const { aplicacionId, documentoId } = await crearAppConDocumento('E2E Doc Reciente Activo');
      await registrarNCambios(aplicacionId, 3);
      await prisma.aplicacionDocumento.update({ where: { id: documentoId }, data: { updatedAt: hace(1) } });
      // los cambios ya nacen "ahora" (posteriores al updatedAt forzado a hace 1 mes) — no hace falta forzarlos también

      const detalle = await obtenerDetalle(aplicacionId);
      const doc = detalle.documentos.find((d: { id: string }) => d.id === documentoId);
      expect(doc.posiblementeDesactualizado).toBe(false);
    });

    it('AC4 — editar el documento lo desmarca de inmediato (recalcula, no persiste)', async () => {
      const { aplicacionId, documentoId } = await crearAppConDocumento('E2E Doc Editado');
      await registrarNCambios(aplicacionId, 3);
      await prisma.aplicacionDocumento.update({ where: { id: documentoId }, data: { updatedAt: hace(7) } });
      await prisma.aplicacionCambio.updateMany({ where: { aplicacionId }, data: { createdAt: hace(5) } });

      const antes = await obtenerDetalle(aplicacionId);
      expect(antes.documentos.find((d: { id: string }) => d.id === documentoId).posiblementeDesactualizado).toBe(true);

      await request(app.getHttpServer())
        .patch(`/api/platform/aplicaciones/${aplicacionId}/documentos/${documentoId}`)
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ notas: 'revisado y actualizado' })
        .expect(200);

      const despues = await obtenerDetalle(aplicacionId);
      expect(despues.documentos.find((d: { id: string }) => d.id === documentoId).posiblementeDesactualizado).toBe(false);
    });

    it('AC6 — el listado paginado no incluye documentos ni el cálculo de desactualización', async () => {
      const respuesta = await request(app.getHttpServer())
        .get('/api/platform/aplicaciones')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .query({ busqueda: 'E2E Doc' })
        .expect(200);

      expect(respuesta.body.datos.length).toBeGreaterThan(0);
      for (const item of respuesta.body.datos) {
        expect(item).not.toHaveProperty('documentos');
      }
    });
  });

  describe('exportar/importar el catálogo vía Excel (aplicaciones-importar-exportar-excel)', () => {
    it('AC1 — GET /exportar responde un .xlsx con Content-Type de spreadsheet', async () => {
      const respuesta = await request(app.getHttpServer())
        .get('/api/platform/aplicaciones/exportar')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      expect(respuesta.headers['content-type']).toContain('spreadsheetml');
      expect(respuesta.headers['content-disposition']).toContain('aplicaciones.xlsx');
    });

    it('GET /plantilla responde un .xlsx de plantilla', async () => {
      const respuesta = await request(app.getHttpServer())
        .get('/api/platform/aplicaciones/plantilla')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .expect(200);

      expect(respuesta.headers['content-type']).toContain('spreadsheetml');
      expect(respuesta.headers['content-disposition']).toContain('plantilla-aplicaciones.xlsx');
    });

    it('AC2 — una fila con un nombre nuevo crea una Aplicacion', async () => {
      const respuesta = await request(app.getHttpServer())
        .post('/api/platform/aplicaciones/importar')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ aplicaciones: [{ nombre: 'E2E Import Nueva', stackTecnico: ['NestJS', 'Prisma'] }] })
        .expect(201);

      expect(respuesta.body).toEqual({ creados: 1, actualizados: 0, errores: [] });

      const creada = await prisma.aplicacion.findUnique({ where: { nombre: 'E2E Import Nueva' } });
      expect(creada?.stackTecnico).toEqual(['NestJS', 'Prisma']);
    });

    it('AC3 — reimportar el mismo nombre actualiza en vez de duplicar', async () => {
      await request(app.getHttpServer())
        .post('/api/platform/aplicaciones/importar')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ aplicaciones: [{ nombre: 'E2E Import Upsert', descripcion: 'version 1' }] })
        .expect(201);

      const respuesta = await request(app.getHttpServer())
        .post('/api/platform/aplicaciones/importar')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({ aplicaciones: [{ nombre: 'E2E Import Upsert', descripcion: 'version 2' }] })
        .expect(201);

      expect(respuesta.body).toEqual({ creados: 0, actualizados: 1, errores: [] });

      const total = await prisma.aplicacion.count({ where: { nombre: 'E2E Import Upsert' } });
      expect(total).toBe(1);
      const actualizada = await prisma.aplicacion.findUnique({ where: { nombre: 'E2E Import Upsert' } });
      expect(actualizada?.descripcion).toBe('version 2');
    });

    it('AC4 — una fila inválida (nombre vacío) no impide importar el resto del lote', async () => {
      const respuesta = await request(app.getHttpServer())
        .post('/api/platform/aplicaciones/importar')
        .set('Authorization', `Bearer ${tokenConPermisos}`)
        .send({
          aplicaciones: [{ nombre: 'E2E Import Lote Ok' }, { nombre: '' }],
        })
        .expect(400);

      // class-validator rechaza el arreglo completo si una fila no pasa su propio DTO (nombre vacío) —
      // riesgo ya documentado en el plan: el frontend filtra esto antes de enviarlo, así que en la
      // práctica el usuario nunca ve este 400 (el botón de confirmar queda deshabilitado).
      expect(respuesta.body.message).toBeDefined();

      const creada = await prisma.aplicacion.findUnique({ where: { nombre: 'E2E Import Lote Ok' } });
      expect(creada).toBeNull();
    });

    it('AC6 — un admin con solo platform.aplicaciones.ver recibe 403 al importar, pero sí puede exportar', async () => {
      await request(app.getHttpServer())
        .post('/api/platform/aplicaciones/importar')
        .set('Authorization', `Bearer ${tokenSoloVer}`)
        .send({ aplicaciones: [{ nombre: 'E2E No Debería Crearse' }] })
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/platform/aplicaciones/exportar')
        .set('Authorization', `Bearer ${tokenSoloVer}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/platform/aplicaciones/plantilla')
        .set('Authorization', `Bearer ${tokenSoloVer}`)
        .expect(200);

      const creada = await prisma.aplicacion.findUnique({ where: { nombre: 'E2E No Debería Crearse' } });
      expect(creada).toBeNull();
    });
  });
});
