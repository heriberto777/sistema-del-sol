import { Injectable } from '@nestjs/common';
import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { CombustibleVehiculo, CondicionVehiculo, TipoVehiculo } from '@prisma/client';
import { VehiculosRepository } from './vehiculos.repository';
import { EmpleadosRepository } from '../nomina/empleados.repository';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';
import { ListadoQueryDto } from '../common/dto/listado-query.dto';
import { paginar } from '../common/types/pagina-resultado';

// `whitelist: true` + `forbidNonWhitelisted: true` (ver main.ts) exige que
// cada query param tenga su decorador de validación.
export class ListadoVehiculosQueryDto extends ListadoQueryDto {
  @IsOptional()
  @IsString()
  marca?: string;

  @IsOptional()
  @IsEnum(TipoVehiculo)
  tipo?: TipoVehiculo;

  @IsOptional()
  @IsEnum(CondicionVehiculo)
  condicion?: CondicionVehiculo;

  @IsOptional()
  @IsEnum(CombustibleVehiculo)
  combustible?: CombustibleVehiculo;

  @IsOptional()
  @IsUUID()
  agenteId?: string;
}

@Injectable()
export class VehiculosService {
  constructor(
    private readonly vehiculosRepository: VehiculosRepository,
    private readonly empleadosRepository: EmpleadosRepository,
  ) {}

  resumen() {
    return this.vehiculosRepository.resumen();
  }

  async crear(dto: CrearVehiculoDto, tenantId: string) {
    // findUniqueOrThrow tenant-scoped: si agenteId es de otro tenant, 404
    // — mismo patrón de prevención de IDOR que InmobiliariaService.crear.
    if (dto.agenteId) await this.empleadosRepository.buscarPorId(dto.agenteId);
    return this.vehiculosRepository.crearVehiculo(dto, tenantId);
  }

  async listar(query: ListadoVehiculosQueryDto) {
    const { pagina, tamanoPagina, skip, take } = paginar(query.pagina, query.tamanoPagina);
    const [datos, total] = await this.vehiculosRepository.listarVehiculos({
      skip,
      take,
      busqueda: query.busqueda,
      marca: query.marca,
      tipo: query.tipo,
      condicion: query.condicion,
      combustible: query.combustible,
      agenteId: query.agenteId,
    });
    return { datos, total, pagina, tamanoPagina };
  }

  buscarPorId(id: string) {
    return this.vehiculosRepository.buscarVehiculoPorId(id);
  }

  async actualizar(id: string, dto: Partial<CrearVehiculoDto>) {
    if (dto.agenteId) await this.empleadosRepository.buscarPorId(dto.agenteId);
    return this.vehiculosRepository.actualizarVehiculo(id, dto);
  }

  eliminar(id: string) {
    return this.vehiculosRepository.eliminarVehiculo(id);
  }

  /** Lista liviana de agentes para el select — mismo criterio que InmobiliariaService.listarAgentesDisponibles. */
  listarAgentesDisponibles() {
    return this.empleadosRepository.listarActivos();
  }
}
