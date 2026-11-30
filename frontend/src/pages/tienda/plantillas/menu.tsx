import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { CategoriaTienda, ProductoTienda, formatearPrecio, useCategoriasTienda, useTiendaCatalogo } from '../../../hooks/useTienda';
import { useCarritoDrawer } from '../CarritoDrawerContext';
import { BotonWhatsAppProducto } from '../BotonWhatsAppProducto';
import { ToggleTemaTienda } from '../ToggleTemaTienda';
import type { Plantilla, PropsCarrito, PropsHome, PropsProducto } from './tipos';

/**
 * MENÚ RESTAURANTE — secciones por categoría (Entradas/Platos fuertes/
 * Bebidas…), fotos circulares, sin buscador ni filtros de catálogo
 * pesados — pensada para un menú de restaurante, no un marketplace.
 * El carrito sigue siendo el real de ecommerce (factura/NCF/checkout
 * sin cambios), solo renombrado "Tu orden" en la presentación.
 */
const ACCENT_DEFAULT = '#b91c1c';
const FONT_DISPLAY = "'Fraunces', serif";
const FONT_BODY = "'Nunito Sans', sans-serif";

function Nav({ nombre, logo, subdominio, cantidadCarrito, accent }: { nombre: string; logo: string | null; subdominio: string; cantidadCarrito: number; accent: string }) {
  const { abrir } = useCarritoDrawer();
  return (
    <div className="flex items-center justify-between border-b border-[#f0e4dc] px-6 py-4 dark:border-[#3a2a24] sm:px-10">
      <Link to={`/tienda/${subdominio}`} className="flex items-center gap-2" style={{ fontFamily: FONT_DISPLAY }}>
        {logo && <img src={logo} alt={nombre} className="h-9 w-auto max-w-[7rem] rounded object-contain" />}
        <span className="text-xl font-semibold text-[#2b1a14] dark:text-[#f5e9df]">{nombre}</span>
      </Link>
      <div className="flex items-center gap-4">
        <button type="button" onClick={abrir} className="flex items-center gap-2 text-sm font-semibold" style={{ color: accent }}>
          <ShoppingBag size={18} />
          Tu orden
          <span className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-white" style={{ background: accent }}>
            {cantidadCarrito}
          </span>
        </button>
        <ToggleTemaTienda className="text-[#2b1a14] dark:text-[#f5e9df]" />
      </div>
    </div>
  );
}

function Footer({ nombre }: { nombre: string }) {
  return (
    <div className="flex justify-between border-t border-[#f0e4dc] px-6 py-6 text-xs text-[#9c8578] dark:border-[#3a2a24] dark:text-[#c9b6a9] sm:px-10">
      <span>© {nombre}</span>
      <span>Powered by Sistema del Sol</span>
    </div>
  );
}

function SeccionMenuCategoria({ categoria, subdominio }: { categoria: CategoriaTienda; subdominio: string }) {
  const { data } = useTiendaCatalogo(subdominio, { categoriaId: categoria.id });
  const productos = data?.datos ?? [];
  if (productos.length === 0) return null;

  return (
    <div className="mx-auto max-w-3xl px-6 py-8 sm:px-10">
      <h2 className="mb-5 text-center text-2xl font-semibold" style={{ fontFamily: FONT_DISPLAY, color: ACCENT_DEFAULT }}>
        {categoria.nombre}
      </h2>
      <div className="flex flex-col divide-y divide-[#f0e4dc] dark:divide-[#3a2a24]">
        {productos.map((p: ProductoTienda) => (
          <Link key={p.id} to={`/tienda/${subdominio}/producto/${p.id}`} className="flex items-center gap-4 py-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-[#f0e4dc] dark:bg-[#3a2a24]">
              {p.imagen ? <img src={p.imagen} alt="" className="h-full w-full object-cover" /> : null}
            </div>
            <div className="flex-1">
              <p className="font-semibold text-[#2b1a14] dark:text-[#f5e9df]">{p.nombre}</p>
              {p.sinStock && <p className="text-xs text-[#9c8578] dark:text-[#c9b6a9]">No disponible hoy</p>}
            </div>
            <span className="font-semibold" style={{ color: ACCENT_DEFAULT }}>
              {formatearPrecio(p.precio)}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function MenuHome({ config, subdominio }: PropsHome) {
  const { data: categorias = [] } = useCategoriasTienda(subdominio);
  return (
    <div className="min-h-screen bg-[#fffaf6] text-[#2b1a14] dark:bg-[#1c130f] dark:text-[#f5e9df]" style={{ fontFamily: FONT_BODY }}>
      <Nav nombre={config.nombre} logo={config.logo} subdominio={subdominio} cantidadCarrito={0} accent={config.colorAcento || ACCENT_DEFAULT} />
      <div className="px-6 py-10 text-center sm:px-10">
        <h1 className="text-3xl font-semibold" style={{ fontFamily: FONT_DISPLAY }}>
          {config.nombre}
        </h1>
        <p className="mt-2 text-sm text-[#9c8578] dark:text-[#c9b6a9]">Nuestro menú</p>
      </div>
      {categorias.map((c) => (
        <SeccionMenuCategoria key={c.id} categoria={c} subdominio={subdominio} />
      ))}
      <Footer nombre={config.nombre} />
    </div>
  );
}

function MenuProducto({ config, subdominio, producto, varianteSeleccionada, cantidad, onCantidadChange, onAgregar }: PropsProducto) {
  const accent = config.colorAcento || ACCENT_DEFAULT;
  return (
    <div className="min-h-screen bg-[#fffaf6] text-[#2b1a14] dark:bg-[#1c130f] dark:text-[#f5e9df]" style={{ fontFamily: FONT_BODY }}>
      <Nav nombre={config.nombre} logo={config.logo} subdominio={subdominio} cantidadCarrito={0} accent={accent} />
      <div className="mx-auto max-w-xl px-6 py-10 text-center sm:px-10">
        <div className="mx-auto h-40 w-40 overflow-hidden rounded-full bg-[#f0e4dc] dark:bg-[#3a2a24]">
          {producto.imagen && <img src={producto.imagen} alt={producto.nombre} className="h-full w-full object-cover" />}
        </div>
        <h1 className="mt-5 text-2xl font-semibold" style={{ fontFamily: FONT_DISPLAY }}>
          {producto.nombre}
        </h1>
        {producto.descripcionTienda && <p className="mt-2 text-sm text-[#9c8578] dark:text-[#c9b6a9]">{producto.descripcionTienda}</p>}
        <p className="mt-4 text-2xl font-semibold" style={{ color: accent }}>
          {formatearPrecio(varianteSeleccionada?.precio ?? producto.variantes[0]?.precio ?? null)}
        </p>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button type="button" onClick={() => onCantidadChange(Math.max(1, cantidad - 1))} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#f0e4dc] dark:border-[#3a2a24]">
            <Minus size={16} />
          </button>
          <span className="w-8 text-center text-lg font-semibold">{cantidad}</span>
          <button type="button" onClick={() => onCantidadChange(cantidad + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#f0e4dc] dark:border-[#3a2a24]">
            <Plus size={16} />
          </button>
        </div>

        <button type="button" onClick={onAgregar} className="mt-6 w-full rounded-full px-6 py-3 text-sm font-bold text-white" style={{ background: accent }}>
          Agregar a la orden
        </button>
        <BotonWhatsAppProducto
          numero={config.whatsapp}
          nombreProducto={producto.nombre}
          precio={varianteSeleccionada?.precio ?? producto.variantes[0]?.precio ?? null}
          subdominio={subdominio}
          productoId={producto.id}
          className="mt-3 w-full rounded-full border border-[#f0e4dc] px-6 py-3 text-sm font-semibold text-[#2b1a14] dark:border-[#3a2a24] dark:text-[#f5e9df]"
        />
      </div>
      <Footer nombre={config.nombre} />
    </div>
  );
}

function MenuCarrito({ config, subdominio, carrito }: PropsCarrito) {
  const accent = config.colorAcento || ACCENT_DEFAULT;
  return (
    <div className="min-h-screen bg-[#fffaf6] text-[#2b1a14] dark:bg-[#1c130f] dark:text-[#f5e9df]" style={{ fontFamily: FONT_BODY }}>
      <Nav nombre={config.nombre} logo={config.logo} subdominio={subdominio} cantidadCarrito={carrito.cantidadTotal} accent={accent} />
      <div className="mx-auto max-w-xl px-6 py-10 sm:px-10">
        <h1 className="mb-6 text-2xl font-semibold" style={{ fontFamily: FONT_DISPLAY }}>
          Tu orden
        </h1>
        {carrito.items.length === 0 && <p className="text-sm text-[#9c8578] dark:text-[#c9b6a9]">Todavía no agregaste nada del menú.</p>}
        <div className="flex flex-col gap-4">
          {carrito.items.map((item) => (
            <div key={item.varianteId} className="flex items-center gap-4 rounded-2xl border border-[#f0e4dc] bg-white p-3 dark:border-[#3a2a24] dark:bg-[#271b16]">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#f0e4dc] dark:bg-[#3a2a24]">
                {item.imagen && <img src={item.imagen} alt={item.nombre} className="h-full w-full object-cover" />}
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold">{item.nombre}</p>
                <p className="text-xs text-[#9c8578] dark:text-[#c9b6a9]">{formatearPrecio(item.precio)} c/u</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => carrito.actualizarCantidad(item.varianteId, item.cantidad - 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#f0e4dc] dark:border-[#3a2a24]">
                  <Minus size={13} />
                </button>
                <span className="w-5 text-center text-sm">{item.cantidad}</span>
                <button type="button" onClick={() => carrito.actualizarCantidad(item.varianteId, item.cantidad + 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#f0e4dc] dark:border-[#3a2a24]">
                  <Plus size={13} />
                </button>
              </div>
              <span className="w-20 text-right text-sm font-bold">{formatearPrecio(item.precio * item.cantidad)}</span>
              <button type="button" onClick={() => carrito.quitar(item.varianteId)} className="text-[#9c8578] hover:text-red-600">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        {carrito.items.length > 0 && (
          <div className="mt-8 flex flex-col items-end gap-3 border-t border-[#f0e4dc] pt-6 dark:border-[#3a2a24]">
            <p className="text-lg font-semibold" style={{ fontFamily: FONT_DISPLAY }}>
              Total: {formatearPrecio(carrito.total)}
            </p>
            <Link to={`/tienda/${subdominio}/checkout`} className="rounded-full px-6 py-3 text-sm font-bold text-white" style={{ background: accent }}>
              Confirmar orden
            </Link>
          </div>
        )}
      </div>
      <Footer nombre={config.nombre} />
    </div>
  );
}

export const menu: Plantilla = { Home: MenuHome, Producto: MenuProducto, Carrito: MenuCarrito };
