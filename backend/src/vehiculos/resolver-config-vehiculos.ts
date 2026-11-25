import { PrismaService } from '../prisma/prisma.service';
import {
  ConfigPortalPublicoBase,
  crearClavesPortalPublico,
  resolverConfigPortalPublicoBase,
  resolverPlantillaPortal,
} from '../common/portal-publico/resolver-config-portal-publico';

/**
 * Configuración del portal público de Vehículos — mismo patrón que
 * `inmobiliaria/resolver-config-inmobiliaria.ts`, con prefijo propio
 * `VEHICULOS_*` para no chocar con las claves de los demás portales.
 */
export const PLANTILLAS_VEHICULOS = ['CLASICO_LOTE', 'CONCESIONARIO_PREMIUM', 'LOTE_RAPIDO'] as const;
export type PlantillaVehiculos = (typeof PLANTILLAS_VEHICULOS)[number];

const CLAVES = crearClavesPortalPublico('VEHICULOS');

export interface ConfigVehiculosPublica extends ConfigPortalPublicoBase {
  plantilla: PlantillaVehiculos;
}

export async function resolverConfigVehiculos(prisma: PrismaService, tenantId: string): Promise<ConfigVehiculosPublica> {
  const base = await resolverConfigPortalPublicoBase(prisma, tenantId, 'VEHICULOS', false);
  const filas = await prisma.configuracion.findMany({ where: { tenantId, clave: CLAVES.PLANTILLA } });
  const plantilla = filas.find((f) => f.clave === CLAVES.PLANTILLA)?.valor;

  return {
    ...base,
    plantilla: resolverPlantillaPortal(plantilla, PLANTILLAS_VEHICULOS, 'CLASICO_LOTE'),
  };
}
