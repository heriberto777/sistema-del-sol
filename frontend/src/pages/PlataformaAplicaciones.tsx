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
import { ImportarAplicacionesModal } from '../components/organisms/ImportarAplicacionesModal/ImportarAplicacionesModal';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { descargarBlob } from '../lib/descargar-archivo';
import { PaginaResultado } from '../types/pagina-resultado';

interface CambioResumen {
  tipo: string;
  resumen: string;
  version: string | null;
  createdAt: string;
}

interface AplicacionRow {
  id: string;
  nombre: string;
  stackTecnico: string[];
  activo: boolean;
  _count: { conexiones: number; objetosBd: number; documentos: number };
  cambios: CambioResumen[];
}

export function PlataformaAplicaciones() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [modalImportarAbierto, setModalImportarAbierto] = useState(false);
  const [exportando, setExportando] = useState(false);
  const busquedaDebounced = useDebouncedValue(busqueda);

  const { data: aplicaciones } = useQuery({
    queryKey: ['platform-aplicaciones', pagina, busquedaDebounced],
    queryFn: async () =>
      (
        await platformApiClient.get<PaginaResultado<AplicacionRow>>('/platform/aplicaciones', {
          params: { pagina, busqueda: busquedaDebounced || undefined },
        })
      ).data,
  });

  async function exportarExcel() {
    setExportando(true);
    try {
      const respuesta = await platformApiClient.get('/platform/aplicaciones/exportar', { responseType: 'blob' });
      descargarBlob(respuesta.data, 'aplicaciones.xlsx');
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Aplicaciones</h1>
        <div className="flex gap-2">
          <Button variante="secundario" disabled={exportando} onClick={exportarExcel}>
            {exportando ? 'Generando…' : 'Exportar Excel'}
          </Button>
          <Button variante="secundario" onClick={() => setModalImportarAbierto(true)}>
            Importar Excel
          </Button>
          <Button onClick={() => navigate('/plataforma/aplicaciones/nuevo')}>Nueva aplicación</Button>
        </div>
      </div>

      <Card
        sinPadding
        titulo="Registro de aplicaciones"
        descripcion={aplicaciones ? `${aplicaciones.total} aplicación(es) registradas` : undefined}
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
                <th className="px-5 py-3 font-medium">Aplicación</th>
                <th className="px-5 py-3 font-medium">Conexiones</th>
                <th className="px-5 py-3 font-medium">Objetos de BD</th>
                <th className="px-5 py-3 font-medium">Documentos</th>
                <th className="px-5 py-3 font-medium">Último cambio</th>
                <th className="px-5 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {aplicaciones?.datos.map((aplicacion) => {
                const ultimoCambio = aplicacion.cambios[0];
                return (
                  <tr
                    key={aplicacion.id}
                    onClick={() => navigate(`/plataforma/aplicaciones/${aplicacion.id}`)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{aplicacion.nombre}</p>
                      {aplicacion.stackTecnico.length > 0 && (
                        <p className="text-xs text-slate-400">{aplicacion.stackTecnico.join(', ')}</p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{aplicacion._count.conexiones}</td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{aplicacion._count.objetosBd}</td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{aplicacion._count.documentos}</td>
                    <td className="px-5 py-3">
                      {ultimoCambio ? (
                        <div>
                          <p className="text-slate-700 dark:text-slate-300">{ultimoCambio.resumen}</p>
                          <p className="text-xs text-slate-400">{new Date(ultimoCambio.createdAt).toLocaleDateString('es-DO')}</p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Sin cambios registrados</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tono={aplicacion.activo ? 'exito' : 'neutro'}>{aplicacion.activo ? 'ACTIVA' : 'INACTIVA'}</Badge>
                    </td>
                  </tr>
                );
              })}
              {aplicaciones?.datos.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-slate-400">
                    Todavía no hay aplicaciones registradas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {aplicaciones && (
          <div className="px-5 py-3">
            <Paginacion
              pagina={aplicaciones.pagina}
              tamanoPagina={aplicaciones.tamanoPagina}
              total={aplicaciones.total}
              onCambiarPagina={setPagina}
            />
          </div>
        )}
      </Card>

      {modalImportarAbierto && (
        <Modal titulo="Importar aplicaciones" ancho="xl" onClose={() => setModalImportarAbierto(false)}>
          <ImportarAplicacionesModal
            onImportado={() => queryClient.invalidateQueries({ queryKey: ['platform-aplicaciones'] })}
          />
        </Modal>
      )}
    </div>
  );
}
