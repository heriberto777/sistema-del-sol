import { Link } from 'react-router-dom';
import { Heart, MessageCircle, Bath, BedDouble, Car, Ruler } from 'lucide-react';
import { ETIQUETA_OPERACION_PROPIEDAD, ETIQUETA_TIPO_PROPIEDAD, OPERACIONES_PROPIEDAD, TIPOS_PROPIEDAD } from '../../../types/inmobiliaria';
import { Paginacion } from '../../../components/molecules/Paginacion/Paginacion';
import { CalculadoraHipoteca } from '../CalculadoraHipoteca';
import { mensajeWhatsappPropiedad, precioFormateado, telefonoWhatsapp, MAX_COMPARAR } from './utilidades';
import type { PlantillaInmobiliaria, PropsDetalle, PropsListado } from './tipos';

/**
 * MODERNA MINIMAL — baja densidad, tarjetas grandes, specs como íconos
 * discretos, sin buscador prominente de "motor de portal" — pensada para
 * una agencia con pocas propiedades premium que quiere lucir cada una.
 */
function Listado({
  config,
  subdominio,
  propiedades,
  total,
  isLoading,
  filtros,
  onFiltrosChange,
  paginacion,
  esFavorito,
  onAlternarFavorito,
  seleccionComparar,
  onAlternarComparar,
  onAbrirComparador,
  onLimpiarComparar,
}: PropsListado): JSX.Element {
  return (
    <main className="mx-auto max-w-5xl px-6 py-14 pb-28">
      <div className="mb-10">
        <p className="text-sm font-medium opacity-60">{config.nombre}</p>
        <h1 className="mt-1 text-3xl font-semibold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
          Propiedades
        </h1>
      </div>

      <div className="mb-10 flex flex-wrap items-center gap-3 border-b pb-6" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
        <input
          type="text"
          value={filtros.busqueda}
          onChange={(e) => onFiltrosChange({ busqueda: e.target.value })}
          placeholder="Buscar por ubicación…"
          className="min-w-[200px] flex-1 bg-transparent py-2 text-sm placeholder:opacity-40 focus:outline-none"
          style={{ borderBottom: '1px solid color-mix(in srgb, var(--tienda-color-texto) 20%, transparent)' }}
        />
        <select value={filtros.operacion} onChange={(e) => onFiltrosChange({ operacion: e.target.value })} className="bg-transparent py-2 text-sm">
          <option value="">Todo</option>
          {OPERACIONES_PROPIEDAD.map((o) => (
            <option key={o} value={o}>
              {ETIQUETA_OPERACION_PROPIEDAD[o]}
            </option>
          ))}
        </select>
        <select value={filtros.tipo} onChange={(e) => onFiltrosChange({ tipo: e.target.value })} className="bg-transparent py-2 text-sm">
          <option value="">Cualquier tipo</option>
          {TIPOS_PROPIEDAD.map((t) => (
            <option key={t} value={t}>
              {ETIQUETA_TIPO_PROPIEDAD[t]}
            </option>
          ))}
        </select>
        {total != null && <span className="ml-auto text-xs opacity-50">{total} propiedades</span>}
      </div>

      {isLoading && <p className="text-sm opacity-50">Cargando…</p>}
      {!isLoading && propiedades.length === 0 && <p className="text-sm opacity-50">Sin propiedades que coincidan con la búsqueda.</p>}

      <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2">
        {propiedades.map((p) => (
          <article key={p.id} className="group">
            <Link to={`/inmobiliaria/${subdominio}/${p.id}`} className="block">
              <div className="relative aspect-[4/3] overflow-hidden rounded-sm" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 6%, transparent)' }}>
                {p.imagenes[0] && <img src={p.imagenes[0].imagen} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onAlternarFavorito(p.id);
                  }}
                  aria-label="Guardar en favoritos"
                  className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 ${esFavorito(p.id) ? 'text-red-500' : 'text-slate-500'}`}
                >
                  <Heart size={15} fill={esFavorito(p.id) ? 'currentColor' : 'none'} />
                </button>
              </div>
              <div className="mt-4 flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-medium">{p.titulo}</p>
                  <p className="text-xs opacity-50">{p.ubicacion}</p>
                </div>
                <p className="shrink-0 text-right text-sm font-semibold">{precioFormateado(p)}</p>
              </div>
              <div className="mt-3 flex gap-4 text-xs opacity-60">
                {p.habitaciones != null && (
                  <span className="flex items-center gap-1">
                    <BedDouble size={13} /> {p.habitaciones}
                  </span>
                )}
                {p.banos != null && (
                  <span className="flex items-center gap-1">
                    <Bath size={13} /> {p.banos}
                  </span>
                )}
                {p.metrosConstruccion != null && (
                  <span className="flex items-center gap-1">
                    <Ruler size={13} /> {p.metrosConstruccion}m²
                  </span>
                )}
              </div>
            </Link>
            <label className="mt-3 flex items-center gap-2 text-xs opacity-50">
              <input
                type="checkbox"
                checked={seleccionComparar.includes(p.id)}
                disabled={!seleccionComparar.includes(p.id) && seleccionComparar.length >= MAX_COMPARAR}
                onChange={() => onAlternarComparar(p.id)}
                className="rounded border-slate-300"
              />
              Comparar
            </label>
          </article>
        ))}
      </div>

      {paginacion && (
        <div className="mt-12">
          <Paginacion pagina={paginacion.pagina} tamanoPagina={paginacion.tamanoPagina} total={paginacion.total} onCambiarPagina={paginacion.onCambiarPagina} />
        </div>
      )}

      {seleccionComparar.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 px-6 py-3 backdrop-blur" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <p className="text-xs opacity-60">
              {seleccionComparar.length} de {MAX_COMPARAR} seleccionadas
            </p>
            <div className="flex gap-4">
              <button type="button" onClick={onLimpiarComparar} className="text-xs opacity-50 hover:opacity-100">
                Limpiar
              </button>
              <button
                type="button"
                disabled={seleccionComparar.length < 2}
                onClick={onAbrirComparador}
                className="text-xs font-semibold underline disabled:opacity-40"
                style={{ color: 'var(--tienda-color-acento)' }}
              >
                Comparar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Detalle({ subdominio, propiedad, esFavorito, onAlternarFavorito }: PropsDetalle): JSX.Element {
  const simbolo = propiedad.moneda === 'DOP' ? 'RD$' : 'US$';

  return (
    <main className="mx-auto max-w-5xl px-6 py-14">
      <Link to={`/inmobiliaria/${subdominio}`} className="text-xs uppercase tracking-wide opacity-50 hover:opacity-100">
        ‹ Propiedades
      </Link>

      {propiedad.imagenes[0] && (
        <div className="relative mt-5 aspect-[16/9] overflow-hidden rounded-sm">
          <img src={propiedad.imagenes[0].imagen} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      {propiedad.imagenes.length > 1 && (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {propiedad.imagenes.slice(1, 5).map((img) => (
            <div key={img.id} className="aspect-square overflow-hidden rounded-sm">
              <img src={img.imagen} alt="" className="h-full w-full object-cover" />
            </div>
          ))}
        </div>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide opacity-50">{ETIQUETA_TIPO_PROPIEDAD[propiedad.tipo] ?? propiedad.tipo}</p>
              <h1 className="mt-1 text-2xl font-semibold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
                {propiedad.titulo}
              </h1>
              <p className="mt-1 text-sm opacity-60">{propiedad.ubicacion}</p>
            </div>
            <button
              type="button"
              onClick={() => onAlternarFavorito(propiedad.id)}
              aria-label="Guardar en favoritos"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${esFavorito(propiedad.id) ? 'border-red-200 text-red-500' : 'opacity-50'}`}
            >
              <Heart size={16} fill={esFavorito(propiedad.id) ? 'currentColor' : 'none'} />
            </button>
          </div>

          <p className="mt-6 text-2xl font-semibold">
            {simbolo} {Number(propiedad.precio).toLocaleString('es-DO')}
            {propiedad.operacion === 'ALQUILER' && <span className="text-sm font-normal opacity-50">/mes</span>}
          </p>

          <div className="mt-6 flex flex-wrap gap-6 border-y py-4 text-sm" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
            {propiedad.habitaciones != null && (
              <span className="flex items-center gap-2 opacity-70">
                <BedDouble size={16} /> {propiedad.habitaciones} habitaciones
              </span>
            )}
            {propiedad.banos != null && (
              <span className="flex items-center gap-2 opacity-70">
                <Bath size={16} /> {propiedad.banos} baños
              </span>
            )}
            {propiedad.parqueos != null && (
              <span className="flex items-center gap-2 opacity-70">
                <Car size={16} /> {propiedad.parqueos} parqueos
              </span>
            )}
            {propiedad.metrosConstruccion != null && (
              <span className="flex items-center gap-2 opacity-70">
                <Ruler size={16} /> {propiedad.metrosConstruccion} m²
              </span>
            )}
          </div>

          {propiedad.descripcion && <p className="mt-6 whitespace-pre-line text-sm leading-relaxed opacity-80">{propiedad.descripcion}</p>}

          {propiedad.amenidades.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2 text-xs opacity-60">
              {propiedad.amenidades.map((a) => (
                <span key={a} className="rounded-full border px-3 py-1" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)' }}>
                  {a}
                </span>
              ))}
            </div>
          )}

          {propiedad.operacion === 'VENTA' && <CalculadoraHipoteca precio={Number(propiedad.precio)} simbolo={simbolo} />}
        </div>

        <aside className="h-fit border-t pt-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
          {propiedad.agente ? (
            <>
              <p className="font-medium">{propiedad.agente.nombre}</p>
              <p className="text-xs opacity-50">Agente inmobiliario</p>
              {propiedad.agente.telefono ? (
                <a
                  href={`https://wa.me/${telefonoWhatsapp(propiedad.agente.telefono)}?text=${encodeURIComponent(mensajeWhatsappPropiedad(propiedad))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex items-center justify-center gap-2 rounded-sm border px-4 py-2.5 text-sm font-medium hover:bg-slate-50"
                  style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 20%, transparent)' }}
                >
                  <MessageCircle size={15} />
                  Escribir por WhatsApp
                </a>
              ) : (
                <p className="mt-4 text-xs opacity-40">Este agente no tiene teléfono cargado.</p>
              )}
            </>
          ) : (
            <p className="text-sm opacity-60">Consultanos por esta propiedad — todavía no tiene agente asignado.</p>
          )}
        </aside>
      </div>
    </main>
  );
}

export const moderna: PlantillaInmobiliaria = { Listado, Detalle };
