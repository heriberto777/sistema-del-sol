import type { CSSProperties } from 'react';
import {
  DefaultsTemaPlantilla,
  FuentePortal,
  ProporcionImagenPortal,
  RadioTarjetaPortal,
  TamanoFuentePortal,
  TemaPortalPublico,
  variablesCssTema as variablesCssTemaPortal,
  useCargarFuentesPortal,
} from '../../portal-publico/tema';
import type { ModoTiendaTema } from './TiendaTemaContext';

/**
 * Wrapper delgado sobre el motor de tema COMPARTIDO (`portal-publico/tema`)
 * — mantiene acá SOLO lo que es propio de un storefront con carrito
 * (`menu`: inicio/categorías/carrito/cuenta; insignias de oferta/stock),
 * re-exportando el resto con los mismos nombres de siempre para no tocar
 * ninguna de las 17 plantillas que ya los importan.
 */
export type { DefaultsTemaPlantilla };
export type { FuentePortal as FuenteTienda };
export { FUENTES_PORTAL as FUENTES_TIENDA, TAMANOS_FUENTE_PORTAL as TAMANOS_FUENTE_TIENDA } from '../../portal-publico/tema';
export type { TamanoFuentePortal as TamanoFuenteTienda };
export { RADIOS_TARJETA_PORTAL as RADIOS_TARJETA_TIENDA } from '../../portal-publico/tema';
export type { RadioTarjetaPortal as RadioTarjetaTienda };
export { PROPORCIONES_IMAGEN_PORTAL as PROPORCIONES_IMAGEN_TIENDA } from '../../portal-publico/tema';
export type { ProporcionImagenPortal as ProporcionImagenTienda };

/** Fase 13 — cómo se muestra en la tarjeta una oferta vigente para ese producto (ver `backend/.../resolver-config-portal-publico.ts`). */
export const ESTILOS_INSIGNIA_OFERTA_TIENDA = ['CLASICO', 'AHORRO', 'CINTA'] as const;
export type EstiloInsigniaOfertaTienda = (typeof ESTILOS_INSIGNIA_OFERTA_TIENDA)[number];

/** Ítem "etiqueta de sin stock" — reemplaza a la insignia de oferta cuando ambas aplicarían a la vez. */
export const ESTILOS_INSIGNIA_SIN_STOCK_TIENDA = ['ETIQUETA', 'CINTA', 'TEXTO'] as const;
export type EstiloInsigniaSinStockTienda = (typeof ESTILOS_INSIGNIA_SIN_STOCK_TIENDA)[number];

export const CLAVES_MENU_TIENDA = ['inicio', 'categorias', 'carrito', 'cuenta'] as const;
export type ClaveMenuTienda = (typeof CLAVES_MENU_TIENDA)[number];

export interface ItemMenuTienda {
  clave: ClaveMenuTienda;
  visible: boolean;
}

export const MENU_DEFAULT: ItemMenuTienda[] = CLAVES_MENU_TIENDA.map((clave) => ({ clave, visible: true }));

export interface TemaTienda extends TemaPortalPublico {
  menu: ItemMenuTienda[];
  estiloInsigniaOferta: EstiloInsigniaOfertaTienda;
  estiloInsigniaSinStock: EstiloInsigniaSinStockTienda;
}

/** Devuelve solo las claves visibles, en el orden guardado — Nav de cada plantilla mapea cada clave a su propio label/href. */
export function menuVisibleOrdenado(menu: ItemMenuTienda[]): ClaveMenuTienda[] {
  return menu.filter((it) => it.visible).map((it) => it.clave);
}

/** Re-export directo — `TemaTienda` ya cumple el shape de `TemaPortalPublico` que espera. */
export function variablesCssTema(tema: TemaTienda, defaults: DefaultsTemaPlantilla, modo: ModoTiendaTema = 'claro'): CSSProperties {
  return variablesCssTemaPortal(tema, defaults, modo);
}

export const useCargarFuentesTienda = useCargarFuentesPortal;
