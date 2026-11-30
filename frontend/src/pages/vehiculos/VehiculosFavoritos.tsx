import { Link, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { PaginaResultado } from '../../types/pagina-resultado';
import { VehiculoPublico } from '../../types/vehiculos';
import { ContextoVehiculosPublica } from './VehiculosPublicaLayout';
import { useFavoritosVehiculos } from './useFavoritosVehiculos';

function precioFormateado(v: VehiculoPublico) {
  const simbolo = v.moneda === 'DOP' ? 'RD$' : 'US$';
  return `${simbolo} ${Number(v.precio).toLocaleString('es-DO')}`;
}

export function VehiculosFavoritos() {
  const { subdominio } = useOutletContext<ContextoVehiculosPublica>();
  const { favoritos, alternar } = useFavoritosVehiculos(subdominio);

  const { data, isLoading } = useQuery({
    queryKey: ['vehiculos-publica-favoritos', subdominio, favoritos],
    queryFn: async () => (await apiClient.get<PaginaResultado<VehiculoPublico>>(`/vehiculos/${subdominio}`, { params: { ids: favoritos.join(','), tamanoPagina: 50 } })).data,
    enabled: favoritos.length > 0,
  });

  const vehiculos = data?.datos ?? [];

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-2xl font-bold text-slate-900">Tus favoritos</h1>
      <p className="mt-1 text-sm text-slate-400">Guardados en este navegador — no se comparten entre dispositivos.</p>

      {favoritos.length === 0 && (
        <p className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
          Todavía no guardaste ningún vehículo. Tocá el corazón en cualquier ficha para agregarlo acá.
        </p>
      )}

      {isLoading && <p className="mt-8 text-sm text-slate-400">Cargando…</p>}

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {vehiculos.map((v: VehiculoPublico) => (
          <div key={v.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <Link to={`/vehiculos/${subdominio}/${v.id}`} className="block">
              <div className="relative flex h-44 items-center justify-center bg-slate-700/90 text-4xl text-white/40">
                {v.imagenes[0] ? <img src={v.imagenes[0].imagen} alt="" className="h-full w-full object-cover" /> : '🚗'}
              </div>
              <div className="p-4">
                <p className="text-lg font-bold text-slate-900">{precioFormateado(v)}</p>
                <p className="mt-0.5 truncate text-sm font-medium text-slate-700">{v.titulo}</p>
                <p className="text-xs text-slate-400">
                  {v.anio} · {v.ubicacion}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => alternar(v.id)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 py-2 text-sm font-medium text-red-500 hover:bg-red-50"
            >
              <Heart size={14} fill="currentColor" />
              Quitar de favoritos
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
