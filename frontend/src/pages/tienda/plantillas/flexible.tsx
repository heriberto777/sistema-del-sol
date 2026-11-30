import { CSSProperties, useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingCart, Trash2, User } from 'lucide-react';
import { formatearPrecio, useOfertasTienda, useProductosDestacados, useSeccionesTienda } from '../../../hooks/useTienda';
import { useClienteTienda } from '../../../hooks/useClienteTienda';
import { useCarritoDrawer } from '../CarritoDrawerContext';
import { BannerAnuncio } from '../BannerAnuncio';
import { SeccionesDinamicas } from '../SeccionesDinamicas';
import { ProductosRelacionados } from '../ProductosRelacionados';
import { FilaPrecioOferta } from '../OfertaEnTarjeta';
import { EtiquetaSinExistenciaVariante } from '../InsigniaSinStock';
import { ToggleTemaTienda } from '../ToggleTemaTienda';
import { BotonWhatsAppProducto } from '../BotonWhatsAppProducto';
import { useTiendaTema } from '../TiendaTemaContext';
import type { Plantilla, PropsCarrito, PropsHome, PropsProducto } from './tipos';

/**
 * FICHA FLEXIBLE — plantilla genérica para cualquier vertical no
 * contemplado por las demás (servicios variados, catálogos mixtos):
 * el carrito y el botón de WhatsApp tienen el MISMO peso visual (a
 * diferencia del resto, donde WhatsApp es un botón secundario) — un
 * negocio que vende por ambos canales no tiene que elegir uno.
 */
const ACCENT_DEFAULT = '#4f46e5';
const FONT_DISPLAY = "'DM Sans', sans-serif";
const FONT_BODY = "'Work Sans', sans-serif";

function defaultsCompartidos(accent: string, modo: 'claro' | 'oscuro') {
  return modo === 'oscuro' ? { acento: accent, superficie: '#1a1a1f', texto: '#f2f2f5' } : { acento: accent, superficie: '#ffffff', texto: '#18181f' };
}

function Nav({ nombre, logo, subdominio, cantidadCarrito, accent }: { nombre: string; logo: string | null; subdominio: string; cantidadCarrito: number; accent: string }) {
  const { autenticado } = useClienteTienda(subdominio);
  const { abrir } = useCarritoDrawer();
  return (
    <div className="flex flex-wrap items-center justify-between gap-y-2 border-b border-slate-200 px-6 py-4 dark:border-slate-800 sm:px-10">
      <Link to={`/tienda/${subdominio}`} className="flex items-center gap-2" style={{ fontFamily: FONT_DISPLAY }}>
        {logo && <img src={logo} alt={nombre} className="h-8 w-auto max-w-[7rem] rounded object-contain" />}
        <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">{nombre}</span>
      </Link>
      <div className="flex flex-wrap items-center gap-3 gap-y-2 sm:gap-5">
        <Link to={`/tienda/${subdominio}/productos`} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Catálogo
        </Link>
        <Link to={`/tienda/${subdominio}/${autenticado ? 'mis-pedidos' : 'login'}`} className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
          <User size={16} />
          {autenticado ? 'Mi cuenta' : 'Iniciar sesión'}
        </Link>
        <button type="button" onClick={abrir} className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
          <ShoppingCart size={18} />
          <span className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-white" style={{ background: accent }}>
            {cantidadCarrito}
          </span>
        </button>
        <ToggleTemaTienda className="text-slate-700 dark:text-slate-300" />
      </div>
    </div>
  );
}

function Footer({ nombre }: { nombre: string }) {
  return (
    <div className="flex justify-between border-t border-slate-200 px-6 py-6 text-xs text-slate-400 dark:border-slate-800 sm:px-10">
      <span>© {nombre}</span>
      <span>Powered by Sistema del Sol</span>
    </div>
  );
}

function FlexibleHome({ config, subdominio, carrito }: PropsHome) {
  const accent = config.colorAcento || ACCENT_DEFAULT;
  const { modo } = useTiendaTema();
  const defaults = defaultsCompartidos(accent, modo);
  const { data: destacados = [] } = useProductosDestacados(subdominio);
  const { data: ofertas = [] } = useOfertasTienda(subdominio);
  const { data: secciones = [] } = useSeccionesTienda(subdominio);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100" style={{ fontFamily: FONT_BODY }}>
      <BannerAnuncio mensajes={config.bannerAnuncio.mensajes} intervaloSegundos={config.bannerAnuncio.intervaloSegundos} />
      <Nav nombre={config.nombre} logo={config.logo} subdominio={subdominio} cantidadCarrito={carrito.cantidadTotal} accent={accent} />

      {config.whatsapp && (
        <div className="mx-auto max-w-5xl px-6 pt-6 sm:px-10">
          <a
            href={`https://wa.me/${config.whatsapp}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold"
            style={{ borderColor: accent, color: accent }}
          >
            ¿Preferís consultar antes de comprar? Escribinos por WhatsApp
          </a>
        </div>
      )}

      <SeccionesDinamicas secciones={secciones} destacados={destacados} ofertas={ofertas} subdominio={subdominio} defaults={defaults} estiloInsignia={config.tema.estiloInsigniaOferta} estiloInsigniaSinStock={config.tema.estiloInsigniaSinStock} />

      <Footer nombre={config.nombre} />
    </div>
  );
}

function FlexibleProducto({ config, subdominio, carrito, producto, varianteSeleccionada, onSeleccionarVariante, cantidad, onCantidadChange, onAgregar }: PropsProducto) {
  const accent = config.colorAcento || ACCENT_DEFAULT;
  const { modo } = useTiendaTema();
  const defaults = defaultsCompartidos(accent, modo);
  const debeElegirVariante = producto.variantes.length > 1;
  const galeria = [producto.imagen, ...producto.imagenesAdicionales].filter((img): img is string => !!img);
  const [imagenActiva, setImagenActiva] = useState(galeria[0] ?? null);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100" style={{ fontFamily: FONT_BODY }}>
      <Nav nombre={config.nombre} logo={config.logo} subdominio={subdominio} cantidadCarrito={carrito.cantidadTotal} accent={accent} />
      <div className="mx-auto grid max-w-4xl gap-8 px-6 py-12 sm:grid-cols-2 sm:px-10">
        <div>
          <div className="aspect-square overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-800">
            {imagenActiva && <img src={imagenActiva} alt={producto.nombre} className="h-full w-full object-cover" />}
          </div>
          {galeria.length > 1 && (
            <div className="mt-3 flex gap-2">
              {galeria.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setImagenActiva(img)}
                  className="h-14 w-14 overflow-hidden rounded-lg border"
                  style={{ borderColor: imagenActiva === img ? accent : undefined }}
                >
                  <img src={img} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          {producto.categoria && <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{producto.categoria.nombre}</div>}
          <h1 className="my-2 text-2xl font-bold" style={{ fontFamily: FONT_DISPLAY }}>
            {producto.nombre}
          </h1>
          <div className="mb-4" style={{ fontFamily: FONT_DISPLAY }}>
            {varianteSeleccionada ? (
              <FilaPrecioOferta precio={varianteSeleccionada.precio} oferta={varianteSeleccionada.oferta} estilo={config.tema.estiloInsigniaOferta} tamano="1.5em" colorAcento={accent} />
            ) : (
              <p className="text-2xl font-bold" style={{ color: accent }}>
                Elegí una opción
              </p>
            )}
          </div>
          {producto.descripcionTienda && <p className="mb-5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{producto.descripcionTienda}</p>}

          {debeElegirVariante && (
            <div className="mb-5 flex flex-col gap-2">
              {producto.variantes.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSeleccionarVariante(v.id)}
                  disabled={v.stock !== null && v.stock <= 0}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
                    varianteSeleccionada?.id === v.id ? 'border-current' : 'border-slate-200 dark:border-slate-700'
                  }`}
                  style={varianteSeleccionada?.id === v.id ? { color: accent, borderColor: accent } : undefined}
                >
                  <span className="flex flex-col text-slate-900 dark:text-slate-100">
                    <span>{v.etiqueta || '(sin atributos)'}</span>
                    {v.stock !== null &&
                      (v.stock > 0 ? (
                        <span className="text-xs text-slate-400">{v.stock} disponibles</span>
                      ) : (
                        <EtiquetaSinExistenciaVariante estilo={config.tema.estiloInsigniaSinStock} />
                      ))}
                  </span>
                  <span className="font-bold" style={{ color: accent }}>
                    {formatearPrecio(v.precio)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="mb-5 flex items-center gap-3">
            <button type="button" onClick={() => onCantidadChange(Math.max(1, cantidad - 1))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700">
              <Minus size={14} />
            </button>
            <span className="w-6 text-center font-semibold">{cantidad}</span>
            <button type="button" onClick={() => onCantidadChange(cantidad + 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700">
              <Plus size={14} />
            </button>
          </div>

          {/* Mismo peso visual para ambos — pedido explícito del usuario
              ("no elegir uno"): un negocio con WhatsApp y carrito activos
              a la vez no debe parecer que uno es el "de verdad" y el otro
              un accesorio. */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onAgregar}
              disabled={!varianteSeleccionada || (varianteSeleccionada.stock !== null && varianteSeleccionada.stock <= 0)}
              className="rounded-lg px-6 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              style={{ background: accent }}
            >
              Agregar al carrito
            </button>
            <div style={{ '--accent-flexible': accent } as CSSProperties}>
              <BotonWhatsAppProducto
                numero={config.whatsapp}
                nombreProducto={producto.nombre}
                precio={varianteSeleccionada?.precio ?? producto.variantes[0]?.precio ?? null}
                subdominio={subdominio}
                productoId={producto.id}
                className="w-full rounded-lg border border-[var(--accent-flexible)] px-6 py-3 text-sm font-bold text-[var(--accent-flexible)]"
              />
            </div>
          </div>
        </div>
      </div>
      <ProductosRelacionados productos={producto.relacionados} subdominio={subdominio} defaults={defaults} estiloInsignia={config.tema.estiloInsigniaOferta} estiloInsigniaSinStock={config.tema.estiloInsigniaSinStock} />
      <Footer nombre={config.nombre} />
    </div>
  );
}

function FlexibleCarrito({ config, subdominio, carrito }: PropsCarrito) {
  const accent = config.colorAcento || ACCENT_DEFAULT;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100" style={{ fontFamily: FONT_BODY }}>
      <Nav nombre={config.nombre} logo={config.logo} subdominio={subdominio} cantidadCarrito={carrito.cantidadTotal} accent={accent} />
      <div className="mx-auto max-w-2xl px-6 py-12 sm:px-10">
        <h1 className="mb-6 text-2xl font-bold" style={{ fontFamily: FONT_DISPLAY }}>
          Tu carrito
        </h1>
        {carrito.items.length === 0 && <p className="text-sm text-slate-400">Tu carrito está vacío.</p>}
        <div className="flex flex-col gap-4">
          {carrito.items.map((item) => (
            <div key={item.varianteId} className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
                {item.imagen && <img src={item.imagen} alt={item.nombre} className="h-full w-full object-cover" />}
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold">{item.nombre}</p>
                {item.varianteEtiqueta && <p className="text-xs text-slate-400">{item.varianteEtiqueta}</p>}
                <p className="text-xs text-slate-400">{formatearPrecio(item.precio)} c/u</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => carrito.actualizarCantidad(item.varianteId, item.cantidad - 1)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700">
                  <Minus size={13} />
                </button>
                <span className="w-5 text-center text-sm">{item.cantidad}</span>
                <button type="button" onClick={() => carrito.actualizarCantidad(item.varianteId, item.cantidad + 1)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700">
                  <Plus size={13} />
                </button>
              </div>
              <span className="w-20 text-right text-sm font-bold">{formatearPrecio(item.precio * item.cantidad)}</span>
              <button type="button" onClick={() => carrito.quitar(item.varianteId)} className="text-slate-400 hover:text-red-600">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        {carrito.items.length > 0 && (
          <div className="mt-8 flex flex-col items-end gap-3 border-t border-slate-200 pt-6 dark:border-slate-800">
            <p className="text-lg font-bold" style={{ fontFamily: FONT_DISPLAY }}>
              Total: {formatearPrecio(carrito.total)}
            </p>
            <Link to={`/tienda/${subdominio}/checkout`} className="rounded-lg px-6 py-3 text-sm font-bold text-white" style={{ background: accent }}>
              Finalizar compra
            </Link>
          </div>
        )}
      </div>
      <Footer nombre={config.nombre} />
    </div>
  );
}

export const flexible: Plantilla = { Home: FlexibleHome, Producto: FlexibleProducto, Carrito: FlexibleCarrito };
