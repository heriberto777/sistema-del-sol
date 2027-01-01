import { Link } from 'react-router-dom';
import { Heart, MessageCircle } from 'lucide-react';
import { ETIQUETA_TIPO_PROPIEDAD } from '../../../types/inmobiliaria';
import { Paginacion } from '../../../components/molecules/Paginacion/Paginacion';
import { mensajeWhatsappPropiedad, precioFormateado, telefonoWhatsapp, MAX_COMPARAR } from './utilidades';
import type { PlantillaInmobiliaria, PropsDetalle, PropsListado } from './tipos';

/**
 * LUJO REVISTA — vitrina editorial, sin "motor de búsqueda" prominente:
 * menos filtros, fotos grandes, texto descriptivo largo. Pensada para
 * desarrollos/preventas (conecta naturalmente con `proyectoPreventaId`,
 * que hoy no tiene ninguna vitrina propia) y propiedades de alto valor.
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
    <main className="mx-auto max-w-5xl px-6 py-16 pb-28">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.3em] opacity-50">{config.nombre}</p>
        <h1 className="mt-3 text-4xl font-medium" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
          Colección de propiedades
        </h1>
        <input
          type="text"
          value={filtros.busqueda}
          onChange={(e) => onFiltrosChange({ busqueda: e.target.value })}
          placeholder="Buscar por ubicación…"
          className="mx-auto mt-6 block w-full max-w-sm bg-transparent text-center text-sm placeholder:opacity-40 focus:outline-none"
          style={{ borderBottom: '1px solid color-mix(in srgb, var(--tienda-color-texto) 25%, transparent)' }}
        />
        {total != null && <p className="mt-3 text-xs uppercase tracking-wide opacity-40">{total} disponibles</p>}
      </div>

      {isLoading && <p className="mt-12 text-center text-sm opacity-50">Cargando…</p>}
      {!isLoading && propiedades.length === 0 && <p className="mt-12 text-center text-sm opacity-50">Sin propiedades que coincidan con la búsqueda.</p>}

      <div className="mt-16 space-y-16">
        {propiedades.map((p, i) => (
          <article key={p.id} className={`grid items-center gap-8 ${i % 2 === 1 ? 'sm:grid-cols-[1fr_1.1fr]' : 'sm:grid-cols-[1.1fr_1fr]'}`}>
            <Link
              to={`/inmobiliaria/${subdominio}/${p.id}`}
              className={`block aspect-[4/3] overflow-hidden ${i % 2 === 1 ? 'sm:order-2' : ''}`}
              style={{ backgroundColor: 'color-mix(in srgb, var(--tienda-color-texto) 8%, transparent)' }}
            >
              {p.imagenes[0] && <img src={p.imagenes[0].imagen} alt="" className="h-full w-full object-cover" />}
            </Link>
            <div>
              <p className="text-xs uppercase tracking-wide opacity-50">{ETIQUETA_TIPO_PROPIEDAD[p.tipo] ?? p.tipo}</p>
              <Link to={`/inmobiliaria/${subdominio}/${p.id}`}>
                <h2 className="mt-2 text-2xl font-medium hover:opacity-80" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
                  {p.titulo}
                </h2>
              </Link>
              <p className="mt-1 text-sm opacity-60">{p.ubicacion}</p>
              <p className="mt-4 text-xl" style={{ color: 'var(--tienda-color-acento)' }}>
                {precioFormateado(p)}
              </p>
              <div className="mt-4 flex gap-5 text-xs opacity-60">
                {p.habitaciones != null && <span>{p.habitaciones} hab.</span>}
                {p.banos != null && <span>{p.banos} baños</span>}
                {p.metrosConstruccion != null && <span>{p.metrosConstruccion} m²</span>}
              </div>
              <div className="mt-4 flex items-center gap-4 text-xs">
                <button type="button" onClick={() => onAlternarFavorito(p.id)} className="flex items-center gap-1.5 opacity-70 hover:opacity-100">
                  <Heart size={13} fill={esFavorito(p.id) ? 'currentColor' : 'none'} className={esFavorito(p.id) ? 'text-red-400' : ''} />
                  Favorito
                </button>
                <label className="flex items-center gap-1.5 opacity-70">
                  <input
                    type="checkbox"
                    checked={seleccionComparar.includes(p.id)}
                    disabled={!seleccionComparar.includes(p.id) && seleccionComparar.length >= MAX_COMPARAR}
                    onChange={() => onAlternarComparar(p.id)}
                  />
                  Comparar
                </label>
              </div>
            </div>
          </article>
        ))}
      </div>

      {paginacion && (
        <div className="mt-16">
          <Paginacion pagina={paginacion.pagina} tamanoPagina={paginacion.tamanoPagina} total={paginacion.total} onCambiarPagina={paginacion.onCambiarPagina} />
        </div>
      )}

      {seleccionComparar.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t px-6 py-3" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)', backgroundColor: 'var(--tienda-color-superficie)' }}>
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
                className="text-xs font-semibold uppercase tracking-wide disabled:opacity-40"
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
    <main className="mx-auto max-w-4xl px-6 py-16">
      <Link to={`/inmobiliaria/${subdominio}`} className="text-xs uppercase tracking-widest opacity-50 hover:opacity-100">
        ‹ Colección
      </Link>

      {propiedad.imagenes[0] && (
        <div className="relative mt-6 aspect-[16/10] overflow-hidden">
          <img src={propiedad.imagenes[0].imagen} alt="" className="h-full w-full object-cover" />
        </div>
      )}

      <div className="mt-10 text-center">
        <p className="text-xs uppercase tracking-[0.3em] opacity-50">{ETIQUETA_TIPO_PROPIEDAD[propiedad.tipo] ?? propiedad.tipo}</p>
        <h1 className="mt-3 text-3xl font-medium" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
          {propiedad.titulo}
        </h1>
        <p className="mt-2 text-sm opacity-60">{propiedad.ubicacion}</p>
        <p className="mt-6 text-2xl" style={{ color: 'var(--tienda-color-acento)' }}>
          {simbolo} {Number(propiedad.precio).toLocaleString('es-DO')}
          {propiedad.operacion === 'ALQUILER' && <span className="text-sm opacity-60">/mes</span>}
        </p>
        <button
          type="button"
          onClick={() => onAlternarFavorito(propiedad.id)}
          className="mt-4 inline-flex items-center gap-1.5 text-xs uppercase tracking-wide opacity-70 hover:opacity-100"
        >
          <Heart size={13} fill={esFavorito(propiedad.id) ? 'currentColor' : 'none'} className={esFavorito(propiedad.id) ? 'text-red-400' : ''} />
          {esFavorito(propiedad.id) ? 'En favoritos' : 'Guardar en favoritos'}
        </button>
      </div>

      {propiedad.imagenes.length > 1 && (
        <div className="mt-10 grid grid-cols-3 gap-3">
          {propiedad.imagenes.slice(1, 4).map((img) => (
            <div key={img.id} className="aspect-square overflow-hidden">
              <img src={img.imagen} alt="" className="h-full w-full object-cover" />
            </div>
          ))}
        </div>
      )}

      <div className="mx-auto mt-12 flex max-w-md justify-center gap-10 border-y py-5 text-sm" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 15%, transparent)' }}>
        {propiedad.habitaciones != null && (
          <div className="text-center">
            <p className="text-lg">{propiedad.habitaciones}</p>
            <p className="text-xs opacity-50">Habitaciones</p>
          </div>
        )}
        {propiedad.banos != null && (
          <div className="text-center">
            <p className="text-lg">{propiedad.banos}</p>
            <p className="text-xs opacity-50">Baños</p>
          </div>
        )}
        {propiedad.metrosConstruccion != null && (
          <div className="text-center">
            <p className="text-lg">{propiedad.metrosConstruccion} m²</p>
            <p className="text-xs opacity-50">Construcción</p>
          </div>
        )}
      </div>

      {propiedad.descripcion && <p className="mx-auto mt-10 max-w-xl whitespace-pre-line text-center text-sm leading-relaxed opacity-80">{propiedad.descripcion}</p>}

      {propiedad.amenidades.length > 0 && (
        <div className="mt-8 flex flex-wrap justify-center gap-2 text-xs uppercase tracking-wide opacity-60">
          {propiedad.amenidades.map((a) => (
            <span key={a}>· {a} ·</span>
          ))}
        </div>
      )}

      <div className="mx-auto mt-12 max-w-xs text-center">
        {propiedad.agente?.telefono ? (
          <a
            href={`https://wa.me/${telefonoWhatsapp(propiedad.agente.telefono)}?text=${encodeURIComponent(mensajeWhatsappPropiedad(propiedad))}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 border px-6 py-3 text-xs font-semibold uppercase tracking-widest hover:opacity-80"
            style={{ borderColor: 'var(--tienda-color-acento)', color: 'var(--tienda-color-acento)' }}
          >
            <MessageCircle size={14} />
            Consultar por WhatsApp
          </a>
        ) : (
          <p className="text-sm opacity-60">Consultanos por esta propiedad.</p>
        )}
      </div>
    </main>
  );
}

export const lujo: PlantillaInmobiliaria = { Listado, Detalle };
