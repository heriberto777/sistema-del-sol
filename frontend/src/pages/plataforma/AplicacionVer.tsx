import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { platformApiClient } from '../../lib/platform-api-client';
import { mensajeErrorApi } from '../../lib/mensaje-error-api';
import { PaginaDocumento } from '../../components/molecules/PaginaDocumento/PaginaDocumento';
import { Card } from '../../components/atoms/Card/Card';
import { Button } from '../../components/atoms/Button/Button';
import { Badge } from '../../components/atoms/Badge/Badge';
import { Select } from '../../components/atoms/Select/Select';
import { FormField } from '../../components/molecules/FormField/FormField';
import { SelectorMultipleConCrear } from '../../components/molecules/SelectorMultipleConCrear/SelectorMultipleConCrear';
import { Tabs, type Pestana } from '../../components/molecules/Tabs/Tabs';
import { RowActionsMenu } from '../../components/molecules/RowActionsMenu/RowActionsMenu';
import { ConfirmModal } from '../../components/molecules/ConfirmModal/ConfirmModal';
import { Paginacion } from '../../components/molecules/Paginacion/Paginacion';
import { AplicacionConexionModal } from '../../components/organisms/AplicacionConexionModal/AplicacionConexionModal';
import { AplicacionObjetoBdModal } from '../../components/organisms/AplicacionObjetoBdModal/AplicacionObjetoBdModal';
import { AplicacionDocumentoModal } from '../../components/organisms/AplicacionDocumentoModal/AplicacionDocumentoModal';
import { AplicacionRegistrarCambioModal } from '../../components/organisms/AplicacionRegistrarCambioModal/AplicacionRegistrarCambioModal';
import { useHayCambios } from '../../hooks/useHayCambios';
import { PaginaResultado } from '../../types/pagina-resultado';

type EstadoVerificacionConexion = 'SIN_VERIFICAR' | 'OK' | 'FALLO' | 'MANUAL';

const TONO_VERIFICACION: Record<EstadoVerificacionConexion, 'neutro' | 'exito' | 'peligro' | 'info'> = {
  SIN_VERIFICAR: 'neutro',
  OK: 'exito',
  FALLO: 'peligro',
  MANUAL: 'info',
};

const ETIQUETA_VERIFICACION: Record<EstadoVerificacionConexion, string> = {
  SIN_VERIFICAR: 'Sin verificar',
  OK: 'OK',
  FALLO: 'Falló',
  MANUAL: 'Verificada (manual)',
};

interface Conexion {
  id: string;
  nombre: string;
  tipo: string;
  entorno: string;
  host: string | null;
  variablesEntorno: string[];
  notas: string | null;
  activo: boolean;
  ultimaVerificacionFecha: string | null;
  ultimaVerificacionEstado: EstadoVerificacionConexion;
  ultimaVerificacionNota: string | null;
}

interface ObjetoBd {
  id: string;
  nombre: string;
  tipo: string;
  uso: string;
  esquema: string | null;
  descripcion: string | null;
}

interface Documento {
  id: string;
  titulo: string;
  tipo: string;
  url: string;
  notas: string | null;
  posiblementeDesactualizado: boolean;
}

interface VinculoSaliente {
  id: string;
  destinoId: string;
  nota: string | null;
  destino: { id: string; nombre: string };
}

interface VinculoEntrante {
  id: string;
  origenId: string;
  nota: string | null;
  origen: { id: string; nombre: string };
}

interface NodoCascada {
  aplicacionId: string;
  nombre: string;
  saltos: number;
  camino: Array<{ aplicacionId: string; nombre: string; nota: string | null }>;
}

interface Aplicacion {
  id: string;
  nombre: string;
  descripcion: string | null;
  repositorioUrl: string | null;
  stackTecnico: string[];
  activo: boolean;
  conexiones: Conexion[];
  objetosBd: ObjetoBd[];
  documentos: Documento[];
  vinculosComoOrigen: VinculoSaliente[];
  vinculosComoDestino: VinculoEntrante[];
}

interface Cambio {
  id: string;
  version: string | null;
  tipo: string;
  resumen: string;
  detalle: string | null;
  notasRollback: string | null;
  createdAt: string;
  objetosBdTocados: { id: string; objetoBdId: string | null; nombreObjetoSnapshot: string }[];
  conexionesTocadas: { id: string; conexionId: string | null; nombreConexionSnapshot: string }[];
}

type PestanaId = 'resumen' | 'conexiones' | 'objetos-bd' | 'documentos' | 'bitacora' | 'vinculos';

const PESTANAS: readonly Pestana<PestanaId>[] = [
  { id: 'resumen', etiqueta: 'Resumen' },
  { id: 'conexiones', etiqueta: 'Conexiones' },
  { id: 'objetos-bd', etiqueta: 'Objetos de BD' },
  { id: 'documentos', etiqueta: 'Documentos' },
  { id: 'bitacora', etiqueta: 'Bitácora de cambios' },
  { id: 'vinculos', etiqueta: 'Vínculos' },
];

export function AplicacionVer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pestana, setPestana] = useState<PestanaId>('resumen');
  const [error, setError] = useState<string | null>(null);

  const { data: aplicacion } = useQuery({
    queryKey: ['platform-aplicacion', id],
    queryFn: async () => (await platformApiClient.get<Aplicacion>(`/platform/aplicaciones/${id}`)).data,
  });

  function invalidar() {
    // Diferido un macrotask — mismo gotcha que TenantVer.tsx: invalidar en
    // el mismo tick que un toggle de estado (editando, modal abierto→cerrado)
    // puede romper el commit de React (intermitente).
    setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ['platform-aplicacion', id] });
      queryClient.invalidateQueries({ queryKey: ['platform-aplicaciones'] });
    }, 0);
  }

  // ---------- Resumen / edición inline ----------
  const [editando, setEditando] = useState(false);
  const [cargado, setCargado] = useState(false);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [repositorioUrl, setRepositorioUrl] = useState('');
  const [stackTecnico, setStackTecnico] = useState<string[]>([]);

  const { data: sugerenciasStack = [] } = useQuery({
    queryKey: ['platform-aplicaciones-stack-tecnico'],
    queryFn: async () => (await platformApiClient.get<string[]>('/platform/aplicaciones/valores-stack-tecnico')).data,
  });

  useEffect(() => {
    if (aplicacion && !cargado) {
      setNombre(aplicacion.nombre);
      setDescripcion(aplicacion.descripcion ?? '');
      setRepositorioUrl(aplicacion.repositorioUrl ?? '');
      setStackTecnico(aplicacion.stackTecnico);
      setCargado(true);
    }
  }, [aplicacion, cargado]);

  const [hayCambiosForm, confirmarGuardado] = useHayCambios({ nombre, descripcion, repositorioUrl, stackTecnico }, cargado);
  const haycambios = editando && hayCambiosForm;

  const guardar = useMutation({
    mutationFn: async () =>
      platformApiClient.patch(`/platform/aplicaciones/${id}`, {
        nombre,
        descripcion: descripcion || undefined,
        repositorioUrl: repositorioUrl || undefined,
        stackTecnico,
      }),
    onSuccess: () => {
      confirmarGuardado();
      setEditando(false);
      invalidar();
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo guardar. Revisa que el nombre no esté repetido.')),
  });

  const cambiarActivo = useMutation({
    mutationFn: async (activo: boolean) => platformApiClient.patch(`/platform/aplicaciones/${id}`, { activo }),
    onSuccess: invalidar,
  });

  const eliminarAplicacion = useMutation({
    mutationFn: async () => platformApiClient.delete(`/platform/aplicaciones/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-aplicaciones'] });
      navigate('/plataforma/aplicaciones');
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo eliminar la aplicación.')),
  });
  const [confirmandoBorrarApp, setConfirmandoBorrarApp] = useState(false);

  // ---------- Conexiones ----------
  const [modalConexion, setModalConexion] = useState<'nueva' | Conexion | null>(null);
  const [borrandoConexion, setBorrandoConexion] = useState<Conexion | null>(null);
  const [errorConexion, setErrorConexion] = useState<string | null>(null);

  const guardarConexion = useMutation({
    mutationFn: async (valores: { nombre: string; tipo: string; entorno: string; host?: string; variablesEntorno: string[]; notas?: string }) =>
      modalConexion && modalConexion !== 'nueva'
        ? platformApiClient.patch(`/platform/aplicaciones/${id}/conexiones/${modalConexion.id}`, valores)
        : platformApiClient.post(`/platform/aplicaciones/${id}/conexiones`, valores),
    onSuccess: () => {
      setModalConexion(null);
      setErrorConexion(null);
      invalidar();
    },
    onError: (err) => setErrorConexion(mensajeErrorApi(err, 'No se pudo guardar la conexión.')),
  });

  const eliminarConexion = useMutation({
    mutationFn: async (conexionId: string) => platformApiClient.delete(`/platform/aplicaciones/${id}/conexiones/${conexionId}`),
    onSuccess: () => {
      setBorrandoConexion(null);
      invalidar();
    },
  });

  const verificarConexion = useMutation({
    mutationFn: async (conexionId: string) => platformApiClient.post(`/platform/aplicaciones/${id}/conexiones/${conexionId}/verificar`),
    onSuccess: () => {
      setErrorConexion(null);
      invalidar();
    },
    onError: (err) => setErrorConexion(mensajeErrorApi(err, 'No se pudo verificar la conexión.')),
  });

  const marcarConexionVerificadaManual = useMutation({
    mutationFn: async (conexionId: string) => platformApiClient.post(`/platform/aplicaciones/${id}/conexiones/${conexionId}/verificar-manual`),
    onSuccess: () => {
      setErrorConexion(null);
      invalidar();
    },
    onError: (err) => setErrorConexion(mensajeErrorApi(err, 'No se pudo marcar la conexión como verificada.')),
  });

  // ---------- Objetos de BD ----------
  const [modalObjetoBd, setModalObjetoBd] = useState<'nuevo' | ObjetoBd | null>(null);
  const [borrandoObjetoBd, setBorrandoObjetoBd] = useState<ObjetoBd | null>(null);
  const [errorObjetoBd, setErrorObjetoBd] = useState<string | null>(null);
  const [filtroTipoObjeto, setFiltroTipoObjeto] = useState('');

  const tiposObjetoBd = useMemo(
    () => Array.from(new Set((aplicacion?.objetosBd ?? []).map((o) => o.tipo))).sort(),
    [aplicacion?.objetosBd],
  );
  const objetosBdFiltrados = (aplicacion?.objetosBd ?? []).filter((o) => !filtroTipoObjeto || o.tipo === filtroTipoObjeto);

  const guardarObjetoBd = useMutation({
    mutationFn: async (valores: { nombre: string; tipo: string; uso: string; esquema?: string; descripcion?: string }) =>
      modalObjetoBd && modalObjetoBd !== 'nuevo'
        ? platformApiClient.patch(`/platform/aplicaciones/${id}/objetos-bd/${modalObjetoBd.id}`, valores)
        : platformApiClient.post(`/platform/aplicaciones/${id}/objetos-bd`, valores),
    onSuccess: () => {
      setModalObjetoBd(null);
      setErrorObjetoBd(null);
      invalidar();
    },
    onError: (err) => setErrorObjetoBd(mensajeErrorApi(err, 'No se pudo guardar el objeto de BD.')),
  });

  const eliminarObjetoBd = useMutation({
    mutationFn: async (objetoBdId: string) => platformApiClient.delete(`/platform/aplicaciones/${id}/objetos-bd/${objetoBdId}`),
    onSuccess: () => {
      setBorrandoObjetoBd(null);
      invalidar();
    },
  });

  // ---------- Documentos ----------
  const [modalDocumento, setModalDocumento] = useState<'nuevo' | Documento | null>(null);
  const [borrandoDocumento, setBorrandoDocumento] = useState<Documento | null>(null);
  const [errorDocumento, setErrorDocumento] = useState<string | null>(null);

  const guardarDocumento = useMutation({
    mutationFn: async (valores: { titulo: string; tipo: string; url: string; notas?: string }) =>
      modalDocumento && modalDocumento !== 'nuevo'
        ? platformApiClient.patch(`/platform/aplicaciones/${id}/documentos/${modalDocumento.id}`, valores)
        : platformApiClient.post(`/platform/aplicaciones/${id}/documentos`, valores),
    onSuccess: () => {
      setModalDocumento(null);
      setErrorDocumento(null);
      invalidar();
    },
    onError: (err) => setErrorDocumento(mensajeErrorApi(err, 'No se pudo guardar el documento.')),
  });

  const eliminarDocumento = useMutation({
    mutationFn: async (documentoId: string) => platformApiClient.delete(`/platform/aplicaciones/${id}/documentos/${documentoId}`),
    onSuccess: () => {
      setBorrandoDocumento(null);
      invalidar();
    },
  });

  // ---------- Bitácora de cambios ----------
  const [paginaCambios, setPaginaCambios] = useState(1);
  const [modalCambio, setModalCambio] = useState(false);
  const [errorCambio, setErrorCambio] = useState<string | null>(null);

  const { data: historial } = useQuery({
    queryKey: ['platform-aplicacion-cambios', id, paginaCambios],
    queryFn: async () =>
      (await platformApiClient.get<PaginaResultado<Cambio>>(`/platform/aplicaciones/${id}/cambios`, { params: { pagina: paginaCambios } }))
        .data,
    enabled: pestana === 'bitacora',
  });

  const registrarCambio = useMutation({
    mutationFn: async (valores: {
      version?: string;
      tipo: string;
      resumen: string;
      detalle?: string;
      notasRollback?: string;
      objetosBdIds: string[];
      conexionesIds: string[];
    }) => platformApiClient.post(`/platform/aplicaciones/${id}/cambios`, valores),
    onSuccess: () => {
      setModalCambio(false);
      setErrorCambio(null);
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['platform-aplicacion-cambios', id] });
        queryClient.invalidateQueries({ queryKey: ['platform-aplicacion', id] });
        queryClient.invalidateQueries({ queryKey: ['platform-aplicaciones'] });
      }, 0);
    },
    onError: (err) => setErrorCambio(mensajeErrorApi(err, 'No se pudo registrar el cambio.')),
  });

  // ---------- Vínculos app-a-app ----------
  const [nuevoDestinoId, setNuevoDestinoId] = useState('');
  const [nuevaNota, setNuevaNota] = useState('');
  const [editandoVinculoId, setEditandoVinculoId] = useState<string | null>(null);
  const [notaEditada, setNotaEditada] = useState('');
  const [borrandoVinculo, setBorrandoVinculo] = useState<VinculoSaliente | null>(null);
  const [errorVinculo, setErrorVinculo] = useState<string | null>(null);

  const { data: catalogoAplicaciones = [] } = useQuery({
    queryKey: ['platform-aplicaciones-catalogo-selector'],
    queryFn: async () =>
      (await platformApiClient.get<PaginaResultado<{ id: string; nombre: string }>>('/platform/aplicaciones', { params: { tamanoPagina: 200 } }))
        .data.datos,
    enabled: pestana === 'vinculos',
  });

  const { data: cascada } = useQuery({
    queryKey: ['platform-aplicacion-cascada', id],
    queryFn: async () =>
      (await platformApiClient.get<{ dependeDe: NodoCascada[]; dependientes: NodoCascada[] }>(`/platform/aplicaciones/${id}/cascada`)).data,
    enabled: pestana === 'vinculos',
  });

  function invalidarVinculos() {
    setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ['platform-aplicacion', id] });
      queryClient.invalidateQueries({ queryKey: ['platform-aplicacion-cascada', id] });
    }, 0);
  }

  const crearVinculo = useMutation({
    mutationFn: async () => platformApiClient.post(`/platform/aplicaciones/${id}/vinculos`, { destinoId: nuevoDestinoId, nota: nuevaNota || undefined }),
    onSuccess: () => {
      setNuevoDestinoId('');
      setNuevaNota('');
      setErrorVinculo(null);
      invalidarVinculos();
    },
    onError: (err) => setErrorVinculo(mensajeErrorApi(err, 'No se pudo crear el vínculo.')),
  });

  const actualizarVinculo = useMutation({
    mutationFn: async (vinculoId: string) => platformApiClient.patch(`/platform/aplicaciones/${id}/vinculos/${vinculoId}`, { nota: notaEditada || undefined }),
    onSuccess: () => {
      setEditandoVinculoId(null);
      setErrorVinculo(null);
      invalidarVinculos();
    },
    onError: (err) => setErrorVinculo(mensajeErrorApi(err, 'No se pudo actualizar el vínculo.')),
  });

  const eliminarVinculo = useMutation({
    mutationFn: async (vinculoId: string) => platformApiClient.delete(`/platform/aplicaciones/${id}/vinculos/${vinculoId}`),
    onSuccess: () => {
      setBorrandoVinculo(null);
      invalidarVinculos();
    },
  });

  if (!aplicacion) {
    return (
      <PaginaDocumento titulo="Aplicación" rutaVolver="/plataforma/aplicaciones" etiquetaVolver="Volver a Aplicaciones" haycambios={false} resumen={null} acciones={null}>
        <p className="text-sm text-slate-400">Cargando…</p>
      </PaginaDocumento>
    );
  }

  return (
    <PaginaDocumento
      titulo={aplicacion.nombre}
      rutaVolver="/plataforma/aplicaciones"
      etiquetaVolver="Volver a Aplicaciones"
      haycambios={haycambios}
      resumen={
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Estado</span>
          <Badge tono={aplicacion.activo ? 'exito' : 'neutro'}>{aplicacion.activo ? 'ACTIVA' : 'INACTIVA'}</Badge>
        </div>
      }
      acciones={
        <>
          {aplicacion.activo ? (
            <Button variante="secundario" className="w-full" onClick={() => cambiarActivo.mutate(false)} disabled={cambiarActivo.isPending}>
              Marcar inactiva
            </Button>
          ) : (
            <Button variante="secundario" className="w-full" onClick={() => cambiarActivo.mutate(true)} disabled={cambiarActivo.isPending}>
              Reactivar
            </Button>
          )}
          <Button variante="peligro" className="w-full" onClick={() => setConfirmandoBorrarApp(true)}>
            Eliminar
          </Button>
        </>
      }
    >
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <Tabs pestanas={PESTANAS} activa={pestana} onCambiar={setPestana} />

      {pestana === 'resumen' && (
        <Card
          titulo="Datos de la aplicación"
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
                <label htmlFor="ver-stack" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Stack técnico
                </label>
                <SelectorMultipleConCrear
                  id="ver-stack"
                  valores={stackTecnico}
                  onCambiar={setStackTecnico}
                  sugerencias={sugerenciasStack}
                  placeholder="Ej. NestJS, Prisma, PostgreSQL…"
                />
              </div>
              <div className="sm:col-span-2">
                <FormField id="ver-repo" label="URL del repositorio" value={repositorioUrl} onChange={(e) => setRepositorioUrl(e.target.value)} />
              </div>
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
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Stack técnico</dt>
                <dd className="flex flex-wrap gap-1.5 text-sm text-slate-900 dark:text-slate-100">
                  {aplicacion.stackTecnico.length > 0 ? (
                    aplicacion.stackTecnico.map((valor) => (
                      <span
                        key={valor}
                        className="rounded-full bg-sol-50 px-2.5 py-0.5 text-xs font-medium text-sol-700 dark:bg-sol-900/30 dark:text-sol-300"
                      >
                        {valor}
                      </span>
                    ))
                  ) : (
                    <span>—</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Repositorio</dt>
                <dd className="text-sm text-slate-900 dark:text-slate-100">
                  {aplicacion.repositorioUrl ? (
                    <a href={aplicacion.repositorioUrl} target="_blank" rel="noreferrer" className="text-sol-600 hover:underline dark:text-sol-400">
                      {aplicacion.repositorioUrl}
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Descripción</dt>
                <dd className="whitespace-pre-wrap text-sm text-slate-900 dark:text-slate-100">{aplicacion.descripcion ?? '—'}</dd>
              </div>
            </dl>
          )}
        </Card>
      )}

      {pestana === 'conexiones' && (
        <Card
          sinPadding
          titulo="Conexiones"
          acciones={
            <Button icon={Plus} onClick={() => setModalConexion('nueva')}>
              Nueva conexión
            </Button>
          }
        >
          {errorConexion && (
            <p className="border-b border-red-200 bg-red-50 px-5 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
              {errorConexion}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Nombre</th>
                  <th className="px-5 py-3 font-medium">Tipo</th>
                  <th className="px-5 py-3 font-medium">Entorno</th>
                  <th className="px-5 py-3 font-medium">Host</th>
                  <th className="px-5 py-3 font-medium">Activa</th>
                  <th className="px-5 py-3 font-medium">Verificación</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {aplicacion.conexiones.map((conexion) => (
                  <tr key={conexion.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3">{conexion.nombre}</td>
                    <td className="px-5 py-3">{conexion.tipo}</td>
                    <td className="px-5 py-3">{conexion.entorno}</td>
                    <td className="px-5 py-3 font-mono text-xs">{conexion.host ?? '—'}</td>
                    <td className="px-5 py-3">
                      <Badge tono={conexion.activo ? 'exito' : 'neutro'}>{conexion.activo ? 'ACTIVA' : 'INACTIVA'}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-col gap-0.5" title={conexion.ultimaVerificacionNota ?? undefined}>
                        <Badge tono={TONO_VERIFICACION[conexion.ultimaVerificacionEstado]}>
                          {ETIQUETA_VERIFICACION[conexion.ultimaVerificacionEstado]}
                        </Badge>
                        {conexion.ultimaVerificacionFecha && (
                          <span className="text-xs text-slate-400">
                            {new Date(conexion.ultimaVerificacionFecha).toLocaleString('es-DO')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <RowActionsMenu
                        acciones={[
                          { etiqueta: 'Editar', onClick: () => setModalConexion(conexion) },
                          ...(conexion.host
                            ? [{ etiqueta: 'Verificar ahora', onClick: () => verificarConexion.mutate(conexion.id) }]
                            : []),
                          { etiqueta: 'Marcar verificada', onClick: () => marcarConexionVerificadaManual.mutate(conexion.id) },
                          { etiqueta: 'Eliminar', tono: 'peligro', onClick: () => setBorrandoConexion(conexion) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
                {aplicacion.conexiones.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-6 text-center text-slate-400">
                      Todavía no hay conexiones registradas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {pestana === 'objetos-bd' && (
        <Card
          sinPadding
          titulo="Objetos de BD"
          acciones={
            <div className="flex items-center gap-2">
              <Select value={filtroTipoObjeto} onChange={(e) => setFiltroTipoObjeto(e.target.value)} className="!w-auto">
                <option value="">Todos los tipos</option>
                {tiposObjetoBd.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {tipo}
                  </option>
                ))}
              </Select>
              <Button icon={Plus} onClick={() => setModalObjetoBd('nuevo')}>
                Nuevo objeto
              </Button>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Nombre</th>
                  <th className="px-5 py-3 font-medium">Tipo</th>
                  <th className="px-5 py-3 font-medium">Uso</th>
                  <th className="px-5 py-3 font-medium">Esquema</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {objetosBdFiltrados.map((objeto) => (
                  <tr key={objeto.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3">{objeto.nombre}</td>
                    <td className="px-5 py-3">{objeto.tipo}</td>
                    <td className="px-5 py-3">{objeto.uso}</td>
                    <td className="px-5 py-3 font-mono text-xs">{objeto.esquema ?? '—'}</td>
                    <td className="px-5 py-3 text-right">
                      <RowActionsMenu
                        acciones={[
                          { etiqueta: 'Editar', onClick: () => setModalObjetoBd(objeto) },
                          { etiqueta: 'Eliminar', tono: 'peligro', onClick: () => setBorrandoObjetoBd(objeto) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
                {objetosBdFiltrados.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                      Sin objetos de BD para este filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {pestana === 'documentos' && (
        <Card
          sinPadding
          titulo="Documentos"
          acciones={
            <Button icon={Plus} onClick={() => setModalDocumento('nuevo')}>
              Nuevo documento
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Título</th>
                  <th className="px-5 py-3 font-medium">Tipo</th>
                  <th className="px-5 py-3 font-medium">URL</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {aplicacion.documentos.map((documento) => (
                  <tr key={documento.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        {documento.titulo}
                        {documento.posiblementeDesactualizado && <Badge tono="advertencia">Posiblemente desactualizado</Badge>}
                      </div>
                    </td>
                    <td className="px-5 py-3">{documento.tipo}</td>
                    <td className="px-5 py-3">
                      <a href={documento.url} target="_blank" rel="noreferrer" className="text-sol-600 hover:underline dark:text-sol-400">
                        Abrir
                      </a>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <RowActionsMenu
                        acciones={[
                          { etiqueta: 'Editar', onClick: () => setModalDocumento(documento) },
                          { etiqueta: 'Eliminar', tono: 'peligro', onClick: () => setBorrandoDocumento(documento) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
                {aplicacion.documentos.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-slate-400">
                      Todavía no hay documentos registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {pestana === 'bitacora' && (
        <Card
          sinPadding
          titulo="Bitácora de cambios"
          descripcion={historial ? `${historial.total} cambio(s) registrados` : undefined}
          acciones={
            <Button icon={Plus} onClick={() => setModalCambio(true)}>
              Registrar cambio
            </Button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {historial?.datos.map((cambio) => (
              <div key={cambio.id} className="space-y-1 px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tono="neutro">{cambio.tipo}</Badge>
                  {cambio.version && <span className="font-mono text-xs text-slate-400">{cambio.version}</span>}
                  <span className="text-xs text-slate-400">{new Date(cambio.createdAt).toLocaleString('es-DO')}</span>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{cambio.resumen}</p>
                {cambio.detalle && <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-400">{cambio.detalle}</p>}
                {cambio.notasRollback && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">Rollback: {cambio.notasRollback}</p>
                )}
                {(cambio.objetosBdTocados.length > 0 || cambio.conexionesTocadas.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {cambio.objetosBdTocados.map((o) => (
                      <span key={o.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {o.nombreObjetoSnapshot}
                        {!o.objetoBdId && ' (borrado)'}
                      </span>
                    ))}
                    {cambio.conexionesTocadas.map((c) => (
                      <span key={c.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {c.nombreConexionSnapshot}
                        {!c.conexionId && ' (borrada)'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {historial?.datos.length === 0 && <p className="px-5 py-6 text-center text-slate-400">Todavía no hay cambios registrados.</p>}
          </div>
          {historial && (
            <div className="px-5 py-3">
              <Paginacion pagina={historial.pagina} tamanoPagina={historial.tamanoPagina} total={historial.total} onCambiarPagina={setPaginaCambios} />
            </div>
          )}
        </Card>
      )}

      {pestana === 'vinculos' && (
        <div className="space-y-4">
          <Card titulo="Nuevo vínculo" descripcion="Esta aplicación depende de…">
            {errorVinculo && (
              <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                {errorVinculo}
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Depende de</label>
                <Select value={nuevoDestinoId} onChange={(e) => setNuevoDestinoId(e.target.value)}>
                  <option value="">Elegir aplicación…</option>
                  {catalogoAplicaciones
                    .filter((a) => a.id !== id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nombre}
                      </option>
                    ))}
                </Select>
              </div>
              <div className="flex-1">
                <FormField
                  label="Nota (opcional)"
                  value={nuevaNota}
                  onChange={(e) => setNuevaNota(e.target.value)}
                  placeholder="vía su API"
                />
              </div>
              <Button disabled={!nuevoDestinoId || crearVinculo.isPending} onClick={() => crearVinculo.mutate()}>
                Agregar
              </Button>
            </div>
          </Card>

          <Card sinPadding titulo="Depende de" descripcion="Vínculos directos declarados desde esta aplicación">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {aplicacion.vinculosComoOrigen.map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{v.destino.nombre}</p>
                    {editandoVinculoId === v.id ? (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-sol-500 focus:ring-2 focus:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          value={notaEditada}
                          onChange={(e) => setNotaEditada(e.target.value)}
                        />
                        <Button onClick={() => actualizarVinculo.mutate(v.id)} disabled={actualizarVinculo.isPending}>
                          Guardar
                        </Button>
                        <Button variante="secundario" onClick={() => setEditandoVinculoId(null)}>
                          Cancelar
                        </Button>
                      </div>
                    ) : (
                      v.nota && <p className="text-xs text-slate-400">{v.nota}</p>
                    )}
                  </div>
                  {editandoVinculoId !== v.id && (
                    <RowActionsMenu
                      acciones={[
                        {
                          etiqueta: 'Editar',
                          onClick: () => {
                            setEditandoVinculoId(v.id);
                            setNotaEditada(v.nota ?? '');
                          },
                        },
                        { etiqueta: 'Eliminar', tono: 'peligro', onClick: () => setBorrandoVinculo(v) },
                      ]}
                    />
                  )}
                </div>
              ))}
              {aplicacion.vinculosComoOrigen.length === 0 && (
                <p className="px-5 py-6 text-center text-slate-400">Esta aplicación no depende de ninguna otra (directamente).</p>
              )}
            </div>
          </Card>

          <Card sinPadding titulo="Aplicaciones que dependen de esta" descripcion="Vínculo directo — el borrado/edición se gestiona desde el origen">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {aplicacion.vinculosComoDestino.map((v) => (
                <div key={v.id} className="px-5 py-3">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{v.origen.nombre}</p>
                  {v.nota && <p className="text-xs text-slate-400">{v.nota}</p>}
                </div>
              ))}
              {aplicacion.vinculosComoDestino.length === 0 && (
                <p className="px-5 py-6 text-center text-slate-400">Ninguna otra aplicación del catálogo depende de esta (directamente).</p>
              )}
            </div>
          </Card>

          <Card titulo="Impacto en cascada" descripcion="Incluye dependencias indirectas (transitivas)">
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">De qué depende (directo e indirecto)</h3>
                <ul className="mt-2 space-y-1.5">
                  {(cascada?.dependeDe ?? []).map((n) => (
                    <li key={n.aplicacionId} className="text-sm text-slate-900 dark:text-slate-100">
                      {n.nombre}
                      <span className="ml-2 text-xs text-slate-400">
                        {n.saltos === 1 ? 'directo' : `${n.saltos} saltos — vía ${n.camino.slice(0, -1).map((c) => c.nombre).join(', ')}`}
                      </span>
                    </li>
                  ))}
                  {(cascada?.dependeDe.length ?? 0) === 0 && <li className="text-sm text-slate-400">Ninguna.</li>}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Quién depende de esta (directo e indirecto)</h3>
                <ul className="mt-2 space-y-1.5">
                  {(cascada?.dependientes ?? []).map((n) => (
                    <li key={n.aplicacionId} className="text-sm text-slate-900 dark:text-slate-100">
                      {n.nombre}
                      <span className="ml-2 text-xs text-slate-400">
                        {n.saltos === 1 ? 'directo' : `${n.saltos} saltos — vía ${n.camino.slice(0, -1).map((c) => c.nombre).join(', ')}`}
                      </span>
                    </li>
                  ))}
                  {(cascada?.dependientes.length ?? 0) === 0 && <li className="text-sm text-slate-400">Ninguna.</li>}
                </ul>
              </div>
            </div>
          </Card>
        </div>
      )}

      {modalConexion && (
        <AplicacionConexionModal
          valoresIniciales={
            modalConexion === 'nueva'
              ? undefined
              : {
                  nombre: modalConexion.nombre,
                  tipo: modalConexion.tipo,
                  entorno: modalConexion.entorno,
                  host: modalConexion.host ?? '',
                  variablesEntorno: modalConexion.variablesEntorno.join(', '),
                  notas: modalConexion.notas ?? '',
                }
          }
          guardando={guardarConexion.isPending}
          error={errorConexion}
          onGuardar={(valores) => guardarConexion.mutate(valores)}
          onCerrar={() => {
            setModalConexion(null);
            setErrorConexion(null);
          }}
        />
      )}

      {modalObjetoBd && (
        <AplicacionObjetoBdModal
          valoresIniciales={
            modalObjetoBd === 'nuevo'
              ? undefined
              : {
                  nombre: modalObjetoBd.nombre,
                  tipo: modalObjetoBd.tipo,
                  uso: modalObjetoBd.uso,
                  esquema: modalObjetoBd.esquema ?? '',
                  descripcion: modalObjetoBd.descripcion ?? '',
                }
          }
          guardando={guardarObjetoBd.isPending}
          error={errorObjetoBd}
          onGuardar={(valores) => guardarObjetoBd.mutate(valores)}
          onCerrar={() => {
            setModalObjetoBd(null);
            setErrorObjetoBd(null);
          }}
        />
      )}

      {modalDocumento && (
        <AplicacionDocumentoModal
          valoresIniciales={
            modalDocumento === 'nuevo'
              ? undefined
              : { titulo: modalDocumento.titulo, tipo: modalDocumento.tipo, url: modalDocumento.url, notas: modalDocumento.notas ?? '' }
          }
          guardando={guardarDocumento.isPending}
          error={errorDocumento}
          onGuardar={(valores) => guardarDocumento.mutate(valores)}
          onCerrar={() => {
            setModalDocumento(null);
            setErrorDocumento(null);
          }}
        />
      )}

      {modalCambio && (
        <AplicacionRegistrarCambioModal
          objetosBd={aplicacion.objetosBd.map((o) => ({ id: o.id, nombre: o.nombre }))}
          conexiones={aplicacion.conexiones.map((c) => ({ id: c.id, nombre: c.nombre }))}
          guardando={registrarCambio.isPending}
          error={errorCambio}
          onGuardar={(valores) => registrarCambio.mutate(valores)}
          onCerrar={() => {
            setModalCambio(false);
            setErrorCambio(null);
          }}
        />
      )}

      {borrandoConexion && (
        <ConfirmModal
          titulo="Eliminar conexión"
          descripcion={`¿Eliminar la conexión "${borrandoConexion.nombre}"? Su nombre se conserva en los cambios ya registrados que la mencionan.`}
          confirmando={eliminarConexion.isPending}
          onConfirmar={() => eliminarConexion.mutate(borrandoConexion.id)}
          onCancelar={() => setBorrandoConexion(null)}
        />
      )}

      {borrandoObjetoBd && (
        <ConfirmModal
          titulo="Eliminar objeto de BD"
          descripcion={`¿Eliminar el objeto "${borrandoObjetoBd.nombre}"? Su nombre se conserva en los cambios ya registrados que lo mencionan.`}
          confirmando={eliminarObjetoBd.isPending}
          onConfirmar={() => eliminarObjetoBd.mutate(borrandoObjetoBd.id)}
          onCancelar={() => setBorrandoObjetoBd(null)}
        />
      )}

      {borrandoDocumento && (
        <ConfirmModal
          titulo="Eliminar documento"
          descripcion={`¿Eliminar el documento "${borrandoDocumento.titulo}"?`}
          confirmando={eliminarDocumento.isPending}
          onConfirmar={() => eliminarDocumento.mutate(borrandoDocumento.id)}
          onCancelar={() => setBorrandoDocumento(null)}
        />
      )}

      {borrandoVinculo && (
        <ConfirmModal
          titulo="Eliminar vínculo"
          descripcion={`¿Eliminar el vínculo con "${borrandoVinculo.destino.nombre}"?`}
          confirmando={eliminarVinculo.isPending}
          onConfirmar={() => eliminarVinculo.mutate(borrandoVinculo.id)}
          onCancelar={() => setBorrandoVinculo(null)}
        />
      )}

      {confirmandoBorrarApp && (
        <ConfirmModal
          titulo="Eliminar aplicación"
          descripcion={`¿Eliminar "${aplicacion.nombre}" por completo? Se borran también sus conexiones, objetos de BD, documentos y bitácora de cambios. Esta acción no se puede deshacer.`}
          confirmando={eliminarAplicacion.isPending}
          onConfirmar={() => eliminarAplicacion.mutate()}
          onCancelar={() => setConfirmandoBorrarApp(false)}
        />
      )}
    </PaginaDocumento>
  );
}
