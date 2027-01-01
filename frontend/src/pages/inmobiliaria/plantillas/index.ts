import { clasica } from './clasica';
import { moderna } from './moderna';
import { lujo } from './lujo';
import type { PlantillaInmobiliaria } from './tipos';
import type { PlantillaInmobiliariaClave } from '../InmobiliariaPublicaLayout';

export const PLANTILLAS_INMOBILIARIA: Record<PlantillaInmobiliariaClave, PlantillaInmobiliaria> = {
  CLASICA: clasica,
  MODERNA: moderna,
  LUJO: lujo,
};

export type { PlantillaInmobiliaria, PropsDetalle, PropsListado } from './tipos';
