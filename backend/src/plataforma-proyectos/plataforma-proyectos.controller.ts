import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlataformaProyectosService } from './plataforma-proyectos.service';
import { CrearProyectoPlataformaDto } from './dto/crear-proyecto-plataforma.dto';
import { ActualizarProyectoPlataformaDto } from './dto/actualizar-proyecto-plataforma.dto';
import { CopiarDesdeTenantDto } from './dto/copiar-desde-tenant.dto';
import { ListadoQueryDto } from '../common/dto/listado-query.dto';
import { Public } from '../common/decorators/public.decorator';
import { PlatformPermissions } from '../common/decorators/platform-permissions.decorator';
import { PlatformAuthGuard } from '../platform-auth/guards/platform-auth.guard';
import { PlatformPermissionsGuard } from '../common/guards/platform-permissions.guard';

@ApiBearerAuth()
@ApiTags('plataforma-proyectos')
@Public() // el JwtAuthGuard global de tenants no debe intervenir aquí
@UseGuards(PlatformAuthGuard, PlatformPermissionsGuard)
@Controller('platform/proyectos')
export class PlataformaProyectosController {
  constructor(private readonly service: PlataformaProyectosService) {}

  // Antes de ':id' a propósito — si no, Nest las matchea como un id literal.
  @Get('tenants-disponibles')
  @PlatformPermissions('platform.proyectos.gestionar')
  listarTenantsDisponibles() {
    return this.service.listarTenantsDisponibles();
  }

  // Antes de ':id' por el mismo motivo que 'tenants-disponibles' arriba.
  @Get('tenants/:tenantId/proyectos-disponibles')
  @PlatformPermissions('platform.proyectos.gestionar')
  listarProyectosDeTenant(@Param('tenantId') tenantId: string) {
    return this.service.listarProyectosDeTenant(tenantId);
  }

  @Get()
  @PlatformPermissions('platform.proyectos.ver')
  listar(@Query() query: ListadoQueryDto) {
    return this.service.listar(query);
  }

  @Get(':id')
  @PlatformPermissions('platform.proyectos.ver')
  obtener(@Param('id') id: string) {
    return this.service.obtener(id);
  }

  @Post()
  @PlatformPermissions('platform.proyectos.gestionar')
  crear(@Body() dto: CrearProyectoPlataformaDto) {
    return this.service.crear(dto);
  }

  @Post('copiar-desde-tenant')
  @PlatformPermissions('platform.proyectos.gestionar')
  copiarDesdeTenant(@Body() dto: CopiarDesdeTenantDto) {
    return this.service.copiarDesdeTenant(dto);
  }

  @Patch(':id')
  @PlatformPermissions('platform.proyectos.gestionar')
  actualizar(@Param('id') id: string, @Body() dto: ActualizarProyectoPlataformaDto) {
    return this.service.actualizar(id, dto);
  }

  @Delete(':id')
  @PlatformPermissions('platform.proyectos.gestionar')
  eliminar(@Param('id') id: string) {
    return this.service.eliminar(id);
  }
}
