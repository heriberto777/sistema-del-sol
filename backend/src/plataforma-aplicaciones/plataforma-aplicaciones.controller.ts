import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { PlataformaAplicacionesService } from './plataforma-aplicaciones.service';
import { CrearAplicacionDto } from './dto/crear-aplicacion.dto';
import { ActualizarAplicacionDto } from './dto/actualizar-aplicacion.dto';
import { ImportarAplicacionesDto } from './dto/importar-aplicaciones.dto';
import { CrearConexionDto } from './dto/crear-conexion.dto';
import { ActualizarConexionDto } from './dto/actualizar-conexion.dto';
import { CrearObjetoBdDto } from './dto/crear-objeto-bd.dto';
import { ActualizarObjetoBdDto } from './dto/actualizar-objeto-bd.dto';
import { CrearDocumentoDto } from './dto/crear-documento.dto';
import { ActualizarDocumentoDto } from './dto/actualizar-documento.dto';
import { RegistrarCambioDto } from './dto/registrar-cambio.dto';
import { CrearVinculoDto } from './dto/crear-vinculo.dto';
import { ActualizarVinculoDto } from './dto/actualizar-vinculo.dto';
import { ListadoQueryDto } from '../common/dto/listado-query.dto';
import { Public } from '../common/decorators/public.decorator';
import { PlatformPermissions } from '../common/decorators/platform-permissions.decorator';
import { PlatformAuthGuard } from '../platform-auth/guards/platform-auth.guard';
import { PlatformPermissionsGuard } from '../common/guards/platform-permissions.guard';

@ApiBearerAuth()
@ApiTags('plataforma-aplicaciones')
@Public() // el JwtAuthGuard global de tenants no debe intervenir aquí
@UseGuards(PlatformAuthGuard, PlatformPermissionsGuard)
@Controller('platform/aplicaciones')
export class PlataformaAplicacionesController {
  constructor(private readonly service: PlataformaAplicacionesService) {}

  @Get()
  @PlatformPermissions('platform.aplicaciones.ver')
  listar(@Query() query: ListadoQueryDto) {
    return this.service.listarAplicaciones(query);
  }

  @Post()
  @PlatformPermissions('platform.aplicaciones.gestionar')
  crear(@Body() dto: CrearAplicacionDto) {
    return this.service.crearAplicacion(dto);
  }

  // Antes de ':id' a propósito — si no, Nest la matchea como un id literal.
  @Get('valores-stack-tecnico')
  @PlatformPermissions('platform.aplicaciones.ver')
  obtenerValoresStackTecnico() {
    return this.service.obtenerValoresStackTecnico();
  }

  // Antes de ':id' por el mismo motivo que 'valores-stack-tecnico' arriba.
  @Get('exportar')
  @PlatformPermissions('platform.aplicaciones.ver')
  async exportar(@Res() res: Response) {
    const archivo = await this.service.exportarAplicaciones();
    res.set({
      'Content-Type': archivo.mimeType,
      'Content-Disposition': `attachment; filename="${archivo.nombreArchivo}"`,
      'Content-Length': archivo.buffer.length,
    });
    res.send(archivo.buffer);
  }

  // Antes de ':id' por el mismo motivo que 'valores-stack-tecnico' arriba.
  @Get('plantilla')
  @PlatformPermissions('platform.aplicaciones.ver')
  async plantilla(@Res() res: Response) {
    const archivo = await this.service.plantillaAplicaciones();
    res.set({
      'Content-Type': archivo.mimeType,
      'Content-Disposition': `attachment; filename="${archivo.nombreArchivo}"`,
      'Content-Length': archivo.buffer.length,
    });
    res.send(archivo.buffer);
  }

  @Post('importar')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  importar(@Body() dto: ImportarAplicacionesDto) {
    return this.service.importarAplicaciones(dto);
  }

  @Get(':id')
  @PlatformPermissions('platform.aplicaciones.ver')
  obtener(@Param('id') id: string) {
    return this.service.obtenerAplicacion(id);
  }

  @Patch(':id')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  actualizar(@Param('id') id: string, @Body() dto: ActualizarAplicacionDto) {
    return this.service.actualizarAplicacion(id, dto);
  }

  @Delete(':id')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  eliminar(@Param('id') id: string) {
    return this.service.eliminarAplicacion(id);
  }

  // ---------- Conexiones ----------

  @Post(':id/conexiones')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  crearConexion(@Param('id') id: string, @Body() dto: CrearConexionDto) {
    return this.service.crearConexion(id, dto);
  }

  @Patch(':id/conexiones/:conexionId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  actualizarConexion(@Param('id') id: string, @Param('conexionId') conexionId: string, @Body() dto: ActualizarConexionDto) {
    return this.service.actualizarConexion(id, conexionId, dto);
  }

  @Delete(':id/conexiones/:conexionId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  eliminarConexion(@Param('id') id: string, @Param('conexionId') conexionId: string) {
    return this.service.eliminarConexion(id, conexionId);
  }

  @Post(':id/conexiones/:conexionId/verificar')
  @HttpCode(200)
  @PlatformPermissions('platform.aplicaciones.gestionar')
  verificarConexion(@Param('id') id: string, @Param('conexionId') conexionId: string) {
    return this.service.verificarConexion(id, conexionId);
  }

  @Post(':id/conexiones/:conexionId/verificar-manual')
  @HttpCode(200)
  @PlatformPermissions('platform.aplicaciones.gestionar')
  marcarConexionVerificadaManual(@Param('id') id: string, @Param('conexionId') conexionId: string) {
    return this.service.marcarConexionVerificadaManual(id, conexionId);
  }

  // ---------- Objetos de BD ----------

  @Post(':id/objetos-bd')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  crearObjetoBd(@Param('id') id: string, @Body() dto: CrearObjetoBdDto) {
    return this.service.crearObjetoBd(id, dto);
  }

  @Patch(':id/objetos-bd/:objetoBdId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  actualizarObjetoBd(@Param('id') id: string, @Param('objetoBdId') objetoBdId: string, @Body() dto: ActualizarObjetoBdDto) {
    return this.service.actualizarObjetoBd(id, objetoBdId, dto);
  }

  @Delete(':id/objetos-bd/:objetoBdId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  eliminarObjetoBd(@Param('id') id: string, @Param('objetoBdId') objetoBdId: string) {
    return this.service.eliminarObjetoBd(id, objetoBdId);
  }

  // ---------- Documentos ----------

  @Post(':id/documentos')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  crearDocumento(@Param('id') id: string, @Body() dto: CrearDocumentoDto) {
    return this.service.crearDocumento(id, dto);
  }

  @Patch(':id/documentos/:documentoId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  actualizarDocumento(@Param('id') id: string, @Param('documentoId') documentoId: string, @Body() dto: ActualizarDocumentoDto) {
    return this.service.actualizarDocumento(id, documentoId, dto);
  }

  @Delete(':id/documentos/:documentoId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  eliminarDocumento(@Param('id') id: string, @Param('documentoId') documentoId: string) {
    return this.service.eliminarDocumento(id, documentoId);
  }

  // ---------- Bitácora de cambios ----------

  @Get(':id/cambios')
  @PlatformPermissions('platform.aplicaciones.ver')
  listarHistorial(@Param('id') id: string, @Query() query: ListadoQueryDto) {
    return this.service.listarHistorial(id, query);
  }

  @Post(':id/cambios')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  registrarCambio(@Param('id') id: string, @Body() dto: RegistrarCambioDto) {
    return this.service.registrarCambio(id, dto);
  }

  // ---------- Vínculos app-a-app ----------

  @Post(':id/vinculos')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  crearVinculo(@Param('id') id: string, @Body() dto: CrearVinculoDto) {
    return this.service.crearVinculo(id, dto);
  }

  @Patch(':id/vinculos/:vinculoId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  actualizarVinculo(@Param('id') id: string, @Param('vinculoId') vinculoId: string, @Body() dto: ActualizarVinculoDto) {
    return this.service.actualizarVinculo(id, vinculoId, dto);
  }

  @Delete(':id/vinculos/:vinculoId')
  @PlatformPermissions('platform.aplicaciones.gestionar')
  eliminarVinculo(@Param('id') id: string, @Param('vinculoId') vinculoId: string) {
    return this.service.eliminarVinculo(id, vinculoId);
  }

  @Get(':id/cascada')
  @PlatformPermissions('platform.aplicaciones.ver')
  obtenerCascada(@Param('id') id: string) {
    return this.service.obtenerCascada(id);
  }
}
