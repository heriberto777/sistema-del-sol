import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { platformApiClient } from '../lib/platform-api-client';
import { Button } from '../components/atoms/Button/Button';
import { Badge } from '../components/atoms/Badge/Badge';
import { Card } from '../components/atoms/Card/Card';
import { Modal } from '../components/molecules/Modal/Modal';
import { SearchInput } from '../components/molecules/SearchInput/SearchInput';
import { Paginacion } from '../components/molecules/Paginacion/Paginacion';
import { CopiarProyectoTenantModal } from '../components/organisms/CopiarProyectoTenantModal/CopiarProyectoTenantModal';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { PaginaResultado } from '../types/pagina-resultado';

type EstadoProyectoPlataforma = 'PLANIFICADO' | 'EN_CURSO' | 'PAUSADO' | 'TERMINADO' | 'CANCELADO';

const TONO_ESTADO: Record<EstadoProyectoPlataforma, 'neutro' | 'exito' | 'info' | 'peligro'> = {
  PLANIFICADO: 'neutro',
  EN_CURSO: 'info',
  PAUSADO: 'neutro',
  TERMINADO: 'exito',
  CANCELADO: 'peligro',
};

interface ProyectoPlataformaRow {
  id: string;
  nombre: string;
  cliente: string | null;
  responsable: string | null;
  estado: EstadoProyectoPlataforma;
  presupuesto: string | null;
  origenTenantNombre: string | null;
  fechaCopia: string | null;
}

export function PlataformaProyectos() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [modalCopiarAbierto, setModalCopiarAbierto] = useState(false);
  const busquedaDebounced = useDebouncedValue(busqueda);

  const { data: proyectos } = useQuery({
    queryKey: ['platform-proyectos', pagina, busquedaDebounced],
    queryFn: async () =>
      (
        await platformApiClient.get<PaginaResultado<ProyectoPlataformaRow>>('/platform/proyectos', {
          params: { pagina, busqueda: busquedaDebounced || undefined },
        })
      ).data,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Proyectos</h1>
        <div className="flex gap-2">
          <Button variante="secundario" onClick={() => setModalCopiarAbierto(true)}>
            Copiar desde un tenant
          </Button>
          <Button onClick={() => navigate('/plataforma/proyectos/nuevo')}>Nuevo proyecto</Button>
        </div>
      </div>

      <Card
        sinPadding
        titulo="Proyectos de Plataforma"
        descripcion={proyectos ? `${proyectos.total} proyecto(s) registrados` : undefined}
        acciones={
          <SearchInput
            value={busqueda}
            onChange={(v) => {
              setBusqueda(v);
              setPagina(1);
            }}
            placeholder="Buscar por nombre…"
          />
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Proyecto</th>
                <th className="px-5 py-3 font-medium">Cliente</th>
                <th className="px-5 py-3 font-medium">Responsable</th>
                <th className="px-5 py-3 font-medium">Origen</th>
                <th className="px-5 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {proyectos?.datos.map((proyecto) => (
                <tr
                  key={proyecto.id}
                  onClick={() => navigate(`/plataforma/proyectos/${proyecto.id}`)}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">{proyecto.nombre}</td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{proyecto.cliente ?? '—'}</td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{proyecto.responsable ?? '—'}</td>
                  <td className="px-5 py-3">
                    {proyecto.origenTenantNombre ? (
                      <span className="text-xs text-slate-400">
                        Copiado de {proyecto.origenTenantNombre}
                        {proyecto.fechaCopia && ` · ${new Date(proyecto.fechaCopia).toLocaleDateString('es-DO')}`}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Alta manual</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <Badge tono={TONO_ESTADO[proyecto.estado]}>{proyecto.estado.replace('_', ' ')}</Badge>
                  </td>
                </tr>
              ))}
              {proyectos?.datos.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    Todavía no hay proyectos registrados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {proyectos && (
          <div className="px-5 py-3">
            <Paginacion pagina={proyectos.pagina} tamanoPagina={proyectos.tamanoPagina} total={proyectos.total} onCambiarPagina={setPagina} />
          </div>
        )}
      </Card>

      {modalCopiarAbierto && (
        <Modal titulo="Copiar proyecto desde un tenant" ancho="lg" onClose={() => setModalCopiarAbierto(false)}>
          <CopiarProyectoTenantModal
            onCerrar={() => setModalCopiarAbierto(false)}
            onCopiado={() => {
              setModalCopiarAbierto(false);
              // Diferido — mismo cuidado que ImportarAplicacionesModal: invalidar
              // en el mismo tick que el modal se cierra (swap de subárbol) puede
              // romper el commit de React (ver decisions.md, 2027-01-02).
              setTimeout(() => queryClient.invalidateQueries({ queryKey: ['platform-proyectos'] }), 0);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
