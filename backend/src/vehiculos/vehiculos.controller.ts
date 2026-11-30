import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { VehiculosService, ListadoVehiculosQueryDto } from './vehiculos.service';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RequiereModulo } from '../common/decorators/requiere-modulo.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayloadUser } from '../common/types/authenticated-request';

@ApiBearerAuth()
@ApiTags('vehiculos')
@RequiereModulo('vehiculos')
@Controller('admin/vehiculos')
export class VehiculosController {
  constructor(private readonly vehiculosService: VehiculosService) {}

  @Post()
  @Permissions('vehiculos.crear')
  crear(@Body() dto: CrearVehiculoDto, @CurrentUser() user: JwtPayloadUser) {
    return this.vehiculosService.crear(dto, user.tenantId);
  }

  // Rutas literales antes de ':id' a propósito (mismo cuidado de orden que InmobiliariaController).
  @Get('agentes')
  @Permissions('vehiculos.ver')
  listarAgentesDisponibles() {
    return this.vehiculosService.listarAgentesDisponibles();
  }

  @Get('resumen')
  @Permissions('vehiculos.ver')
  resumen() {
    return this.vehiculosService.resumen();
  }

  @Get()
  @Permissions('vehiculos.ver')
  listar(@Query() query: ListadoVehiculosQueryDto) {
    return this.vehiculosService.listar(query);
  }

  @Get(':id')
  @Permissions('vehiculos.ver')
  buscarPorId(@Param('id') id: string) {
    return this.vehiculosService.buscarPorId(id);
  }

  @Patch(':id')
  @Permissions('vehiculos.editar')
  actualizar(@Param('id') id: string, @Body() dto: Partial<CrearVehiculoDto>) {
    return this.vehiculosService.actualizar(id, dto);
  }

  @Delete(':id')
  @Permissions('vehiculos.eliminar')
  eliminar(@Param('id') id: string) {
    return this.vehiculosService.eliminar(id);
  }
}
