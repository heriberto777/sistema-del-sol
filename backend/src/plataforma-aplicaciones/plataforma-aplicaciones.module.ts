import { Module } from '@nestjs/common';
import { PlataformaAplicacionesController } from './plataforma-aplicaciones.controller';
import { PlataformaAplicacionesService } from './plataforma-aplicaciones.service';
import { PlataformaAplicacionesRepository } from './plataforma-aplicaciones.repository';

@Module({
  controllers: [PlataformaAplicacionesController],
  providers: [PlataformaAplicacionesService, PlataformaAplicacionesRepository],
})
export class PlataformaAplicacionesModule {}
