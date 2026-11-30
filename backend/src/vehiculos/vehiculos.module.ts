import { Module } from '@nestjs/common';
import { VehiculosService } from './vehiculos.service';
import { VehiculosController } from './vehiculos.controller';
import { VehiculosRepository } from './vehiculos.repository';
import { VehiculosPublicaService } from './vehiculos-publica.service';
import { VehiculosPublicaController } from './vehiculos-publica.controller';
import { NominaModule } from '../nomina/nomina.module';

/**
 * Plugin de Vehículos (Fase 2 de "Tienda Online multi-vertical") — ver
 * plugins/vehiculos/README.md. Gateado por módulo
 * (`@RequiereModulo('vehiculos')`) igual que Inmobiliaria/Travel/CRM: el
 * tenant lo recibe vía un `TenantModuloOverride` puntual desde
 * /plataforma/tenants, nunca lo activa el propio tenant.
 */
@Module({
  imports: [NominaModule],
  controllers: [VehiculosController, VehiculosPublicaController],
  providers: [VehiculosService, VehiculosRepository, VehiculosPublicaService],
})
export class VehiculosModule {}
