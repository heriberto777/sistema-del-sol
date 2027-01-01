import { Link } from 'react-router-dom';
import { Heart, MessageCircle } from 'lucide-react';
import { ETIQUETA_COMBUSTIBLE_VEHICULO, ETIQUETA_CONDICION_VEHICULO, ETIQUETA_TIPO_VEHICULO, ETIQUETA_TRANSMISION_VEHICULO, TIPOS_VEHICULO } from '../../../types/vehiculos';
import { Paginacion } from '../../../components/molecules/Paginacion/Paginacion';
import { mensajeWhatsappVehiculo, precioFormateado, telefonoWhatsapp, MAX_COMPARAR } from './utilidades';
import type { PlantillaVehiculos, PropsDetalle, PropsListado } from './tipos';

/**
 * CLÁSICO LOTE — grid denso de tarjetas con filtros persistentes
 * (estilo supercarros.com). La más parecida a un portal/marketplace
 * clásico de vehículos.
 */
function Listado({
  config,
  subdominio,
  vehiculos,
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
          Encuentra tu próximo vehículo
        </h1>
        <p className="mt-2 opacity-90">{config.nombre}</p>

        <div className="mx-auto mt-8 flex max-w-3xl flex-wrap gap-2 rounded-2xl bg-white p-3 shadow-xl">
          <input
            type="text"
            value={filtros.busqueda}
            onChange={(e) => onFiltrosChange({ busqueda: e.target.value })}
            placeholder="Marca, modelo…"
            className="min-w-[160px] flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400"
          />
          <input
            type="text"
            value={filtros.marca}
            onChange={(e) => onFiltrosChange({ marca: e.target.value })}
            placeholder="Marca exacta…"
            className="min-w-[120px] rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400"
          />
          <select
            value={filtros.tipo}
            onChange={(e) => onFiltrosChange({ tipo: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700"
          >
            <option value="">Cualquier tipo</option>
            {TIPOS_VEHICULO.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_TIPO_VEHICULO[t]}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="mt-10">
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
              Vehículos disponibles
            </h2>
            {total != null && <p className="text-sm opacity-60">{total} disponible(s)</p>}
          </div>
        </div>

        {isLoading && <p className="text-sm opacity-60">Cargando…</p>}
        {!isLoading && vehiculos.length === 0 && (
          <p className="rounded-2xl border p-8 text-center text-sm opacity-60" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)' }}>
            Sin vehículos que coincidan con la búsqueda.
          </p>
        )}

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {vehiculos.map((v) => (
            <article
              key={v.id}
              className="group overflow-hidden rounded-2xl border shadow-sm transition-shadow hover:shadow-lg"
              style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}
            >
              <Link to={`/vehiculos/${subdominio}/${v.id}`} className="block">
                <div className="relative flex h-44 items-center justify-center text-4xl text-white/40" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-acento) 85%, black)' }}>
                  {v.imagenes[0] ? <img src={v.imagenes[0].imagen} alt="" className="h-full w-full object-cover" /> : '🚗'}
                  <span
                    className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold"
                    style={{ backgroundColor: 'rgba(255,255,255,.95)', color: 'var(--tienda-color-acento)' }}
                  >
                    {ETIQUETA_CONDICION_VEHICULO[v.condicion] ?? v.condicion}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      onAlternarFavorito(v.id);
                    }}
                    aria-label="Guardar en favoritos"
                    className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 ${esFavorito(v.id) ? 'text-red-500' : 'text-white'}`}
                  >
                    <Heart size={16} fill={esFavorito(v.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="p-4">
                  <p className="text-lg font-bold">{precioFormateado(v)}</p>
                  <p className="mt-0.5 truncate text-sm font-medium opacity-90">
                    {v.marca} {v.modelo} · {v.anio}
                  </p>
                  <p className="text-xs opacity-60">{v.ubicacion}</p>
                  <div className="mt-3 flex gap-3 text-xs opacity-70">
                    <span>{ETIQUETA_TRANSMISION_VEHICULO[v.transmision] ?? v.transmision}</span>
                    <span>{ETIQUETA_COMBUSTIBLE_VEHICULO[v.combustible] ?? v.combustible}</span>
                    {v.kilometraje != null && <span>{v.kilometraje.toLocaleString('es-DO')} km</span>}
                  </div>
                </div>
              </Link>
              <label
                className="flex items-center gap-2 border-t px-4 py-2.5 text-xs font-medium opacity-70"
                style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}
              >
                <input
                  type="checkbox"
                  checked={seleccionComparar.includes(v.id)}
                  disabled={!seleccionComparar.includes(v.id) && seleccionComparar.length >= MAX_COMPARAR}
                  onChange={() => onAlternarComparar(v.id)}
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
              {seleccionComparar.length} de {MAX_COMPARAR} vehículos seleccionados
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

function Detalle({ subdominio, vehiculo, esFavorito, onAlternarFavorito }: PropsDetalle): JSX.Element {
  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <Link to={`/vehiculos/${subdominio}`} className="text-sm opacity-80 hover:opacity-100" style={{ color: 'var(--tienda-color-acento)' }}>
        ‹ Volver al catálogo
      </Link>

      <div
        className="mt-4 rounded-3xl border p-6 shadow-sm sm:p-8"
        style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--tienda-color-acento)' }}>
              {ETIQUETA_TIPO_VEHICULO[vehiculo.tipo] ?? vehiculo.tipo} · Cód. {vehiculo.codigo}
            </p>
            <h1 className="text-2xl font-bold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
              {vehiculo.titulo}
            </h1>
            <p className="text-sm opacity-70">{vehiculo.ubicacion}</p>
          </div>
          <button
            type="button"
            onClick={() => onAlternarFavorito(vehiculo.id)}
            aria-label="Guardar en favoritos"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${esFavorito(vehiculo.id) ? 'border-red-200 bg-red-50 text-red-500' : 'opacity-60 hover:text-red-500'}`}
          >
            <Heart size={18} fill={esFavorito(vehiculo.id) ? 'currentColor' : 'none'} />
          </button>
        </div>

        {vehiculo.imagenes.length > 0 && (
          <div className="mt-5 grid grid-cols-4 gap-2 sm:h-72">
            {vehiculo.imagenes.slice(0, 5).map((img, i) => (
              <div key={img.id} className={`overflow-hidden rounded-xl bg-slate-100 ${i === 0 ? 'col-span-4 sm:col-span-2 sm:row-span-2' : 'col-span-2 sm:col-span-1'}`}>
                <img src={img.imagen} alt="" className="h-full w-full object-cover" />
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <p className="text-3xl font-bold">{precioFormateado(vehiculo)}</p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SpecTile valor={vehiculo.anio.toString()} etiqueta="Año" />
              <SpecTile valor={ETIQUETA_TRANSMISION_VEHICULO[vehiculo.transmision] ?? vehiculo.transmision} etiqueta="Transmisión" />
              <SpecTile valor={ETIQUETA_COMBUSTIBLE_VEHICULO[vehiculo.combustible] ?? vehiculo.combustible} etiqueta="Combustible" />
              {vehiculo.kilometraje != null && <SpecTile valor={`${vehiculo.kilometraje.toLocaleString('es-DO')} km`} etiqueta="Kilometraje" />}
            </div>

            {vehiculo.descripcion && (
              <>
                <h3 className="mt-6 font-semibold">Descripción</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed opacity-80">{vehiculo.descripcion}</p>
              </>
            )}

            {vehiculo.caracteristicas.length > 0 && (
              <>
                <h3 className="mt-6 font-semibold">Características</h3>
                <div className="mt-2 flex flex-wrap gap-2 text-sm opacity-80">
                  {vehiculo.caracteristicas.map((c) => (
                    <span key={c} className="rounded-full px-3 py-1" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 5%, transparent)' }}>
                      {c}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>

          <aside className="h-fit rounded-2xl border p-5" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 4%, transparent)' }}>
            {vehiculo.agente ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-white" style={{ backgroundColor: 'var(--tienda-color-acento)' }}>
                    {vehiculo.agente.nombre.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold">{vehiculo.agente.nombre}</p>
                    <p className="text-xs opacity-60">Agente de ventas</p>
                  </div>
                </div>
                {vehiculo.agente.telefono ? (
                  <a
                    href={`https://wa.me/${telefonoWhatsapp(vehiculo.agente.telefono)}?text=${encodeURIComponent(mensajeWhatsappVehiculo(vehiculo))}`}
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
              <p className="text-sm opacity-70">Consultanos por este vehículo — todavía no tiene agente asignado.</p>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}

function SpecTile({ valor, etiqueta }: { valor: string; etiqueta: string }) {
  return (
    <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 5%, transparent)' }}>
      <p className="text-lg font-bold">{valor}</p>
      <p className="text-xs opacity-60">{etiqueta}</p>
    </div>
  );
}

export const clasicoLote: PlantillaVehiculos = { Listado, Detalle };
