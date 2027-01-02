import { Module } from '@nestjs/common';
import { PlataformaProyectosController } from './plataforma-proyectos.controller';
import { PlataformaProyectosService } from './plataforma-proyectos.service';
import { PlataformaProyectosRepository } from './plataforma-proyectos.repository';

@Module({
  controllers: [PlataformaProyectosController],
  providers: [PlataformaProyectosService, PlataformaProyectosRepository],
})
export class PlataformaProyectosModule {}
