import { CSSProperties, useEffect } from 'react';
import type { ModoPortalPublico } from './TemaPortalPublicoContext';

/**
 * Motor de tema COMPARTIDO entre todos los portales públicos del sistema
 * (Tienda Online, Inmobiliaria, y cualquier plugin nuevo con catálogo
 * público — ver 02-DOCS "Tienda Online multi-vertical"). Movido 1:1 desde
 * `pages/tienda/tema.ts` (que ahora re-exporta este módulo para no romper
 * los imports existentes de las 17 plantillas de ecommerce).
 *
 * Espejo manual de `backend/src/common/portal-publico/resolver-config-portal-publico.ts`
 * (frontend y backend son paquetes separados, sin tipos compartidos).
 */
export const FUENTES_PORTAL = [
  'Fraunces',
  'Playfair Display',
  'Instrument Serif',
  'Cormorant',
  'Bodoni Moda',
  'Anton',
  'Oswald',
  'Unbounded',
  'DM Sans',
  'Manrope',
  'Lora',
  'Schibsted Grotesk',
  'Nunito Sans',
  'Barlow Condensed',
  'Outfit',
  'Poppins',
  'Sora',
  'Work Sans',
] as const;
export type FuentePortal = (typeof FUENTES_PORTAL)[number];

export const TAMANOS_FUENTE_PORTAL = ['CHICO', 'MEDIANO', 'GRANDE'] as const;
export type TamanoFuentePortal = (typeof TAMANOS_FUENTE_PORTAL)[number];

export const RADIOS_TARJETA_PORTAL = ['RECTA', 'SUAVE', 'REDONDEADA'] as const;
export type RadioTarjetaPortal = (typeof RADIOS_TARJETA_PORTAL)[number];

export const PROPORCIONES_IMAGEN_PORTAL = ['CUADRADA', 'VERTICAL', 'PANORAMICA'] as const;
export type ProporcionImagenPortal = (typeof PROPORCIONES_IMAGEN_PORTAL)[number];

/** Solo lo usa un portal con noción de "oferta vigente" sobre una ficha (ecommerce) — Inmobiliaria/Vehículos no lo necesitan. */
export const ESTILOS_INSIGNIA_OFERTA_PORTAL = ['CLASICO', 'AHORRO', 'CINTA'] as const;
export type EstiloInsigniaOfertaPortal = (typeof ESTILOS_INSIGNIA_OFERTA_PORTAL)[number];

/** Idem — solo un vertical con noción de "stock" por ficha. */
export const ESTILOS_INSIGNIA_SIN_STOCK_PORTAL = ['ETIQUETA', 'CINTA', 'TEXTO'] as const;
export type EstiloInsigniaSinStockPortal = (typeof ESTILOS_INSIGNIA_SIN_STOCK_PORTAL)[number];

export interface TemaPortalPublico {
  /** null si el tenant nunca lo configuró — cada plantilla cae a su propio acento por defecto. */
  colorAcento: string | null;
  colorFondo: string | null;
  colorSuperficie: string | null;
  colorTexto: string | null;
  fuenteDisplay: FuentePortal | null;
  fuenteBody: FuentePortal | null;
  tamanoFuente: TamanoFuentePortal;
  radioTarjeta: RadioTarjetaPortal;
  sombraTarjeta: boolean;
  proporcionImagen: ProporcionImagenPortal;
  estiloInsigniaOferta?: EstiloInsigniaOfertaPortal;
  estiloInsigniaSinStock?: EstiloInsigniaSinStockPortal;
}

export const TAMANO_FUENTE_PORTAL_PX: Record<TamanoFuentePortal, string> = {
  CHICO: '14px',
  MEDIANO: '16px',
  GRANDE: '18px',
};

export const RADIO_TARJETA_PORTAL_PX: Record<RadioTarjetaPortal, string> = {
  RECTA: '4px',
  SUAVE: '10px',
  REDONDEADA: '20px',
};

export const PROPORCION_IMAGEN_PORTAL_CSS: Record<ProporcionImagenPortal, string> = {
  CUADRADA: '1/1',
  VERTICAL: '3/4',
  PANORAMICA: '4/3',
};

const SOMBRA_TARJETA = '0 10px 24px -16px rgba(0,0,0,.35)';

export interface DefaultsTemaPlantilla {
  colorAcento: string;
  colorFondo: string;
  colorSuperficie: string;
  colorTexto: string;
  fuenteDisplay: string;
  fuenteBody: string;
}

/**
 * Arma las variables CSS `--tienda-*` (nombre histórico, compartido por
 * cualquier portal — ver nota en `TemaPortalPublicoContext.tsx`) que
 * consumen las plantillas — cada campo `null` de `tema` cae al default
 * propio de la plantilla (pasado por el llamador).
 *
 * `modo` ('oscuro'): NO usa `colorFondo`/`colorSuperficie`/`colorTexto` del
 * tenant tal cual (siguen siendo su paleta CLARA) — deriva una versión
 * oscura con `color-mix()` nativo, manteniendo el `colorAcento` reconocible.
 */
export function variablesCssTema(tema: TemaPortalPublico, defaults: DefaultsTemaPlantilla, modo: ModoPortalPublico = 'claro'): CSSProperties {
  const acento = tema.colorAcento ?? defaults.colorAcento;
  const colores: Record<string, string> =
    modo === 'oscuro'
      ? {
          '--tienda-color-acento': `color-mix(in srgb, ${acento} 82%, white)`,
          '--tienda-color-fondo': `color-mix(in srgb, ${acento} 6%, #0b0b0d)`,
          '--tienda-color-superficie': `color-mix(in srgb, ${acento} 8%, #17171b)`,
          '--tienda-color-texto': `color-mix(in srgb, ${acento} 3%, #f2f2f0)`,
        }
      : {
          '--tienda-color-acento': acento,
          '--tienda-color-fondo': tema.colorFondo ?? defaults.colorFondo,
          '--tienda-color-superficie': tema.colorSuperficie ?? defaults.colorSuperficie,
          '--tienda-color-texto': tema.colorTexto ?? defaults.colorTexto,
        };
  return {
    ...colores,
    '--tienda-fuente-display': `'${tema.fuenteDisplay ?? defaults.fuenteDisplay}', serif`,
    '--tienda-fuente-body': `'${tema.fuenteBody ?? defaults.fuenteBody}', sans-serif`,
    '--tienda-tamano-fuente': TAMANO_FUENTE_PORTAL_PX[tema.tamanoFuente],
    '--tienda-radio-tarjeta': RADIO_TARJETA_PORTAL_PX[tema.radioTarjeta],
    '--tienda-sombra-tarjeta': tema.sombraTarjeta ? SOMBRA_TARJETA : 'none',
    '--tienda-ratio-imagen': PROPORCION_IMAGEN_PORTAL_CSS[tema.proporcionImagen],
  } as CSSProperties;
}

/**
 * Inyecta un único `<link>` de Google Fonts con solo las fuentes
 * efectivamente en uso (deduplicadas) — evita cargar el catálogo curado
 * completo (~18 familias) en cada visita pública.
 */
export function useCargarFuentesPortal(fuentes: (string | null | undefined)[]): void {
  const familias = Array.from(new Set(fuentes.filter((f): f is string => !!f)));
  const query = familias.join('&');

  useEffect(() => {
    if (familias.length === 0) return undefined;
    const href = `https://fonts.googleapis.com/css2?${familias
      .map((f) => `family=${encodeURIComponent(f)}:wght@400;500;600;700`)
      .join('&')}&display=swap`;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
    return () => {
      document.head.removeChild(link);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
}
