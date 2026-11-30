import { Link } from 'react-router-dom';
import { Heart, MessageCircle } from 'lucide-react';
import { ETIQUETA_OPERACION_PROPIEDAD, ETIQUETA_TIPO_PROPIEDAD, OPERACIONES_PROPIEDAD, TIPOS_PROPIEDAD } from '../../../types/inmobiliaria';
import { Paginacion } from '../../../components/molecules/Paginacion/Paginacion';
import { AlertaBusquedaForm } from '../AlertaBusquedaForm';
import { CalculadoraHipoteca } from '../CalculadoraHipoteca';
import { mensajeWhatsappPropiedad, precioFormateado, telefonoWhatsapp, MAX_COMPARAR } from './utilidades';
import type { PlantillaInmobiliaria, PropsDetalle, PropsListado } from './tipos';

/**
 * CLÁSICA PORTAL — grid denso de tarjetas con filtros persistentes y
 * buscador prominente (estilo supercasas.com/supercarros.com). La más
 * parecida al diseño original de Inmobiliaria, ahora themeable.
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
    <main className="mx-auto max-w-6xl px-5 py-10 pb-24">
      <header
        className="rounded-3xl px-6 py-14 text-center text-white sm:py-20"
        style={{ background: `linear-gradient(135deg, var(--tienda-color-acento), color-mix(in srgb, var(--tienda-color-acento) 60%, black))` }}
      >
        <h1 className="text-2xl font-bold sm:text-3xl" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
          Encuentra tu próxima propiedad
        </h1>
        <p className="mt-2 opacity-90">{config.nombre}</p>

        <div className="mx-auto mt-8 flex max-w-3xl flex-wrap gap-2 rounded-2xl bg-white p-3 shadow-xl">
          <select
            value={filtros.operacion}
            onChange={(e) => onFiltrosChange({ operacion: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700"
          >
            <option value="">Comprar o alquilar</option>
            {OPERACIONES_PROPIEDAD.map((o) => (
              <option key={o} value={o}>
                {ETIQUETA_OPERACION_PROPIEDAD[o]}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={filtros.busqueda}
            onChange={(e) => onFiltrosChange({ busqueda: e.target.value })}
            placeholder="Ciudad, sector…"
            className="min-w-[160px] flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400"
          />
          <select
            value={filtros.tipo}
            onChange={(e) => onFiltrosChange({ tipo: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700"
          >
            <option value="">Cualquier tipo</option>
            {TIPOS_PROPIEDAD.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_TIPO_PROPIEDAD[t]}
              </option>
            ))}
          </select>
        </div>

        <AlertaBusquedaForm subdominio={subdominio} operacion={filtros.operacion} tipo={filtros.tipo} ubicacion={filtros.busqueda} />
      </header>

      <div className="mt-10">
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
              Propiedades disponibles
            </h2>
            {total != null && <p className="text-sm opacity-60">{total} disponible(s)</p>}
          </div>
        </div>

        {isLoading && <p className="text-sm opacity-60">Cargando…</p>}
        {!isLoading && propiedades.length === 0 && (
          <p className="rounded-2xl border p-8 text-center text-sm opacity-60" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)' }}>
            Sin propiedades que coincidan con la búsqueda.
          </p>
        )}

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {propiedades.map((p) => (
            <article
              key={p.id}
              className="group overflow-hidden rounded-2xl border shadow-sm transition-shadow hover:shadow-lg"
              style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}
            >
              <Link to={`/inmobiliaria/${subdominio}/${p.id}`} className="block">
                <div className="relative flex h-44 items-center justify-center text-4xl text-white/40" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-acento) 85%, black)' }}>
                  {p.imagenes[0] ? <img src={p.imagenes[0].imagen} alt="" className="h-full w-full object-cover" /> : '🏠'}
                  <span
                    className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold"
                    style={p.operacion === 'ALQUILER' ? { backgroundColor: '#f59e0b', color: 'white' } : { backgroundColor: 'rgba(255,255,255,.95)', color: 'var(--tienda-color-acento)' }}
                  >
                    {ETIQUETA_OPERACION_PROPIEDAD[p.operacion] ?? p.operacion}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      onAlternarFavorito(p.id);
                    }}
                    aria-label="Guardar en favoritos"
                    className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 ${esFavorito(p.id) ? 'text-red-500' : 'text-white'}`}
                  >
                    <Heart size={16} fill={esFavorito(p.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="p-4">
                  <p className="text-lg font-bold">{precioFormateado(p)}</p>
                  <p className="mt-0.5 truncate text-sm font-medium opacity-90">{p.titulo}</p>
                  <p className="text-xs opacity-60">{p.ubicacion}</p>
                  <div className="mt-3 flex gap-3 text-xs opacity-70">
                    {p.habitaciones != null && <span>🛏 {p.habitaciones} hab</span>}
                    {p.banos != null && <span>🛁 {p.banos} baños</span>}
                    {p.metrosConstruccion != null && <span>📐 {p.metrosConstruccion} m²</span>}
                  </div>
                </div>
              </Link>
              <label
                className="flex items-center gap-2 border-t px-4 py-2.5 text-xs font-medium opacity-70"
                style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}
              >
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
          <div className="mt-6">
            <Paginacion pagina={paginacion.pagina} tamanoPagina={paginacion.tamanoPagina} total={paginacion.total} onCambiarPagina={paginacion.onCambiarPagina} />
          </div>
        )}
      </div>

      {seleccionComparar.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t px-5 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.12)]"
          style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between">
            <p className="text-sm opacity-70">
              {seleccionComparar.length} de {MAX_COMPARAR} propiedades seleccionadas
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={onLimpiarComparar} className="text-sm opacity-60 hover:opacity-100">
                Limpiar
              </button>
              <button
                type="button"
                disabled={seleccionComparar.length < 2}
                onClick={onAbrirComparador}
                className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--tienda-color-acento)' }}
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
    <main className="mx-auto max-w-6xl px-5 py-10">
      <Link to={`/inmobiliaria/${subdominio}`} className="text-sm opacity-80 hover:opacity-100" style={{ color: 'var(--tienda-color-acento)' }}>
        ‹ Volver al catálogo
      </Link>

      <div
        className="mt-4 rounded-3xl border p-6 shadow-sm sm:p-8"
        style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--tienda-color-acento)' }}>
              {ETIQUETA_TIPO_PROPIEDAD[propiedad.tipo] ?? propiedad.tipo} · Cód. {propiedad.codigo}
            </p>
            <h1 className="text-2xl font-bold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
              {propiedad.titulo}
            </h1>
            <p className="text-sm opacity-70">{propiedad.ubicacion}</p>
          </div>
          <button
            type="button"
            onClick={() => onAlternarFavorito(propiedad.id)}
            aria-label="Guardar en favoritos"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${esFavorito(propiedad.id) ? 'border-red-200 bg-red-50 text-red-500' : 'opacity-60 hover:text-red-500'}`}
          >
            <Heart size={18} fill={esFavorito(propiedad.id) ? 'currentColor' : 'none'} />
          </button>
        </div>

        {propiedad.imagenes.length > 0 && (
          <div className="mt-5 grid grid-cols-4 gap-2 sm:h-72">
            {propiedad.imagenes.slice(0, 5).map((img, i) => (
              <div key={img.id} className={`overflow-hidden rounded-xl bg-slate-100 ${i === 0 ? 'col-span-4 sm:col-span-2 sm:row-span-2' : 'col-span-2 sm:col-span-1'}`}>
                <img src={img.imagen} alt="" className="h-full w-full object-cover" />
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <p className="text-3xl font-bold">
              {simbolo} {Number(propiedad.precio).toLocaleString('es-DO')}
              {propiedad.operacion === 'ALQUILER' && <span className="text-base font-normal opacity-60">/mes</span>}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {propiedad.habitaciones != null && (
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 5%, transparent)' }}>
                  <p className="text-lg font-bold">{propiedad.habitaciones}</p>
                  <p className="text-xs opacity-60">Habitaciones</p>
                </div>
              )}
              {propiedad.banos != null && (
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 5%, transparent)' }}>
                  <p className="text-lg font-bold">{propiedad.banos}</p>
                  <p className="text-xs opacity-60">Baños</p>
                </div>
              )}
              {propiedad.parqueos != null && (
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 5%, transparent)' }}>
                  <p className="text-lg font-bold">{propiedad.parqueos}</p>
                  <p className="text-xs opacity-60">Parqueos</p>
                </div>
              )}
              {propiedad.metrosConstruccion != null && (
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 5%, transparent)' }}>
                  <p className="text-lg font-bold">{propiedad.metrosConstruccion} m²</p>
                  <p className="text-xs opacity-60">Construcción</p>
                </div>
              )}
            </div>

            {propiedad.descripcion && (
              <>
                <h3 className="mt-6 font-semibold">Descripción</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed opacity-80">{propiedad.descripcion}</p>
              </>
            )}

            {propiedad.amenidades.length > 0 && (
              <>
                <h3 className="mt-6 font-semibold">Amenidades</h3>
                <div className="mt-2 flex flex-wrap gap-2 text-sm opacity-80">
                  {propiedad.amenidades.map((a) => (
                    <span key={a} className="rounded-full px-3 py-1" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 5%, transparent)' }}>
                      {a}
                    </span>
                  ))}
                </div>
              </>
            )}

            {propiedad.operacion === 'VENTA' && <CalculadoraHipoteca precio={Number(propiedad.precio)} simbolo={simbolo} />}
          </div>

          <aside className="h-fit rounded-2xl border p-5" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 4%, transparent)' }}>
            {propiedad.agente ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-white" style={{ backgroundColor: 'var(--tienda-color-acento)' }}>
                    {propiedad.agente.nombre.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold">{propiedad.agente.nombre}</p>
                    <p className="text-xs opacity-60">Agente inmobiliario</p>
                  </div>
                </div>
                {propiedad.agente.telefono ? (
                  <a
                    href={`https://wa.me/${telefonoWhatsapp(propiedad.agente.telefono)}?text=${encodeURIComponent(mensajeWhatsappPropiedad(propiedad))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                  >
                    <MessageCircle size={16} />
                    Escribir por WhatsApp
                  </a>
                ) : (
                  <p className="mt-4 text-xs opacity-50">Este agente no tiene teléfono cargado.</p>
                )}
              </>
            ) : (
              <p className="text-sm opacity-70">Consultanos por esta propiedad — todavía no tiene agente asignado.</p>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}

export const clasica: PlantillaInmobiliaria = { Listado, Detalle };
