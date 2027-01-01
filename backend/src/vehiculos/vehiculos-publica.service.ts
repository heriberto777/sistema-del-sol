import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { resolverTenantPublicoVehiculos } from './resolver-tenant-publico-vehiculos';
import { resolverConfigVehiculos } from './resolver-config-vehiculos';
import { ListadoVehiculosPublicoQueryDto } from './dto/listado-vehiculos-publico-query.dto';
import { paginar } from '../common/types/pagina-resultado';

const INCLUDE_VEHICULO_PUBLICO = {
  imagenes: { orderBy: { orden: 'asc' as const } },
  agente: { select: { nombre: true, telefono: true } },
};

/**
 * Catálogo PÚBLICO de vehículos (sin JWT) — mismo criterio que
 * InmobiliariaPublicaService: `PrismaService` global (no
 * `TenantPrismaService`) con el `tenantId` ya resuelto por
 * `resolverTenantPublicoVehiculos`. Solo expone vehículos
 * `estado: 'ACTIVO'` y `visibleEnPortal: true` — pausados/reservados/
 * vendidos u ocultados puntualmente quedan fuera (siguen visibles en
 * el panel admin).
 */
@Injectable()
export class VehiculosPublicaService {
  constructor(private readonly prisma: PrismaService) {}

  async config(subdominio: string) {
    const tenant = await resolverTenantPublicoVehiculos(this.prisma, subdominio);
    const personalizacion = await resolverConfigVehiculos(this.prisma, tenant.id);
    return {
      nombre: tenant.nombre,
      ...personalizacion,
      // Va DESPUÉS del spread para no quedar pisado por
      // `personalizacion.logo` cuando es undefined — mismo criterio que
      // InmobiliariaPublicaService.config.
      logo: personalizacion.logo ?? tenant.logo,
    };
  }

  async listar(subdominio: string, query: ListadoVehiculosPublicoQueryDto) {
    const tenant = await resolverTenantPublicoVehiculos(this.prisma, subdominio);
    const { pagina, tamanoPagina, skip, take } = paginar(query.pagina, query.tamanoPagina);

    const where = {
      tenantId: tenant.id,
      estado: 'ACTIVO' as const,
      visibleEnPortal: true,
      ...(query.marca ? { marca: { equals: query.marca, mode: 'insensitive' as const } } : {}),
      ...(query.tipo ? { tipo: query.tipo } : {}),
      ...(query.condicion ? { condicion: query.condicion } : {}),
      ...(query.combustible ? { combustible: query.combustible } : {}),
      ...(query.busqueda
        ? {
            OR: [
              { titulo: { contains: query.busqueda, mode: 'insensitive' as const } },
              { marca: { contains: query.busqueda, mode: 'insensitive' as const } },
              { modelo: { contains: query.busqueda, mode: 'insensitive' as const } },
              { ubicacion: { contains: query.busqueda, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(query.precioMin !== undefined || query.precioMax !== undefined
        ? { precio: { ...(query.precioMin !== undefined ? { gte: query.precioMin } : {}), ...(query.precioMax !== undefined ? { lte: query.precioMax } : {}) } }
        : {}),
      ...(query.anioMin !== undefined ? { anio: { gte: query.anioMin } } : {}),
      // Favoritos/comparador — el visitante manda los ids que guardó en su
      // navegador (localStorage, sin cuenta), acá solo se verifica que
      // sigan siendo del tenant y visibles (ver comentario en buscarPorId).
      ...(query.ids?.length ? { id: { in: query.ids } } : {}),
    };

    const [datos, total] = await Promise.all([
      this.prisma.vehiculo.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take, include: INCLUDE_VEHICULO_PUBLICO }),
      this.prisma.vehiculo.count({ where }),
    ]);
    return { datos, total, pagina, tamanoPagina };
  }

  async buscarPorId(subdominio: string, id: string) {
    const tenant = await resolverTenantPublicoVehiculos(this.prisma, subdominio);
    const vehiculo = await this.prisma.vehiculo.findFirst({
      where: { id, tenantId: tenant.id, estado: 'ACTIVO', visibleEnPortal: true },
      include: INCLUDE_VEHICULO_PUBLICO,
    });
    // findFirst (no findFirstOrThrow) — acá SÍ hace falta el 404 explícito
    // en vez de dejar propagar el error de Prisma, mismo criterio que
    // InmobiliariaPublicaService.buscarPorId.
    if (!vehiculo) throw new NotFoundException('Vehículo no encontrado');
    return vehiculo;
  }
}
