import { PrismaService } from '../prisma/prisma.service';
import {
  BannerAnuncioPortal,
  FUENTES_PORTAL,
  FuentePortal,
  PROPORCIONES_IMAGEN_PORTAL,
  ProporcionImagenPortal,
  RADIOS_TARJETA_PORTAL,
  RadioTarjetaPortal,
  TAMANOS_FUENTE_PORTAL,
  TamanoFuentePortal,
  resolverBannerAnuncioPortal,
  resolverPlantillaPortal,
  resolverTemaPortalPublico,
} from '../common/portal-publico/resolver-config-portal-publico';

export const CLAVE_TIENDA_ACTIVA = 'TIENDA_ACTIVA';
export const CLAVE_TIENDA_NOMBRE = 'TIENDA_NOMBRE';
export const CLAVE_TIENDA_PLANTILLA = 'TIENDA_PLANTILLA';
export const CLAVE_TIENDA_LOGO = 'TIENDA_LOGO';
export const CLAVE_TIENDA_BANNER = 'TIENDA_BANNER';
export const CLAVE_TIENDA_COLOR_ACENTO = 'TIENDA_COLOR_ACENTO';
export const CLAVE_TIENDA_BODEGA_ID = 'TIENDA_BODEGA_ID';
export const CLAVE_TIENDA_TEMA = 'TIENDA_TEMA';
export const CLAVE_TIENDA_BANNER_TEXTO = 'TIENDA_BANNER_TEXTO';
export const CLAVE_TIENDA_PLANTILLA_PEDIDO = 'TIENDA_PLANTILLA_PEDIDO';
export const CLAVE_TIENDA_WHATSAPP = 'TIENDA_WHATSAPP';

export const PLANTILLAS_TIENDA = [
  'DIRECTO',
  'MERCADO',
  'BOUTIQUE',
  'BRUMA',
  'BLOQUE',
  'NODO',
  'CHISPA',
  'EDITORIAL',
  'BASE',
  'ROPERO',
  'AMPLIA',
  'DISTRITO',
  'ATELIER',
  'OFICIO',
  'BAZAR',
  'VITRINA',
  'SOLMARKET',
  // Fase 3 de "Tienda Online multi-vertical" — genéricas, para cualquier
  // vertical no contemplado por un plugin propio (reusan Producto tal
  // cual, sin modelo de datos nuevo).
  'FLEXIBLE',
  'MENU',
] as const;
export type PlantillaTienda = (typeof PLANTILLAS_TIENDA)[number];

/**
 * Plantilla de la pantalla de "pedido realizado" (`/pagar-factura/:id`,
 * con `?tienda=` — ver `CobroFactura.tsx`) — elegible por el tenant,
 * mismo patrón que `plantilla` (catálogo cerrado, cae a un default si el
 * valor guardado no es válido). Independiente de `PLANTILLAS_TIENDA`
 * (esas son del catálogo/Home, esta es solo de la confirmación).
 */
export const PLANTILLAS_PEDIDO_TIENDA = ['RECIBO', 'MARCA', 'BOUTIQUE', 'PANEL'] as const;
export type PlantillaPedidoTienda = (typeof PLANTILLAS_PEDIDO_TIENDA)[number];

const CLAVES_TIENDA = [
  CLAVE_TIENDA_ACTIVA,
  CLAVE_TIENDA_NOMBRE,
  CLAVE_TIENDA_PLANTILLA,
  CLAVE_TIENDA_LOGO,
  CLAVE_TIENDA_BANNER,
  CLAVE_TIENDA_COLOR_ACENTO,
  CLAVE_TIENDA_BODEGA_ID,
  CLAVE_TIENDA_TEMA,
  CLAVE_TIENDA_BANNER_TEXTO,
  CLAVE_TIENDA_PLANTILLA_PEDIDO,
  CLAVE_TIENDA_WHATSAPP,
];

export interface ConfigTienda {
  activa: boolean;
  nombre?: string;
  plantilla: PlantillaTienda;
  logo?: string;
  banner?: string;
  colorAcento?: string;
  bodegaId?: string;
  /** Número de WhatsApp de contacto (con código de país, ej. "18095551234") para el botón "Preguntar por WhatsApp" en la ficha de producto — click-to-chat (`wa.me`), sin Twilio ni API de por medio. `undefined` = tenant nunca lo configuró, el botón no se muestra. */
  whatsapp?: string;
  tema: TemaTienda;
  /** Fase 11 (extendida): slide de mensajes de texto para la barra de anuncio arriba del Nav (distinto de TIENDA_BANNER, que es una imagen usada solo por la plantilla "mercado"). */
  bannerAnuncio: BannerAnuncioTienda;
  /** Default 'MARCA' si el tenant nunca lo configuró. */
  plantillaPedido: PlantillaPedidoTienda;
}

// Alias del motor compartido — mismos nombres y shape de siempre.
export { TAMANOS_FUENTE_BANNER_PORTAL as TAMANOS_FUENTE_BANNER } from '../common/portal-publico/resolver-config-portal-publico';
export type TamanoFuenteBanner = import('../common/portal-publico/resolver-config-portal-publico').TamanoFuenteBannerPortal;
export type MensajeBannerAnuncio = import('../common/portal-publico/resolver-config-portal-publico').MensajeBannerAnuncioPortal;
export type BannerAnuncioTienda = BannerAnuncioPortal;

// Catálogo curado — evita que el tenant elija una fuente exótica que
// rompa el layout de alguna plantilla. Incluye las fuentes ya usadas
// como default de cada plantilla nueva (Bruma/Bloque) además de las
// que se ofrecen para elegir libremente.
// Re-exports del motor compartido (`common/portal-publico`) — mismos
// nombres y valores de siempre, para no romper a nadie que ya los
// importe desde acá (ver resolver-config-tienda.spec.ts).
export const FUENTES_TIENDA = FUENTES_PORTAL;
export type FuenteTienda = FuentePortal;

export const TAMANOS_FUENTE_TIENDA = TAMANOS_FUENTE_PORTAL;
export type TamanoFuenteTienda = TamanoFuentePortal;

export const RADIOS_TARJETA_TIENDA = RADIOS_TARJETA_PORTAL;
export type RadioTarjetaTienda = RadioTarjetaPortal;

export const PROPORCIONES_IMAGEN_TIENDA = PROPORCIONES_IMAGEN_PORTAL;
export type ProporcionImagenTienda = ProporcionImagenPortal;

/**
 * Fase 13 — cómo se muestra en la tarjeta de producto una oferta
 * PORCENTAJE/MONTO_FIJO o BOGO vigente para ese producto (estilo Amazon:
 * insignia + precio, no una sección "Ofertas" aparte). `CLASICO` = insignia
 * sólida + precio tachado + "Ahorrás X"; `AHORRO` = insignia neutra
 * "Oferta" + el número fuerte es el ahorro; `CINTA` = insignia tipo cinta
 * en el borde, sin línea de ahorro (más discreta). Propio de ecommerce —
 * solo tiene sentido con noción de "oferta vigente" sobre una ficha.
 */
export const ESTILOS_INSIGNIA_OFERTA_TIENDA = ['CLASICO', 'AHORRO', 'CINTA'] as const;
export type EstiloInsigniaOfertaTienda = (typeof ESTILOS_INSIGNIA_OFERTA_TIENDA)[number];

/**
 * Cómo se muestra que un producto/variante está agotado — mismo criterio
 * que `EstiloInsigniaOfertaTienda`: `ETIQUETA` = insignia sólida en la
 * esquina; `CINTA` = cinta diagonal; `TEXTO` = sin insignia sobre la
 * imagen, solo la atenúa y agrega un texto discreto junto al precio.
 * Cuando un producto está agotado, esta insignia REEMPLAZA a la de
 * oferta en la tarjeta (nunca las dos a la vez — no tiene sentido
 * publicitar un descuento en algo que no se puede comprar). Propio de
 * ecommerce — solo tiene sentido con noción de "stock" por ficha.
 */
export const ESTILOS_INSIGNIA_SIN_STOCK_TIENDA = ['ETIQUETA', 'CINTA', 'TEXTO'] as const;
export type EstiloInsigniaSinStockTienda = (typeof ESTILOS_INSIGNIA_SIN_STOCK_TIENDA)[number];

export const CLAVES_MENU_TIENDA = ['inicio', 'categorias', 'carrito', 'cuenta'] as const;
export type ClaveMenuTienda = (typeof CLAVES_MENU_TIENDA)[number];

export interface ItemMenuTienda {
  clave: ClaveMenuTienda;
  visible: boolean;
}

export interface TemaTienda {
  /** null si el tenant nunca lo configuró (ni acá ni en el legacy `TIENDA_COLOR_ACENTO`) — cada plantilla nueva cae a su propio acento por defecto, igual criterio que ya usan Directo/Mercado/Boutique con su `ACCENT_DEFAULT`. */
  colorAcento: string | null;
  colorFondo: string | null;
  colorSuperficie: string | null;
  colorTexto: string | null;
  fuenteDisplay: FuenteTienda | null;
  fuenteBody: FuenteTienda | null;
  tamanoFuente: TamanoFuenteTienda;
  radioTarjeta: RadioTarjetaTienda;
  sombraTarjeta: boolean;
  proporcionImagen: ProporcionImagenTienda;
  menu: ItemMenuTienda[];
  /** Fase 13 — default CLASICO si el tenant nunca lo configuró. */
  estiloInsigniaOferta: EstiloInsigniaOfertaTienda;
  /** Ítem "etiqueta de sin stock" — default ETIQUETA si el tenant nunca lo configuró. */
  estiloInsigniaSinStock: EstiloInsigniaSinStockTienda;
}

const MENU_DEFAULT: ItemMenuTienda[] = CLAVES_MENU_TIENDA.map((clave) => ({ clave, visible: true }));

/**
 * Parsea `TIENDA_TEMA` (JSON serializado en una única clave de
 * `Configuracion` — única excepción al patrón de escalares sueltos de este
 * módulo, justificada porque el tema es un objeto cohesivo, no ajustes
 * independientes) de forma defensiva: cada campo se valida por separado
 * contra su unión de valores válidos y cae a su default si falta o el JSON
 * es inválido — nunca todo-o-nada, mismo criterio que ya usa `plantilla`
 * (cae a `'DIRECTO'` si el valor guardado no es válido).
 */
export function resolverTemaTienda(valorJson: string | undefined, colorAcentoLegacy: string | undefined): TemaTienda {
  // El `menu` (inicio/categorías/carrito/cuenta) es propio de un storefront
  // con carrito — no existe en `TemaPortalPublico` (genérico), así que se
  // parsea el mismo JSON una segunda vez solo para ese campo.
  let bruto: { menu?: unknown } = {};
  if (valorJson) {
    try {
      const parseado = JSON.parse(valorJson);
      if (parseado && typeof parseado === 'object') bruto = parseado;
    } catch {
      bruto = {};
    }
  }

  const menuValido = (v: unknown): ItemMenuTienda[] => {
    if (!Array.isArray(v)) return MENU_DEFAULT;
    const items = v.filter(
      (it): it is ItemMenuTienda =>
        it && typeof it === 'object' && (CLAVES_MENU_TIENDA as readonly string[]).includes(it.clave) && typeof it.visible === 'boolean',
    );
    const claves = new Set(items.map((it) => it.clave));
    if (claves.size !== CLAVES_MENU_TIENDA.length) return MENU_DEFAULT;
    return items;
  };

  const base = resolverTemaPortalPublico(valorJson, colorAcentoLegacy, true);
  return {
    ...base,
    menu: menuValido(bruto.menu),
    estiloInsigniaOferta: base.estiloInsigniaOferta as EstiloInsigniaOfertaTienda,
    estiloInsigniaSinStock: base.estiloInsigniaSinStock as EstiloInsigniaSinStockTienda,
  };
}

/**
 * Parsea `TIENDA_BANNER_TEXTO` — delega 100% al motor compartido
 * (`common/portal-publico`), ver ahí la documentación del formato.
 */
export const resolverBannerAnuncio: (valorCrudo: string | undefined) => BannerAnuncioTienda = resolverBannerAnuncioPortal;

/**
 * Configuración de la Tienda Online (plugin e-commerce v1) — mismo patrón
 * que `resolverPersonalizacionDocumento`: claves sueltas en el store
 * genérico `Configuracion`, sin modelo Prisma propio. Se escriben desde el
 * frontend con el endpoint YA existente `PUT /admin/configuraciones/:clave`
 * (`ConfiguracionesController`) — no hay endpoint de escritura dedicado acá.
 */
export async function resolverConfigTienda(prisma: PrismaService, tenantId: string): Promise<ConfigTienda> {
  const filas = await prisma.configuracion.findMany({
    where: { tenantId, clave: { in: CLAVES_TIENDA } },
  });
  const valor = (clave: string) => filas.find((f) => f.clave === clave)?.valor || undefined;

  return {
    activa: valor(CLAVE_TIENDA_ACTIVA) === 'true',
    nombre: valor(CLAVE_TIENDA_NOMBRE),
    plantilla: resolverPlantillaPortal(valor(CLAVE_TIENDA_PLANTILLA), PLANTILLAS_TIENDA, 'DIRECTO'),
    logo: valor(CLAVE_TIENDA_LOGO),
    banner: valor(CLAVE_TIENDA_BANNER),
    colorAcento: valor(CLAVE_TIENDA_COLOR_ACENTO),
    bodegaId: valor(CLAVE_TIENDA_BODEGA_ID),
    whatsapp: valor(CLAVE_TIENDA_WHATSAPP),
    tema: resolverTemaTienda(valor(CLAVE_TIENDA_TEMA), valor(CLAVE_TIENDA_COLOR_ACENTO)),
    bannerAnuncio: resolverBannerAnuncio(valor(CLAVE_TIENDA_BANNER_TEXTO)),
    plantillaPedido: resolverPlantillaPortal(valor(CLAVE_TIENDA_PLANTILLA_PEDIDO), PLANTILLAS_PEDIDO_TIENDA, 'MARCA'),
  };
}
