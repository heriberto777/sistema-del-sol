import { PrismaService } from '../prisma/prisma.service';
import {
  ConfigPortalPublicoBase,
  crearClavesPortalPublico,
  resolverConfigPortalPublicoBase,
  resolverPlantillaPortal,
} from '../common/portal-publico/resolver-config-portal-publico';

/**
 * Configuración del portal público de Inmobiliaria — mismo patrón que
 * `ecommerce/resolver-config-tienda.ts` (claves sueltas en `Configuracion`,
 * motor de tema compartido), con prefijo propio `INMOBILIARIA_*` para no
 * chocar con las claves `TIENDA_*` del mismo tenant.
 */
export const PLANTILLAS_INMOBILIARIA = ['CLASICA', 'MODERNA', 'LUJO'] as const;
export type PlantillaInmobiliaria = (typeof PLANTILLAS_INMOBILIARIA)[number];

const CLAVES = crearClavesPortalPublico('INMOBILIARIA');

export interface ConfigInmobiliariaPublica extends ConfigPortalPublicoBase {
  plantilla: PlantillaInmobiliaria;
}

/**
 * `nombre`/`logo` del tenant (ya resueltos por `resolverTenantPublicoInmobiliaria`)
 * se combinan en el servicio con lo que devuelve esta función — acá solo
 * la parte de personalización que vive en `Configuracion`.
 */
export async function resolverConfigInmobiliaria(prisma: PrismaService, tenantId: string): Promise<ConfigInmobiliariaPublica> {
  const base = await resolverConfigPortalPublicoBase(prisma, tenantId, 'INMOBILIARIA', false);
  const filas = await prisma.configuracion.findMany({ where: { tenantId, clave: CLAVES.PLANTILLA } });
  const plantilla = filas.find((f) => f.clave === CLAVES.PLANTILLA)?.valor;

  return {
    ...base,
    plantilla: resolverPlantillaPortal(plantilla, PLANTILLAS_INMOBILIARIA, 'CLASICA'),
  };
}
