import { clasicoLote } from './clasico-lote';
import { concesionarioPremium } from './concesionario-premium';
import { loteRapido } from './lote-rapido';
import type { PlantillaVehiculos } from './tipos';
import type { PlantillaVehiculosClave } from '../VehiculosPublicaLayout';

export const PLANTILLAS_VEHICULOS: Record<PlantillaVehiculosClave, PlantillaVehiculos> = {
  CLASICO_LOTE: clasicoLote,
  CONCESIONARIO_PREMIUM: concesionarioPremium,
  LOTE_RAPIDO: loteRapido,
};

export type { PlantillaVehiculos, PropsDetalle, PropsListado } from './tipos';
