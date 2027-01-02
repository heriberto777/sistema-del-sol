import { Injectable, NotFoundException } from '@nestjs/common';
import { ListadoQueryDto } from '../common/dto/listado-query.dto';
import { paginar } from '../common/types/pagina-resultado';
import { PlataformaProyectosRepository } from './plataforma-proyectos.repository';
import { CrearProyectoPlataformaDto } from './dto/crear-proyecto-plataforma.dto';
import { ActualizarProyectoPlataformaDto } from './dto/actualizar-proyecto-plataforma.dto';
import { CopiarDesdeTenantDto } from './dto/copiar-desde-tenant.dto';

@Injectable()
export class PlataformaProyectosService {
  constructor(private readonly repository: PlataformaProyectosRepository) {}

  async listar(query: ListadoQueryDto) {
    const { pagina, tamanoPagina, skip, take } = paginar(query.pagina, query.tamanoPagina);
    const [datos, total] = await this.repository.listar({ skip, take, busqueda: query.busqueda });
    return { datos, total, pagina, tamanoPagina };
  }

  async obtener(id: string) {
    const proyecto = await this.repository.obtenerPorId(id);
    if (!proyecto) throw new NotFoundException('Proyecto no encontrado');
    return proyecto;
  }

  crear(dto: CrearProyectoPlataformaDto) {
    return this.repository.crear({
      nombre: dto.nombre,
      descripcion: dto.descripcion,
      cliente: dto.cliente,
      responsable: dto.responsable,
      presupuesto: dto.presupuesto,
      estado: dto.estado,
      fechaInicio: dto.fechaInicio ? new Date(dto.fechaInicio) : undefined,
      fechaFinEstimada: dto.fechaFinEstimada ? new Date(dto.fechaFinEstimada) : undefined,
    });
  }

  async actualizar(id: string, dto: ActualizarProyectoPlataformaDto) {
    await this.obtener(id);
    return this.repository.actualizar(id, {
      ...(dto.nombre !== undefined ? { nombre: dto.nombre } : {}),
      ...(dto.descripcion !== undefined ? { descripcion: dto.descripcion } : {}),
      ...(dto.cliente !== undefined ? { cliente: dto.cliente } : {}),
      ...(dto.responsable !== undefined ? { responsable: dto.responsable } : {}),
      ...(dto.presupuesto !== undefined ? { presupuesto: dto.presupuesto } : {}),
      ...(dto.estado !== undefined ? { estado: dto.estado } : {}),
      ...(dto.fechaInicio !== undefined ? { fechaInicio: new Date(dto.fechaInicio) } : {}),
      ...(dto.fechaFinEstimada !== undefined ? { fechaFinEstimada: new Date(dto.fechaFinEstimada) } : {}),
    });
  }

  async eliminar(id: string) {
    await this.obtener(id);
    await this.repository.eliminar(id);
  }

  listarTenantsDisponibles() {
    return this.repository.listarTenants();
  }

  listarProyectosDeTenant(tenantId: string) {
    return this.repository.listarProyectosDeTenant(tenantId);
  }

  async copiarDesdeTenant(dto: CopiarDesdeTenantDto) {
    const tenants = await this.repository.listarTenants();
    const tenant = tenants.find((t) => t.id === dto.tenantId);
    if (!tenant) throw new NotFoundException('Tenant no encontrado');

    const proyecto = await this.repository.obtenerProyectoDeTenant(dto.tenantId, dto.proyectoId);
    if (!proyecto) throw new NotFoundException('Proyecto no encontrado en ese tenant');

    const [horasAcumuladas, costoAcumulado] = await Promise.all([
      this.repository.sumarHorasDeProyecto(proyecto.id),
      this.repository.sumarCostoDeProyecto(proyecto.id),
    ]);

    return this.repository.crear({
      nombre: proyecto.nombre,
      descripcion: proyecto.descripcion,
      cliente: tenant.nombre,
      presupuesto: proyecto.presupuesto ?? undefined,
      estado: proyecto.estado,
      fechaInicio: proyecto.fechaInicio,
      fechaFinEstimada: proyecto.fechaFinEstimada,
      horasAcumuladas,
      costoAcumulado,
      origenTenantId: tenant.id,
      origenTenantNombre: tenant.nombre,
      origenProyectoId: proyecto.id,
      origenProyectoNombre: proyecto.nombre,
      fechaCopia: new Date(),
    });
  }
}
