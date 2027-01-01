import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../hooks/useAuth';
import { mensajeErrorApi } from '../lib/mensaje-error-api';
import { Button } from '../components/atoms/Button/Button';
import { Card } from '../components/atoms/Card/Card';
import { Badge } from '../components/atoms/Badge/Badge';
import { Select } from '../components/atoms/Select/Select';
import { ConfirmModal } from '../components/molecules/ConfirmModal/ConfirmModal';
import { SearchInput } from '../components/molecules/SearchInput/SearchInput';
import { Paginacion } from '../components/molecules/Paginacion/Paginacion';
import { EstadoVacio } from '../components/molecules/EstadoVacio/EstadoVacio';
import { RowActionsMenu } from '../components/molecules/RowActionsMenu/RowActionsMenu';
import { RequierePermiso } from '../components/organisms/RequierePermiso/RequierePermiso';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { PaginaResultado } from '../types/pagina-resultado';
import { ETIQUETA_ESTADO_VEHICULO, ETIQUETA_TIPO_VEHICULO, TIPOS_VEHICULO, Vehiculo } from '../types/vehiculos';

const TONO_ESTADO: Record<string, 'exito' | 'advertencia' | 'neutro'> = {
  ACTIVO: 'exito',
  RESERVADO: 'advertencia',
  PAUSADO: 'neutro',
  VENDIDO: 'neutro',
};

export function Vehiculos() {
  const { usuario, tienePermiso } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const busquedaDebounced = useDebouncedValue(busqueda);
  const [filtroTipo, setFiltroTipo] = useState('');
  const [vehiculoAEliminar, setVehiculoAEliminar] = useState<Vehiculo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const puedeEditar = tienePermiso('vehiculos.editar');
  const puedeEliminar = tienePermiso('vehiculos.eliminar');

  useEffect(() => setPagina(1), [busquedaDebounced, filtroTipo]);

  const { data, isLoading } = useQuery({
    queryKey: ['vehiculos', pagina, busquedaDebounced, filtroTipo],
    queryFn: async () =>
      (
        await apiClient.get<PaginaResultado<Vehiculo>>('/admin/vehiculos', {
          params: { pagina, busqueda: busquedaDebounced || undefined, tipo: filtroTipo || undefined },
        })
      ).data,
  });

  const eliminar = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/admin/vehiculos/${id}`),
    onSuccess: () => {
      setVehiculoAEliminar(null);
      queryClient.invalidateQueries({ queryKey: ['vehiculos'] });
    },
    onError: (err) => {
      setError(mensajeErrorApi(err, 'No se pudo eliminar el vehículo.'));
      setVehiculoAEliminar(null);
    },
  });

  const vehiculos = data?.datos ?? [];

  return (
    <RequierePermiso permiso="vehiculos.ver">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Vehículos</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{data ? `${data.total} vehículo(s) registrados` : 'Catálogo de venta de vehículos.'}</p>
          </div>
          <div className="flex items-center gap-2">
            {usuario?.tenant?.subdominio && (
              <Link
                to={`/vehiculos/${usuario.tenant.subdominio}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <ExternalLink size={14} />
                Ver catálogo público
              </Link>
            )}
            <RequierePermiso permiso="vehiculos.crear">
              <Button onClick={() => navigate('/vehiculos-admin/nuevo')}>+ Nuevo vehículo</Button>
            </RequierePermiso>
          </div>
        </div>

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <Card sinPadding>
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
            <SearchInput value={busqueda} onChange={setBusqueda} placeholder="Buscar por título, marca, modelo o código…" />
            <Select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="!w-auto">
              <option value="">Todos los tipos</option>
              {TIPOS_VEHICULO.map((t) => (
                <option key={t} value={t}>
                  {ETIQUETA_TIPO_VEHICULO[t]}
                </option>
              ))}
            </Select>
          </div>

          {isLoading && <p className="p-5 text-sm text-slate-500 dark:text-slate-400">Cargando…</p>}
          {!isLoading && vehiculos.length === 0 && (
            <div className="p-5">
              <EstadoVacio titulo="Sin vehículos todavía" descripcion="Creá el primero para empezar a publicar tu catálogo." />
            </div>
          )}
          {vehiculos.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">Vehículo</th>
                    <th className="px-5 py-3 font-medium">Año</th>
                    <th className="px-5 py-3 font-medium">Precio</th>
                    <th className="px-5 py-3 font-medium">Ubicación</th>
                    <th className="px-5 py-3 font-medium">Agente</th>
                    <th className="px-5 py-3 font-medium">Estado</th>
                    <th className="px-5 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {vehiculos.map((v: Vehiculo) => (
                    <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          {v.imagenes[0] ? (
                            <img src={v.imagenes[0].imagen} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover" />
                          ) : (
                            <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs text-slate-400 dark:bg-slate-800">—</div>
                          )}
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">{v.titulo}</p>
                            <p className="text-xs text-slate-400">Cód. {v.codigo}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{v.anio}</td>
                      <td className="px-5 py-3 font-medium tabular-nums">
                        {v.moneda === 'DOP' ? 'RD$' : 'US$'} {Number(v.precio).toLocaleString('es-DO')}
                      </td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{v.ubicacion}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{v.agente?.nombre ?? '—'}</td>
                      <td className="px-5 py-3">
                        <Badge tono={TONO_ESTADO[v.estado] ?? 'neutro'}>{ETIQUETA_ESTADO_VEHICULO[v.estado] ?? v.estado}</Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <RowActionsMenu
                          acciones={[
                            { etiqueta: 'Ver detalle', onClick: () => navigate(`/vehiculos-admin/${v.id}`) },
                            ...(puedeEditar ? [{ etiqueta: 'Editar', onClick: () => navigate(`/vehiculos-admin/${v.id}`) }] : []),
                            ...(puedeEliminar ? [{ etiqueta: 'Eliminar', tono: 'peligro' as const, onClick: () => setVehiculoAEliminar(v) }] : []),
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && (
            <div className="border-t border-slate-100 p-4 dark:border-slate-800">
              <Paginacion pagina={data.pagina} tamanoPagina={data.tamanoPagina} total={data.total} onCambiarPagina={setPagina} />
            </div>
          )}
        </Card>

        {vehiculoAEliminar && (
          <ConfirmModal
            titulo="¿Eliminar este vehículo?"
            descripcion={
              <>
                Se eliminará <b>{vehiculoAEliminar.titulo}</b> del catálogo.
              </>
            }
            confirmando={eliminar.isPending}
            onConfirmar={() => eliminar.mutate(vehiculoAEliminar.id)}
            onCancelar={() => setVehiculoAEliminar(null)}
          />
        )}
      </div>
    </RequierePermiso>
  );
}
