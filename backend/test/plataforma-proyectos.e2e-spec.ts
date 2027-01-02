import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

/**
 * Proyectos propios de Plataforma (super admin) — camino HTTP completo:
 * alta manual, copia puntual (snapshot) desde un Proyecto de un tenant
 * real, independencia de la copia tras borrar el original, RBAC por
 * permiso puntual y la lectura cross-tenant intencional (AC5). Requiere
 * Postgres real — el mapeo de campos/suma de horas ya tiene su propia
 * suite con mocks en plataforma-proyectos.service.spec.ts; aquí se prueba
 * el camino completo contra datos reales.
 */
describe('Plataforma — Proyectos propios de Plataforma (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  const PASSWORD = 'PlatformProyectosTest123!';
  const EMAIL_CON_PERMISOS = 'e2e-plataforma-proyectos@sistemadelsol.com';
  const EMAIL_SOLO_VER = 'e2e-plataforma-proyectos-ver@sistemadelsol.com';

  let tokenConPermisos: string;
  let tokenSoloVer: string;
  const tenantIds: string[] = [];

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

  async function crearTenantConProyecto(params: { nombreTenant: string; subdominio: string; nombreProyecto: string }) {
    const plan = await prisma.plan.upsert({
      where: { nombre: 'E2E Plataforma Proyectos Plan' },
      update: { precio: 500 },
      create: { nombre: 'E2E Plataforma Proyectos Plan', precio: 500 },
    });
    const tenant = await prisma.tenant.create({
      data: { nombre: params.nombreTenant, subdominio: params.subdominio, planId: plan.id },
    });
    tenantIds.push(tenant.id);

    const cliente = await prisma.cliente.create({ data: { tenantId: tenant.id, nombre: 'Cliente E2E' } });
    const proyecto = await prisma.proyecto.create({
      data: {
        tenantId: tenant.id,
        nombre: params.nombreProyecto,
        descripcion: 'Descripción del proyecto de tenant',
        clienteId: cliente.id,
        presupuesto: 10000,
        estado: 'EN_CURSO',
      },
    });

    const empleado = await prisma.empleado.create({
      data: {
        tenantId: tenant.id,
        nombre: 'Empleado E2E',
        cedula: '000-0000000-0',
        cargo: 'Desarrollador',
        fechaIngreso: new Date('2026-01-01'),
        salarioBrutoMensual: 50000,
      },
    });
    const tarea = await prisma.tareaProyecto.create({
      data: { tenantId: tenant.id, proyectoId: proyecto.id, titulo: 'Tarea E2E' },
    });
    await prisma.registroHoraProyecto.create({
      data: { tenantId: tenant.id, tareaId: tarea.id, empleadoId: empleado.id, fecha: new Date('2027-01-02'), horas: 8 },
    });

    return { tenant, proyecto };
  }

  beforeAll(async () => {
    prisma = new PrismaClient();

    await crearAdminConRol({
      email: EMAIL_CON_PERMISOS,
      nombreRol: 'E2E Proyectos Gestionar',
      permisos: ['platform.proyectos.ver', 'platform.proyectos.gestionar'],
    });
    await crearAdminConRol({ email: EMAIL_SOLO_VER, nombreRol: 'E2E Proyectos Solo Ver', permisos: ['platform.proyectos.ver'] });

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
    await prisma.proyectoPlataforma.deleteMany({ where: { nombre: { startsWith: 'E2E ' } } });
    await prisma.platformAdmin.deleteMany({ where: { email: { in: [EMAIL_CON_PERMISOS, EMAIL_SOLO_VER] } } });
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
    await prisma.$disconnect();
  });

  it('AC1 — alta manual crea un proyecto sin origen de tenant', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/api/platform/proyectos')
      .set('Authorization', `Bearer ${tokenConPermisos}`)
      .send({ nombre: 'E2E Proyecto manual', estado: 'PLANIFICADO' });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.origenTenantId).toBeNull();
  });

  it('AC2/AC3/AC5 — copia desde un tenant, suma horas reales, y sobrevive al borrado del original', async () => {
    const { tenant, proyecto } = await crearTenantConProyecto({
      nombreTenant: 'E2E Tenant Proyectos A',
      subdominio: 'e2e-tenant-proyectos-a',
      nombreProyecto: 'E2E Proyecto de tenant A',
    });

    const copia = await request(app.getHttpServer())
      .post('/api/platform/proyectos/copiar-desde-tenant')
      .set('Authorization', `Bearer ${tokenConPermisos}`)
      .send({ tenantId: tenant.id, proyectoId: proyecto.id });

    expect(copia.status).toBe(201);
    expect(copia.body.nombre).toBe('E2E Proyecto de tenant A');
    expect(copia.body.cliente).toBe('E2E Tenant Proyectos A');
    expect(copia.body.origenTenantId).toBe(tenant.id);
    expect(Number(copia.body.horasAcumuladas)).toBe(8);

    // Borra el Proyecto original del tenant — la copia no debe cambiar.
    await prisma.proyecto.delete({ where: { id: proyecto.id } });

    const verCopia = await request(app.getHttpServer())
      .get(`/api/platform/proyectos/${copia.body.id}`)
      .set('Authorization', `Bearer ${tokenConPermisos}`);

    expect(verCopia.status).toBe(200);
    expect(verCopia.body.nombre).toBe('E2E Proyecto de tenant A');
  });

  it('AC5 — puede copiar de un segundo tenant distinto sin sesión previa en ninguno', async () => {
    const { tenant, proyecto } = await crearTenantConProyecto({
      nombreTenant: 'E2E Tenant Proyectos B',
      subdominio: 'e2e-tenant-proyectos-b',
      nombreProyecto: 'E2E Proyecto de tenant B',
    });

    const copia = await request(app.getHttpServer())
      .post('/api/platform/proyectos/copiar-desde-tenant')
      .set('Authorization', `Bearer ${tokenConPermisos}`)
      .send({ tenantId: tenant.id, proyectoId: proyecto.id });

    expect(copia.status).toBe(201);
    expect(copia.body.origenTenantNombre).toBe('E2E Tenant Proyectos B');
  });

  it('AC4 — un admin con solo .ver recibe 403 en mutaciones pero 200 en lecturas', async () => {
    const crear = await request(app.getHttpServer())
      .post('/api/platform/proyectos')
      .set('Authorization', `Bearer ${tokenSoloVer}`)
      .send({ nombre: 'E2E No debería crearse' });
    expect(crear.status).toBe(403);

    const listar = await request(app.getHttpServer()).get('/api/platform/proyectos').set('Authorization', `Bearer ${tokenSoloVer}`);
    expect(listar.status).toBe(200);
  });
});
