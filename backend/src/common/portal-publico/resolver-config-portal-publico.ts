import { PrismaService } from '../../prisma/prisma.service';

/**
 * Motor de configuración/tema COMPARTIDO entre todos los portales públicos
 * del sistema (Tienda Online hoy; Inmobiliaria y cualquier plugin nuevo con
 * catálogo público después — ver 02-DOCS "Tienda Online multi-vertical").
 * Extraído 1:1 de `backend/src/ecommerce/resolver-config-tienda.ts`, que
 * sigue siendo el dueño de las claves `TIENDA_*` ya guardadas en producción
 * (este módulo NO renombra ninguna clave existente, solo factoriza la
 * lógica de parseo para que un portal nuevo no la reescriba desde cero).
 *
 * Cada vertical define su propio prefijo de claves (`crearClavesPortalPublico`)
 * y su propio catálogo cerrado de plantillas — este módulo resuelve
 * logo/banner/color/WhatsApp/tema/banner-de-anuncio, que son idénticos para
 * cualquier portal. La resolución de "plantilla" (contra un catálogo
 * distinto por vertical) y de campos propios de cada vertical (ej. `activa`,
 * `bodegaId` de ecommerce) quedan a cargo de cada módulo.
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

/** Solo tiene sentido en un portal con catálogo de productos+ofertas (ecommerce) — los verticales de solo-ficha (Inmobiliaria, Vehículos) simplemente no lo leen. */
export const ESTILOS_INSIGNIA_OFERTA_PORTAL = ['CLASICO', 'AHORRO', 'CINTA'] as const;
export type EstiloInsigniaOfertaPortal = (typeof ESTILOS_INSIGNIA_OFERTA_PORTAL)[number];

/** Idem — solo aplica a un vertical con noción de "stock" por ficha. */
export const ESTILOS_INSIGNIA_SIN_STOCK_PORTAL = ['ETIQUETA', 'CINTA', 'TEXTO'] as const;
export type EstiloInsigniaSinStockPortal = (typeof ESTILOS_INSIGNIA_SIN_STOCK_PORTAL)[number];

export interface TemaPortalPublico {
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
  /** Opcionales — solo lo usan portales con esas nociones de dominio (ecommerce). `undefined` en un vertical que no las tiene. */
  estiloInsigniaOferta?: EstiloInsigniaOfertaPortal;
  estiloInsigniaSinStock?: EstiloInsigniaSinStockPortal;
}

export const TAMANOS_FUENTE_PORTAL_PX: Record<TamanoFuentePortal, string> = {
  CHICO: '14px',
  MEDIANO: '16px',
  GRANDE: '18px',
};

export const RADIOS_TARJETA_PORTAL_PX: Record<RadioTarjetaPortal, string> = {
  RECTA: '4px',
  SUAVE: '10px',
  REDONDEADA: '20px',
};

export const PROPORCIONES_IMAGEN_PORTAL_CSS: Record<ProporcionImagenPortal, string> = {
  CUADRADA: '1/1',
  VERTICAL: '3/4',
  PANORAMICA: '4/3',
};

const COLOR_VALIDO = /^#[0-9a-fA-F]{6}$/;

/**
 * Parsea el JSON de tema de un portal de forma defensiva: cada campo se
 * valida por separado contra su unión de valores válidos y cae a su
 * default si falta o el JSON es inválido — nunca todo-o-nada.
 *
 * `incluirInsigniasEcommerce`: solo `ecommerce` las resuelve (tiene noción
 * de oferta/stock); un vertical de solo-ficha pasa `false` y las deja fuera
 * del objeto devuelto.
 */
export function resolverTemaPortalPublico(
  valorJson: string | undefined,
  colorAcentoLegacy: string | undefined,
  incluirInsigniasEcommerce = false,
): TemaPortalPublico {
  let bruto: Record<string, unknown> = {};
  if (valorJson) {
    try {
      const parseado = JSON.parse(valorJson);
      if (parseado && typeof parseado === 'object') bruto = parseado;
    } catch {
      bruto = {};
    }
  }

  const fuenteValida = (v: unknown): FuentePortal | null =>
    typeof v === 'string' && (FUENTES_PORTAL as readonly string[]).includes(v) ? (v as FuentePortal) : null;
  const colorValido = (v: unknown): string | null => (typeof v === 'string' && COLOR_VALIDO.test(v) ? v : null);

  const base: TemaPortalPublico = {
    colorAcento: colorValido(bruto.colorAcento) ?? colorValido(colorAcentoLegacy) ?? null,
    colorFondo: colorValido(bruto.colorFondo),
    colorSuperficie: colorValido(bruto.colorSuperficie),
    colorTexto: colorValido(bruto.colorTexto),
    fuenteDisplay: fuenteValida(bruto.fuenteDisplay),
    fuenteBody: fuenteValida(bruto.fuenteBody),
    tamanoFuente: (TAMANOS_FUENTE_PORTAL as readonly string[]).includes(bruto.tamanoFuente as string)
      ? (bruto.tamanoFuente as TamanoFuentePortal)
      : 'MEDIANO',
    radioTarjeta: (RADIOS_TARJETA_PORTAL as readonly string[]).includes(bruto.radioTarjeta as string)
      ? (bruto.radioTarjeta as RadioTarjetaPortal)
      : 'SUAVE',
    sombraTarjeta: typeof bruto.sombraTarjeta === 'boolean' ? bruto.sombraTarjeta : true,
    proporcionImagen: (PROPORCIONES_IMAGEN_PORTAL as readonly string[]).includes(bruto.proporcionImagen as string)
      ? (bruto.proporcionImagen as ProporcionImagenPortal)
      : 'CUADRADA',
  };

  if (!incluirInsigniasEcommerce) return base;

  return {
    ...base,
    estiloInsigniaOferta: (ESTILOS_INSIGNIA_OFERTA_PORTAL as readonly string[]).includes(bruto.estiloInsigniaOferta as string)
      ? (bruto.estiloInsigniaOferta as EstiloInsigniaOfertaPortal)
      : 'CLASICO',
    estiloInsigniaSinStock: (ESTILOS_INSIGNIA_SIN_STOCK_PORTAL as readonly string[]).includes(bruto.estiloInsigniaSinStock as string)
      ? (bruto.estiloInsigniaSinStock as EstiloInsigniaSinStockPortal)
      : 'ETIQUETA',
  };
}

export const TAMANOS_FUENTE_BANNER_PORTAL = ['NORMAL', 'GRANDE', 'MUY_GRANDE'] as const;
export type TamanoFuenteBannerPortal = (typeof TAMANOS_FUENTE_BANNER_PORTAL)[number];

export interface MensajeBannerAnuncioPortal {
  texto: string;
  colorFondo: string | null;
  colorTexto: string;
  tamanoFuente: TamanoFuenteBannerPortal;
}

export interface BannerAnuncioPortal {
  mensajes: MensajeBannerAnuncioPortal[];
  intervaloSegundos: number;
}

const BANNER_ANUNCIO_DEFAULT: BannerAnuncioPortal = { mensajes: [], intervaloSegundos: 5 };

/**
 * Parsea el banner de anuncio de un portal — mismo criterio defensivo que
 * `resolverTemaPortalPublico`. Si el valor guardado no es JSON (o no tiene
 * el shape nuevo), se trata como un string legado (un único mensaje,
 * siempre blanco sobre el acento) — compatibilidad con tenants que nunca
 * tocaron el editor de mensajes múltiples.
 */
export function resolverBannerAnuncioPortal(valorCrudo: string | undefined): BannerAnuncioPortal {
  if (!valorCrudo) return BANNER_ANUNCIO_DEFAULT;

  try {
    const parseado = JSON.parse(valorCrudo);
    if (parseado && typeof parseado === 'object' && Array.isArray(parseado.mensajes)) {
      const mensajes: MensajeBannerAnuncioPortal[] = parseado.mensajes
        .filter((m: unknown): m is Record<string, unknown> => !!m && typeof m === 'object' && typeof (m as { texto?: unknown }).texto === 'string')
        .map((m: Record<string, unknown>) => ({
          texto: String(m.texto),
          colorFondo: typeof m.colorFondo === 'string' && COLOR_VALIDO.test(m.colorFondo) ? m.colorFondo : null,
          colorTexto: typeof m.colorTexto === 'string' && COLOR_VALIDO.test(m.colorTexto) ? m.colorTexto : '#ffffff',
          tamanoFuente: (TAMANOS_FUENTE_BANNER_PORTAL as readonly string[]).includes(m.tamanoFuente as string)
            ? (m.tamanoFuente as TamanoFuenteBannerPortal)
            : 'NORMAL',
        }))
        .filter((m: MensajeBannerAnuncioPortal) => m.texto.trim().length > 0);
      const intervaloBruto = Number(parseado.intervaloSegundos);
      const intervaloSegundos = Number.isFinite(intervaloBruto) ? Math.min(30, Math.max(2, intervaloBruto)) : 5;
      return { mensajes, intervaloSegundos };
    }
  } catch {
    // no era JSON — cae al tratamiento de string legado, abajo.
  }

  return { mensajes: [{ texto: valorCrudo, colorFondo: null, colorTexto: '#ffffff', tamanoFuente: 'NORMAL' }], intervaloSegundos: 5 };
}

/** Resuelve una plantilla contra el catálogo cerrado propio del vertical — cae al default si el valor guardado no es válido (tenant nunca lo configuró, o quedó un valor viejo tras sacar una plantilla del catálogo). */
export function resolverPlantillaPortal<T extends string>(valorCrudo: string | undefined, catalogo: readonly T[], porDefecto: T): T {
  return (catalogo as readonly string[]).includes(valorCrudo ?? '') ? (valorCrudo as T) : porDefecto;
}

/** Claves de `Configuracion` compartidas por cualquier portal (logo/banner/color/WhatsApp/tema/banner-texto) — cada vertical les antepone su propio prefijo para no chocar entre sí dentro del mismo tenant. */
export function crearClavesPortalPublico(prefijo: string) {
  return {
    PLANTILLA: `${prefijo}_PLANTILLA`,
    LOGO: `${prefijo}_LOGO`,
    BANNER: `${prefijo}_BANNER`,
    COLOR_ACENTO: `${prefijo}_COLOR_ACENTO`,
    TEMA: `${prefijo}_TEMA`,
    BANNER_TEXTO: `${prefijo}_BANNER_TEXTO`,
    WHATSAPP: `${prefijo}_WHATSAPP`,
  } as const;
}

export interface ConfigPortalPublicoBase {
  logo?: string;
  banner?: string;
  colorAcento?: string;
  whatsapp?: string;
  tema: TemaPortalPublico;
  bannerAnuncio: BannerAnuncioPortal;
}

/**
 * Resuelve la parte COMÚN de la config de un portal público (logo, banner,
 * color, WhatsApp, tema, banner de anuncio) — la plantilla y los campos
 * propios de cada vertical se resuelven aparte, con su propio catálogo.
 */
export async function resolverConfigPortalPublicoBase(
  prisma: PrismaService,
  tenantId: string,
  prefijo: string,
  incluirInsigniasEcommerce = false,
): Promise<ConfigPortalPublicoBase> {
  const claves = crearClavesPortalPublico(prefijo);
  const filas = await prisma.configuracion.findMany({
    where: { tenantId, clave: { in: Object.values(claves) } },
  });
  const valor = (clave: string) => filas.find((f) => f.clave === clave)?.valor || undefined;

  return {
    logo: valor(claves.LOGO),
    banner: valor(claves.BANNER),
    colorAcento: valor(claves.COLOR_ACENTO),
    whatsapp: valor(claves.WHATSAPP),
    tema: resolverTemaPortalPublico(valor(claves.TEMA), valor(claves.COLOR_ACENTO), incluirInsigniasEcommerce),
    bannerAnuncio: resolverBannerAnuncioPortal(valor(claves.BANNER_TEXTO)),
  };
}
