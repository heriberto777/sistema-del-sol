import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { VehiculosPublicaService } from './vehiculos-publica.service';
import { ListadoVehiculosPublicoQueryDto } from './dto/listado-vehiculos-publico-query.dto';
import { Public } from '../common/decorators/public.decorator';

/**
 * Catálogo público del plugin Vehículos — sin JWT, resuelto por
 * `:subdominio` explícito en la URL, mismo criterio que
 * `InmobiliariaPublicaController`.
 */
@ApiTags('vehiculos-publica')
@Public()
@Controller('vehiculos/:subdominio')
export class VehiculosPublicaController {
  constructor(private readonly vehiculosPublicaService: VehiculosPublicaService) {}

  @Get('config')
  config(@Param('subdominio') subdominio: string) {
    return this.vehiculosPublicaService.config(subdominio);
  }

  // Sin un segundo segmento de recurso a propósito (a diferencia de
  // `/inmobiliaria/:subdominio/propiedades`): acá el módulo y la entidad
  // comparten nombre, así que `/vehiculos/:subdominio` ya es el listado.
  @Get()
  listar(@Param('subdominio') subdominio: string, @Query() query: ListadoVehiculosPublicoQueryDto) {
    return this.vehiculosPublicaService.listar(subdominio, query);
  }

  @Get(':id')
  buscarPorId(@Param('subdominio') subdominio: string, @Param('id') id: string) {
    return this.vehiculosPublicaService.buscarPorId(subdominio, id);
  }
}
