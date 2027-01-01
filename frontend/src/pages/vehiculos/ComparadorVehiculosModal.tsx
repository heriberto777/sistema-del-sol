import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { PaginaResultado } from '../../types/pagina-resultado';
import { ETIQUETA_COMBUSTIBLE_VEHICULO, ETIQUETA_CONDICION_VEHICULO, ETIQUETA_TRANSMISION_VEHICULO, VehiculoPublico } from '../../types/vehiculos';

const FILAS: { etiqueta: string; valor: (v: VehiculoPublico) => string }[] = [
  { etiqueta: 'Precio', valor: (v) => `${v.moneda === 'DOP' ? 'RD$' : 'US$'} ${Number(v.precio).toLocaleString('es-DO')}` },
  { etiqueta: 'Año', valor: (v) => v.anio.toString() },
  { etiqueta: 'Condición', valor: (v) => ETIQUETA_CONDICION_VEHICULO[v.condicion] ?? v.condicion },
  { etiqueta: 'Transmisión', valor: (v) => ETIQUETA_TRANSMISION_VEHICULO[v.transmision] ?? v.transmision },
  { etiqueta: 'Combustible', valor: (v) => ETIQUETA_COMBUSTIBLE_VEHICULO[v.combustible] ?? v.combustible },
  { etiqueta: 'Kilometraje', valor: (v) => (v.kilometraje != null ? `${v.kilometraje.toLocaleString('es-DO')} km` : '—') },
  { etiqueta: 'Ubicación', valor: (v) => v.ubicacion },
  { etiqueta: 'Características', valor: (v) => (v.caracteristicas.length ? v.caracteristicas.join(', ') : '—') },
];

export function ComparadorVehiculosModal({ subdominio, ids, onClose }: { subdominio: string; ids: string[]; onClose: () => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ['vehiculos-publica-comparador', subdominio, ids],
    queryFn: async () => (await apiClient.get<PaginaResultado<VehiculoPublico>>(`/vehiculos/${subdominio}`, { params: { ids: ids.join(','), tamanoPagina: 10 } })).data,
  });

  const vehiculos = data?.datos ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-4xl overflow-auto rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Comparar vehículos</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {isLoading && <p className="text-sm text-slate-400">Cargando…</p>}

        {!isLoading && vehiculos.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="w-40 py-2 pr-3 text-xs font-semibold uppercase text-slate-400"></th>
                  {vehiculos.map((v: VehiculoPublico) => (
                    <th key={v.id} className="min-w-[180px] px-3 py-2 align-top">
                      <div className="h-24 overflow-hidden rounded-lg bg-slate-700/90">
                        {v.imagenes[0] && <img src={v.imagenes[0].imagen} alt="" className="h-full w-full object-cover" />}
                      </div>
                      <p className="mt-2 font-semibold text-slate-900">{v.titulo}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FILAS.map((fila) => (
                  <tr key={fila.etiqueta} className="border-t border-slate-100">
                    <td className="py-2.5 pr-3 text-xs font-semibold uppercase text-slate-400">{fila.etiqueta}</td>
                    {vehiculos.map((v: VehiculoPublico) => (
                      <td key={v.id} className="px-3 py-2.5 text-slate-700">
                        {fila.valor(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
