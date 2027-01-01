import { Link } from 'react-router-dom';
import { Heart, MessageCircle, Fuel, Gauge, Settings2 } from 'lucide-react';
import { ETIQUETA_COMBUSTIBLE_VEHICULO, ETIQUETA_TIPO_VEHICULO, ETIQUETA_TRANSMISION_VEHICULO } from '../../../types/vehiculos';
import { Paginacion } from '../../../components/molecules/Paginacion/Paginacion';
import { mensajeWhatsappVehiculo, precioFormateado, telefonoWhatsapp, MAX_COMPARAR } from './utilidades';
import type { PlantillaVehiculos, PropsDetalle, PropsListado } from './tipos';

/**
 * CONCESIONARIO PREMIUM — el primer vehículo (destacado si hay uno, el
 * más reciente si no) ocupa un hero grande; el resto en baja densidad.
 * Pensada para un solo dealer con pocas unidades de alto valor.
 */
function Listado({
  config,
  subdominio,
  vehiculos,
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
  const [destacado, ...resto] = vehiculos;

  return (
    <main className="mx-auto max-w-5xl px-6 py-14 pb-28">
      <div className="mb-10 flex items-end justify-between border-b pb-6" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
        <div>
          <p className="text-sm font-medium opacity-60">{config.nombre}</p>
          <h1 className="mt-1 text-3xl font-semibold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
            Inventario
          </h1>
        </div>
        <input
          type="text"
          value={filtros.busqueda}
          onChange={(e) => onFiltrosChange({ busqueda: e.target.value })}
          placeholder="Buscar…"
          className="w-48 bg-transparent py-2 text-sm placeholder:opacity-40 focus:outline-none"
          style={{ borderBottom: '1px solid color-mix(in srgb, var(--tienda-color-texto) 20%, transparent)' }}
        />
      </div>

      {isLoading && <p className="text-sm opacity-50">Cargando…</p>}
      {!isLoading && vehiculos.length === 0 && <p className="text-sm opacity-50">Sin vehículos que coincidan con la búsqueda.</p>}

      {destacado && (
        <Link to={`/vehiculos/${subdominio}/${destacado.id}`} className="group mb-14 grid gap-8 sm:grid-cols-2">
          <div className="aspect-[4/3] overflow-hidden rounded-sm" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 6%, transparent)' }}>
            {destacado.imagenes[0] && <img src={destacado.imagenes[0].imagen} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
          </div>
          <div className="flex flex-col justify-center">
            <p className="text-xs uppercase tracking-wide opacity-50">{ETIQUETA_TIPO_VEHICULO[destacado.tipo] ?? destacado.tipo}</p>
            <h2 className="mt-2 text-2xl font-semibold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
              {destacado.marca} {destacado.modelo} {destacado.anio}
            </h2>
            <p className="mt-3 text-xl" style={{ color: 'var(--tienda-color-acento)' }}>
              {precioFormateado(destacado)}
            </p>
            <div className="mt-4 flex gap-5 text-sm opacity-70">
              <span className="flex items-center gap-1.5">
                <Settings2 size={14} /> {ETIQUETA_TRANSMISION_VEHICULO[destacado.transmision] ?? destacado.transmision}
              </span>
              <span className="flex items-center gap-1.5">
                <Fuel size={14} /> {ETIQUETA_COMBUSTIBLE_VEHICULO[destacado.combustible] ?? destacado.combustible}
              </span>
              {destacado.kilometraje != null && (
                <span className="flex items-center gap-1.5">
                  <Gauge size={14} /> {destacado.kilometraje.toLocaleString('es-DO')} km
                </span>
              )}
            </div>
          </div>
        </Link>
      )}

      <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2">
        {resto.map((v) => (
          <article key={v.id} className="group">
            <Link to={`/vehiculos/${subdominio}/${v.id}`} className="block">
              <div className="relative aspect-[4/3] overflow-hidden rounded-sm" style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 6%, transparent)' }}>
                {v.imagenes[0] && <img src={v.imagenes[0].imagen} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onAlternarFavorito(v.id);
                  }}
                  aria-label="Guardar en favoritos"
                  className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 ${esFavorito(v.id) ? 'text-red-500' : 'text-slate-500'}`}
                >
                  <Heart size={15} fill={esFavorito(v.id) ? 'currentColor' : 'none'} />
                </button>
              </div>
              <div className="mt-4 flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-medium">
                    {v.marca} {v.modelo}
                  </p>
                  <p className="text-xs opacity-50">{v.anio}</p>
                </div>
                <p className="shrink-0 text-right text-sm font-semibold">{precioFormateado(v)}</p>
              </div>
            </Link>
            <label className="mt-3 flex items-center gap-2 text-xs opacity-50">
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
        <div className="mt-12">
          <Paginacion pagina={paginacion.pagina} tamanoPagina={paginacion.tamanoPagina} total={paginacion.total} onCambiarPagina={paginacion.onCambiarPagina} />
        </div>
      )}

      {seleccionComparar.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 px-6 py-3 backdrop-blur" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <p className="text-xs opacity-60">
              {seleccionComparar.length} de {MAX_COMPARAR} seleccionados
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

function Detalle({ subdominio, vehiculo, esFavorito, onAlternarFavorito }: PropsDetalle): JSX.Element {
  return (
    <main className="mx-auto max-w-5xl px-6 py-14">
      <Link to={`/vehiculos/${subdominio}`} className="text-xs uppercase tracking-wide opacity-50 hover:opacity-100">
        ‹ Inventario
      </Link>

      {vehiculo.imagenes[0] && (
        <div className="relative mt-5 aspect-[16/9] overflow-hidden rounded-sm">
          <img src={vehiculo.imagenes[0].imagen} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      {vehiculo.imagenes.length > 1 && (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {vehiculo.imagenes.slice(1, 5).map((img) => (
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
              <p className="text-xs uppercase tracking-wide opacity-50">{ETIQUETA_TIPO_VEHICULO[vehiculo.tipo] ?? vehiculo.tipo}</p>
              <h1 className="mt-1 text-2xl font-semibold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
                {vehiculo.marca} {vehiculo.modelo} {vehiculo.anio}
              </h1>
              <p className="mt-1 text-sm opacity-60">{vehiculo.ubicacion}</p>
            </div>
            <button
              type="button"
              onClick={() => onAlternarFavorito(vehiculo.id)}
              aria-label="Guardar en favoritos"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${esFavorito(vehiculo.id) ? 'border-red-200 text-red-500' : 'opacity-50'}`}
            >
              <Heart size={16} fill={esFavorito(vehiculo.id) ? 'currentColor' : 'none'} />
            </button>
          </div>

          <p className="mt-6 text-2xl font-semibold">{precioFormateado(vehiculo)}</p>

          <div className="mt-6 flex flex-wrap gap-6 border-y py-4 text-sm" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
            <span className="flex items-center gap-2 opacity-70">
              <Settings2 size={16} /> {ETIQUETA_TRANSMISION_VEHICULO[vehiculo.transmision] ?? vehiculo.transmision}
            </span>
            <span className="flex items-center gap-2 opacity-70">
              <Fuel size={16} /> {ETIQUETA_COMBUSTIBLE_VEHICULO[vehiculo.combustible] ?? vehiculo.combustible}
            </span>
            {vehiculo.kilometraje != null && (
              <span className="flex items-center gap-2 opacity-70">
                <Gauge size={16} /> {vehiculo.kilometraje.toLocaleString('es-DO')} km
              </span>
            )}
          </div>

          {vehiculo.descripcion && <p className="mt-6 whitespace-pre-line text-sm leading-relaxed opacity-80">{vehiculo.descripcion}</p>}

          {vehiculo.caracteristicas.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2 text-xs opacity-60">
              {vehiculo.caracteristicas.map((c) => (
                <span key={c} className="rounded-full border px-3 py-1" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)' }}>
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>

        <aside className="h-fit border-t pt-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 10%, transparent)' }}>
          {vehiculo.agente ? (
            <>
              <p className="font-medium">{vehiculo.agente.nombre}</p>
              <p className="text-xs opacity-50">Agente de ventas</p>
              {vehiculo.agente.telefono ? (
                <a
                  href={`https://wa.me/${telefonoWhatsapp(vehiculo.agente.telefono)}?text=${encodeURIComponent(mensajeWhatsappVehiculo(vehiculo))}`}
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
            <p className="text-sm opacity-60">Consultanos por este vehículo — todavía no tiene agente asignado.</p>
          )}
        </aside>
      </div>
    </main>
  );
}

export const concesionarioPremium: PlantillaVehiculos = { Listado, Detalle };
