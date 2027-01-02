import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { platformApiClient } from '../../lib/platform-api-client';
import { mensajeErrorApi } from '../../lib/mensaje-error-api';
import { PaginaDocumento } from '../../components/molecules/PaginaDocumento/PaginaDocumento';
import { Card } from '../../components/atoms/Card/Card';
import { Button } from '../../components/atoms/Button/Button';
import { Badge } from '../../components/atoms/Badge/Badge';
import { Select } from '../../components/atoms/Select/Select';
import { FormField } from '../../components/molecules/FormField/FormField';
import { ConfirmModal } from '../../components/molecules/ConfirmModal/ConfirmModal';
import { useHayCambios } from '../../hooks/useHayCambios';

type EstadoProyectoPlataforma = 'PLANIFICADO' | 'EN_CURSO' | 'PAUSADO' | 'TERMINADO' | 'CANCELADO';
const ESTADOS: readonly EstadoProyectoPlataforma[] = ['PLANIFICADO', 'EN_CURSO', 'PAUSADO', 'TERMINADO', 'CANCELADO'];

const TONO_ESTADO: Record<EstadoProyectoPlataforma, 'neutro' | 'exito' | 'info' | 'peligro'> = {
  PLANIFICADO: 'neutro',
  EN_CURSO: 'info',
  PAUSADO: 'neutro',
  TERMINADO: 'exito',
  CANCELADO: 'peligro',
};

interface ProyectoPlataforma {
  id: string;
  nombre: string;
  descripcion: string | null;
  cliente: string | null;
  responsable: string | null;
  presupuesto: string | null;
  estado: EstadoProyectoPlataforma;
  fechaInicio: string | null;
  fechaFinEstimada: string | null;
  horasAcumuladas: string | null;
  costoAcumulado: string | null;
  origenTenantNombre: string | null;
  origenProyectoNombre: string | null;
  fechaCopia: string | null;
}

export function ProyectoPlataformaVer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const { data: proyecto } = useQuery({
    queryKey: ['platform-proyecto', id],
    queryFn: async () => (await platformApiClient.get<ProyectoPlataforma>(`/platform/proyectos/${id}`)).data,
  });

  function invalidar() {
    // Diferido — mismo cuidado que AplicacionVer.tsx: invalidar en el mismo
    // tick que el toggle `editando` puede romper el commit de React.
    setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ['platform-proyecto', id] });
      queryClient.invalidateQueries({ queryKey: ['platform-proyectos'] });
    }, 0);
  }

  const [editando, setEditando] = useState(false);
  const [cargado, setCargado] = useState(false);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [cliente, setCliente] = useState('');
  const [responsable, setResponsable] = useState('');
  const [presupuesto, setPresupuesto] = useState('');
  const [estado, setEstado] = useState<EstadoProyectoPlataforma>('PLANIFICADO');

  useEffect(() => {
    if (proyecto && !cargado) {
      setNombre(proyecto.nombre);
      setDescripcion(proyecto.descripcion ?? '');
      setCliente(proyecto.cliente ?? '');
      setResponsable(proyecto.responsable ?? '');
      setPresupuesto(proyecto.presupuesto ?? '');
      setEstado(proyecto.estado);
      setCargado(true);
    }
  }, [proyecto, cargado]);

  const [hayCambiosForm, confirmarGuardado] = useHayCambios({ nombre, descripcion, cliente, responsable, presupuesto, estado }, cargado);
  const haycambios = editando && hayCambiosForm;

  const guardar = useMutation({
    mutationFn: async () =>
      platformApiClient.patch(`/platform/proyectos/${id}`, {
        nombre,
        descripcion: descripcion || undefined,
        cliente: cliente || undefined,
        responsable: responsable || undefined,
        presupuesto: presupuesto ? Number(presupuesto) : undefined,
        estado,
      }),
    onSuccess: () => {
      confirmarGuardado();
      setEditando(false);
      invalidar();
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo guardar el proyecto.')),
  });

  const eliminar = useMutation({
    mutationFn: async () => platformApiClient.delete(`/platform/proyectos/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-proyectos'] });
      navigate('/plataforma/proyectos');
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo eliminar el proyecto.')),
  });
  const [confirmandoBorrar, setConfirmandoBorrar] = useState(false);

  if (!proyecto) {
    return (
      <PaginaDocumento titulo="Proyecto" rutaVolver="/plataforma/proyectos" etiquetaVolver="Volver a Proyectos" haycambios={false} resumen={null} acciones={null}>
        <p className="text-sm text-slate-400">Cargando…</p>
      </PaginaDocumento>
    );
  }

  return (
    <PaginaDocumento
      titulo={proyecto.nombre}
      rutaVolver="/plataforma/proyectos"
      etiquetaVolver="Volver a Proyectos"
      haycambios={haycambios}
      resumen={
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Estado</span>
          <Badge tono={TONO_ESTADO[proyecto.estado]}>{proyecto.estado.replace('_', ' ')}</Badge>
        </div>
      }
      acciones={
        <Button variante="peligro" className="w-full" onClick={() => setConfirmandoBorrar(true)}>
          Eliminar
        </Button>
      }
    >
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {proyecto.origenTenantNombre && (
        <p className="text-xs text-slate-400">
          Copiado de {proyecto.origenTenantNombre} · {proyecto.origenProyectoNombre}
          {proyecto.fechaCopia && ` · ${new Date(proyecto.fechaCopia).toLocaleDateString('es-DO')}`}
        </p>
      )}

      <Card
        titulo="Datos del proyecto"
        acciones={
          editando ? (
            <div className="flex gap-2">
              <Button type="button" variante="secundario" onClick={() => setEditando(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => guardar.mutate()} disabled={guardar.isPending}>
                {guardar.isPending ? 'Guardando…' : 'Guardar'}
              </Button>
            </div>
          ) : (
            <Button type="button" variante="secundario" onClick={() => setEditando(true)}>
              Editar
            </Button>
          )
        }
      >
        {editando ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="ver-nombre" label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <div className="flex flex-col gap-1">
              <label htmlFor="ver-estado" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Estado
              </label>
              <Select id="ver-estado" value={estado} onChange={(e) => setEstado(e.target.value as EstadoProyectoPlataforma)}>
                {ESTADOS.map((valor) => (
                  <option key={valor} value={valor}>
                    {valor.replace('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <FormField id="ver-cliente" label="Cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} />
            <FormField id="ver-responsable" label="Responsable" value={responsable} onChange={(e) => setResponsable(e.target.value)} />
            <FormField id="ver-presupuesto" label="Presupuesto" type="number" value={presupuesto} onChange={(e) => setPresupuesto(e.target.value)} />
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label htmlFor="ver-descripcion" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Descripción
              </label>
              <textarea
                id="ver-descripcion"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-sol-500 focus:ring-2 focus:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Cliente</dt>
              <dd className="text-sm text-slate-900 dark:text-slate-100">{proyecto.cliente ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Responsable</dt>
              <dd className="text-sm text-slate-900 dark:text-slate-100">{proyecto.responsable ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Presupuesto</dt>
              <dd className="text-sm text-slate-900 dark:text-slate-100">{proyecto.presupuesto ?? '—'}</dd>
            </div>
            {proyecto.origenTenantNombre && (
              <>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Horas acumuladas (al copiar)</dt>
                  <dd className="text-sm text-slate-900 dark:text-slate-100">{proyecto.horasAcumuladas ?? '0'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Costo acumulado (al copiar)</dt>
                  <dd className="text-sm text-slate-900 dark:text-slate-100">{proyecto.costoAcumulado ?? '0'}</dd>
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Descripción</dt>
              <dd className="whitespace-pre-wrap text-sm text-slate-900 dark:text-slate-100">{proyecto.descripcion ?? '—'}</dd>
            </div>
          </dl>
        )}
      </Card>

      {confirmandoBorrar && (
        <ConfirmModal
          titulo="Eliminar proyecto"
          descripcion={`¿Eliminar "${proyecto.nombre}"? Esta acción no se puede deshacer.`}
          confirmando={eliminar.isPending}
          onConfirmar={() => eliminar.mutate()}
          onCancelar={() => setConfirmandoBorrar(false)}
        />
      )}
    </PaginaDocumento>
  );
}
