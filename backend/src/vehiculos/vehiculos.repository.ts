import { Injectable } from '@nestjs/common';
import { CombustibleVehiculo, CondicionVehiculo, TipoVehiculo } from '@prisma/client';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';

const INCLUDE_VEHICULO = {
  agente: { select: { id: true, nombre: true } },
  imagenes: { orderBy: { orden: 'asc' as const } },
};

/** Un solo repositorio para el plugin — mismo criterio que InmobiliariaRepository/ProyectosRepository. */
@Injectable()
export class VehiculosRepository {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  private get db() {
    return this.tenantPrisma.client;
  }

  async resumen() {
    const porEstado = await this.db.vehiculo.groupBy({ by: ['estado'], _count: { _all: true } });
    return {
      vehiculosPorEstado: Object.fromEntries(porEstado.map((v) => [v.estado, v._count._all])),
    };
  }

  crearVehiculo(dto: CrearVehiculoDto, tenantId: string) {
    const { imagenes, ...datos } = dto;
    return this.db.$transaction(async (tx) => {
      const vehiculo = await tx.vehiculo.create({ data: { ...datos, tenantId } });
      if (imagenes?.length) {
        await tx.imagenVehiculo.createMany({
          data: imagenes.map((img, orden) => ({ vehiculoId: vehiculo.id, imagen: img.imagen, orden })),
        });
      }
      return tx.vehiculo.findUniqueOrThrow({ where: { id: vehiculo.id }, include: INCLUDE_VEHICULO });
    });
  }

  listarVehiculos(params: {
    skip: number;
    take: number;
    busqueda?: string;
    marca?: string;
    tipo?: TipoVehiculo;
    condicion?: CondicionVehiculo;
    combustible?: CombustibleVehiculo;
    agenteId?: string;
  }) {
    const where = {
      ...(params.busqueda
        ? {
            OR: [
              { titulo: { contains: params.busqueda, mode: 'insensitive' as const } },
              { codigo: { contains: params.busqueda, mode: 'insensitive' as const } },
              { marca: { contains: params.busqueda, mode: 'insensitive' as const } },
              { modelo: { contains: params.busqueda, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(params.marca ? { marca: { equals: params.marca, mode: 'insensitive' as const } } : {}),
      ...(params.tipo ? { tipo: params.tipo } : {}),
      ...(params.condicion ? { condicion: params.condicion } : {}),
      ...(params.combustible ? { combustible: params.combustible } : {}),
      ...(params.agenteId ? { agenteId: params.agenteId } : {}),
    };
    return Promise.all([
      this.db.vehiculo.findMany({ where, orderBy: { createdAt: 'desc' }, skip: params.skip, take: params.take, include: INCLUDE_VEHICULO }),
      this.db.vehiculo.count({ where }),
    ]);
  }

  buscarVehiculoPorId(id: string) {
    return this.db.vehiculo.findUniqueOrThrow({ where: { id }, include: INCLUDE_VEHICULO });
  }

  actualizarVehiculo(id: string, dto: Partial<CrearVehiculoDto>) {
    const { imagenes, ...datos } = dto;
    return this.db.$transaction(async (tx) => {
      await tx.vehiculo.update({ where: { id }, data: datos });
      if (imagenes !== undefined) {
        await tx.imagenVehiculo.deleteMany({ where: { vehiculoId: id } });
        if (imagenes.length) {
          await tx.imagenVehiculo.createMany({ data: imagenes.map((img, orden) => ({ vehiculoId: id, imagen: img.imagen, orden })) });
        }
      }
      return tx.vehiculo.findUniqueOrThrow({ where: { id }, include: INCLUDE_VEHICULO });
    });
  }

  eliminarVehiculo(id: string) {
    return this.db.vehiculo.delete({ where: { id } });
  }
}
