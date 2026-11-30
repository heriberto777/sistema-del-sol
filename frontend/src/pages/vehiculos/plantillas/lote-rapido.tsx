import { Link } from 'react-router-dom';
import { Heart, MessageCircle } from 'lucide-react';
import { Paginacion } from '../../../components/molecules/Paginacion/Paginacion';
import { mensajeWhatsappVehiculo, precioFormateado, telefonoWhatsapp, MAX_COMPARAR } from './utilidades';
import type { PlantillaVehiculos, PropsDetalle, PropsListado } from './tipos';

/**
 * LOTE RÁPIDO — tarjetas tipo "flyer" con WhatsApp directo en cada una
 * (sin necesidad de entrar al detalle para consultar), poco texto, sin
 * buscador/filtros pesados. Pensada para volumen de usados económicos.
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
    <main className="mx-auto max-w-6xl px-5 py-8 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
            {config.nombre}
          </h1>
          {total != null && <p className="text-xs opacity-60">{total} vehículo(s) en lote</p>}
        </div>
        <input
          type="text"
          value={filtros.busqueda}
          onChange={(e) => onFiltrosChange({ busqueda: e.target.value })}
          placeholder="Buscar…"
          className="ml-auto rounded-lg border px-3 py-2 text-sm"
          style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}
        />
      </div>

      {isLoading && <p className="mt-6 text-sm opacity-60">Cargando…</p>}
      {!isLoading && vehiculos.length === 0 && <p className="mt-6 text-sm opacity-60">Sin vehículos que coincidan con la búsqueda.</p>}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {vehiculos.map((v) => (
          <article
            key={v.id}
            className="overflow-hidden rounded-xl border shadow-sm"
            style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}
          >
            <Link to={`/vehiculos/${subdominio}/${v.id}`} className="relative block h-36">
              {v.imagenes[0] ? (
                <img src={v.imagenes[0].imagen} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-3xl" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-acento) 15%, transparent)' }}>
                  🚗
                </div>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onAlternarFavorito(v.id);
                }}
                aria-label="Guardar en favoritos"
                className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 ${esFavorito(v.id) ? 'text-red-500' : 'text-slate-500'}`}
              >
                <Heart size={14} fill={esFavorito(v.id) ? 'currentColor' : 'none'} />
              </button>
            </Link>
            <div className="p-3">
              <p className="truncate text-sm font-bold" style={{ color: 'var(--tienda-color-acento)' }}>
                {precioFormateado(v)}
              </p>
              <Link to={`/vehiculos/${subdominio}/${v.id}`}>
                <p className="truncate text-sm font-medium hover:underline">
                  {v.marca} {v.modelo} {v.anio}
                </p>
              </Link>
              <p className="truncate text-xs opacity-60">{v.ubicacion}</p>

              <div className="mt-3 flex items-center gap-2">
                {v.agente?.telefono ? (
                  <a
                    href={`https://wa.me/${telefonoWhatsapp(v.agente.telefono)}?text=${encodeURIComponent(mensajeWhatsappVehiculo(v))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle size={13} />
                    WhatsApp
                  </a>
                ) : (
                  <span className="flex-1 text-center text-xs opacity-40">Sin contacto</span>
                )}
                <label className="flex shrink-0 items-center gap-1 text-[11px] opacity-60">
                  <input
                    type="checkbox"
                    checked={seleccionComparar.includes(v.id)}
                    disabled={!seleccionComparar.includes(v.id) && seleccionComparar.length >= MAX_COMPARAR}
                    onChange={() => onAlternarComparar(v.id)}
                  />
                  Comparar
                </label>
              </div>
            </div>
          </article>
        ))}
      </div>

      {paginacion && (
        <div className="mt-8">
          <Paginacion pagina={paginacion.pagina} tamanoPagina={paginacion.tamanoPagina} total={paginacion.total} onCambiarPagina={paginacion.onCambiarPagina} />
        </div>
      )}

      {seleccionComparar.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t px-5 py-3" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}>
          <div className="mx-auto flex max-w-6xl items-center justify-between">
            <p className="text-xs opacity-60">
              {seleccionComparar.length} de {MAX_COMPARAR} seleccionados
            </p>
            <div className="flex gap-3">
              <button type="button" onClick={onLimpiarComparar} className="text-xs opacity-50 hover:opacity-100">
                Limpiar
              </button>
              <button
                type="button"
                disabled={seleccionComparar.length < 2}
                onClick={onAbrirComparador}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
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
    <main className="mx-auto max-w-2xl px-5 py-8">
      <Link to={`/vehiculos/${subdominio}`} className="text-sm opacity-70 hover:opacity-100">
        ‹ Volver al lote
      </Link>

      <div className="mt-4 overflow-hidden rounded-xl border" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)' }}>
        {vehiculo.imagenes[0] && <img src={vehiculo.imagenes[0].imagen} alt="" className="h-56 w-full object-cover" />}
        <div className="p-4" style={{ backgroundColor: 'var(--tienda-color-superficie)' }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xl font-bold" style={{ color: 'var(--tienda-color-acento)' }}>
                {precioFormateado(vehiculo)}
              </p>
              <p className="text-base font-medium">
                {vehiculo.marca} {vehiculo.modelo} {vehiculo.anio}
              </p>
              <p className="text-xs opacity-60">{vehiculo.ubicacion}</p>
            </div>
            <button
              type="button"
              onClick={() => onAlternarFavorito(vehiculo.id)}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${esFavorito(vehiculo.id) ? 'border-red-200 text-red-500' : 'opacity-50'}`}
            >
              <Heart size={16} fill={esFavorito(vehiculo.id) ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2 text-xs opacity-70">
            <span>{vehiculo.condicion === 'NUEVO' ? 'Nuevo' : 'Usado'}</span>
            {vehiculo.kilometraje != null && <span>· {vehiculo.kilometraje.toLocaleString('es-DO')} km</span>}
            <span>· {vehiculo.transmision === 'AUTOMATICA' ? 'Automática' : 'Manual'}</span>
          </div>

          {vehiculo.descripcion && <p className="mt-3 whitespace-pre-line text-sm opacity-80">{vehiculo.descripcion}</p>}

          {vehiculo.agente?.telefono ? (
            <a
              href={`https://wa.me/${telefonoWhatsapp(vehiculo.agente.telefono)}?text=${encodeURIComponent(mensajeWhatsappVehiculo(vehiculo))}`}
              target="_blank"
              rel="noreferrer"
              className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle size={16} />
              Escribir por WhatsApp
            </a>
          ) : (
            <p className="mt-4 text-center text-xs opacity-40">Sin contacto cargado.</p>
          )}
        </div>
      </div>
    </main>
  );
}

export const loteRapido: PlantillaVehiculos = { Listado, Detalle };
