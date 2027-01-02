import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PlataformaProyectosRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- ProyectoPlataforma ----------

  listar(params: { skip: number; take: number; busqueda?: string }) {
    const where = params.busqueda ? { nombre: { contains: params.busqueda, mode: 'insensitive' as const } } : {};
    return Promise.all([
      this.prisma.proyectoPlataforma.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.proyectoPlataforma.count({ where }),
    ]);
  }

  obtenerPorId(id: string) {
    return this.prisma.proyectoPlataforma.findUnique({ where: { id } });
  }

  crear(data: Prisma.ProyectoPlataformaCreateInput) {
    return this.prisma.proyectoPlataforma.create({ data });
  }

  actualizar(id: string, data: Prisma.ProyectoPlataformaUpdateInput) {
    return this.prisma.proyectoPlataforma.update({ where: { id }, data });
  }

  eliminar(id: string) {
    return this.prisma.proyectoPlataforma.delete({ where: { id } });
  }

  // ---------- Lectura cross-tenant (solo lectura — nunca escribe en el tenant) ----------

  listarTenants() {
    return this.prisma.tenant.findMany({
      select: { id: true, nombre: true },
      orderBy: { nombre: 'asc' },
    });
  }

  listarProyectosDeTenant(tenantId: string) {
    return this.prisma.proyecto.findMany({
      where: { tenantId },
      select: { id: true, nombre: true, estado: true, presupuesto: true },
      orderBy: { nombre: 'asc' },
    });
  }

  obtenerProyectoDeTenant(tenantId: string, proyectoId: string) {
    return this.prisma.proyecto.findFirst({ where: { id: proyectoId, tenantId } });
  }

  async sumarHorasDeProyecto(proyectoId: string) {
    const resultado = await this.prisma.registroHoraProyecto.aggregate({
      where: { tarea: { proyectoId } },
      _sum: { horas: true },
    });
    return resultado._sum.horas ?? new Prisma.Decimal(0);
  }

  async sumarCostoDeProyecto(proyectoId: string) {
    const resultado = await this.prisma.gastoMenor.aggregate({
      where: { proyectoId },
      _sum: { total: true },
    });
    return resultado._sum.total ?? new Prisma.Decimal(0);
  }
}
