import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../../lib/api-client';
import { mensajeErrorApi } from '../../lib/mensaje-error-api';
import { useAuth } from '../../hooks/useAuth';
import { useHayCambios } from '../../hooks/useHayCambios';
import { PaginaDocumento } from '../../components/molecules/PaginaDocumento/PaginaDocumento';
import { Card } from '../../components/atoms/Card/Card';
import { Badge } from '../../components/atoms/Badge/Badge';
import { Button } from '../../components/atoms/Button/Button';
import { Select } from '../../components/atoms/Select/Select';
import { FormField } from '../../components/molecules/FormField/FormField';
import { GaleriaImagenes } from '../../components/molecules/GaleriaImagenes/GaleriaImagenes';
import {
  AgenteOpcion,
  CARACTERISTICAS_SUGERIDAS,
  COMBUSTIBLES_VEHICULO,
  CONDICIONES_VEHICULO,
  ESTADOS_VEHICULO,
  ETIQUETA_COMBUSTIBLE_VEHICULO,
  ETIQUETA_CONDICION_VEHICULO,
  ETIQUETA_ESTADO_VEHICULO,
  ETIQUETA_TIPO_VEHICULO,
  ETIQUETA_TRANSMISION_VEHICULO,
  TIPOS_VEHICULO,
  TRANSMISIONES_VEHICULO,
  Vehiculo,
} from '../../types/vehiculos';

interface FormVehiculo {
  codigo: string;
  titulo: string;
  marca: string;
  modelo: string;
  anio: string;
  tipo: string;
  condicion: string;
  transmision: string;
  combustible: string;
  kilometraje: string;
  color: string;
  placa: string;
  chasis: string;
  estado: string;
  precio: string;
  moneda: string;
  ubicacion: string;
  descripcion: string;
  caracteristicas: string[];
  agenteId: string;
  destacado: boolean;
  visibleEnPortal: boolean;
  imagenes: string[];
}

const FORM_VACIO: FormVehiculo = {
  codigo: '',
  titulo: '',
  marca: '',
  modelo: '',
  anio: new Date().getFullYear().toString(),
  tipo: 'AUTOMOVIL',
  condicion: 'USADO',
  transmision: 'AUTOMATICA',
  combustible: 'GASOLINA',
  kilometraje: '',
  color: '',
  placa: '',
  chasis: '',
  estado: 'ACTIVO',
  precio: '',
  moneda: 'USD',
  ubicacion: '',
  descripcion: '',
  caracteristicas: [],
  agenteId: '',
  destacado: false,
  visibleEnPortal: true,
  imagenes: [],
};

function formDesdeVehiculo(v: Vehiculo): FormVehiculo {
  return {
    codigo: v.codigo,
    titulo: v.titulo,
    marca: v.marca,
    modelo: v.modelo,
    anio: v.anio.toString(),
    tipo: v.tipo,
    condicion: v.condicion,
    transmision: v.transmision,
    combustible: v.combustible,
    kilometraje: v.kilometraje?.toString() ?? '',
    color: v.color ?? '',
    placa: v.placa ?? '',
    chasis: v.chasis ?? '',
    estado: v.estado,
    precio: v.precio,
    moneda: v.moneda,
    ubicacion: v.ubicacion,
    descripcion: v.descripcion ?? '',
    caracteristicas: v.caracteristicas,
    agenteId: v.agenteId ?? '',
    destacado: v.destacado,
    visibleEnPortal: v.visibleEnPortal,
    imagenes: v.imagenes.map((i) => i.imagen),
  };
}

function dtoDesdeForm(form: FormVehiculo) {
  return {
    codigo: form.codigo,
    titulo: form.titulo,
    marca: form.marca,
    modelo: form.modelo,
    anio: Number(form.anio),
    tipo: form.tipo,
    condicion: form.condicion,
    transmision: form.transmision,
    combustible: form.combustible,
    kilometraje: form.kilometraje ? Number(form.kilometraje) : undefined,
    color: form.color || undefined,
    placa: form.placa || undefined,
    chasis: form.chasis || undefined,
    estado: form.estado,
    precio: Number(form.precio),
    moneda: form.moneda,
    ubicacion: form.ubicacion,
    descripcion: form.descripcion || undefined,
    caracteristicas: form.caracteristicas,
    agenteId: form.agenteId || undefined,
    destacado: form.destacado,
    visibleEnPortal: form.visibleEnPortal,
    imagenes: form.imagenes.map((imagen) => ({ imagen })),
  };
}

const TONO_ESTADO: Record<string, 'exito' | 'advertencia' | 'neutro'> = {
  ACTIVO: 'exito',
  RESERVADO: 'advertencia',
  PAUSADO: 'neutro',
  VENDIDO: 'neutro',
};

/** Crear/Ver/Editar — mismo componente único, mismo criterio que PropiedadVer (regla permanente: página, nunca modal). */
export function VehiculoVer() {
  const { id } = useParams<{ id: string }>();
  const esNuevo = !id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tienePermiso } = useAuth();

  const { data: vehiculo } = useQuery({
    queryKey: ['vehiculo', id],
    enabled: !esNuevo,
    queryFn: async () => (await apiClient.get<Vehiculo>(`/admin/vehiculos/${id}`)).data,
  });
  const { data: agentes } = useQuery({
    queryKey: ['vehiculos-agentes-opciones'],
    queryFn: async () => (await apiClient.get<AgenteOpcion[]>('/admin/vehiculos/agentes')).data,
  });

  const [editando, setEditando] = useState(esNuevo);
  const [form, setForm] = useState<FormVehiculo>(FORM_VACIO);
  const [cargado, setCargado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (vehiculo && !cargado) {
      setForm(formDesdeVehiculo(vehiculo));
      setCargado(true);
    }
  }, [vehiculo, cargado]);

  // Tras crear, navigate() reutiliza esta misma instancia (misma ruta,
  // ahora con `id`) — sin esto, `editando` queda pegado en `true` (ver
  // comentario equivalente en PropiedadVer.tsx — bug real ya corregido ahí).
  useEffect(() => {
    if (!esNuevo && cargado) setEditando(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esNuevo, cargado]);

  function alternarCaracteristica(nombre: string) {
    setForm((actual) => ({
      ...actual,
      caracteristicas: actual.caracteristicas.includes(nombre) ? actual.caracteristicas.filter((c) => c !== nombre) : [...actual.caracteristicas, nombre],
    }));
  }

  const guardar = useMutation({
    mutationFn: async () => (esNuevo ? apiClient.post('/admin/vehiculos', dtoDesdeForm(form)) : apiClient.patch(`/admin/vehiculos/${id}`, dtoDesdeForm(form))),
    onSuccess: (respuesta) => {
      confirmarGuardado();
      if (esNuevo) {
        const nuevaId = (respuesta.data as { id: string }).id;
        setTimeout(() => navigate(`/vehiculos-admin/${nuevaId}`), 0);
      } else {
        setEditando(false);
      }
      // Diferido un macrotask — mismo criterio que PropiedadVer.tsx (bug
      // real de removeChild, intermitente, por la carrera entre este
      // refetch y el cambio de editando→false/navigate).
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['vehiculos'] });
        queryClient.invalidateQueries({ queryKey: ['vehiculo', id] });
      }, 0);
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo guardar el vehículo.')),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    guardar.mutate();
  }

  const [hayCambiosForm, confirmarGuardado] = useHayCambios(form, esNuevo || cargado);
  const haycambios = editando && hayCambiosForm;
  const puedeEditar = tienePermiso('vehiculos.editar');

  if (!esNuevo && !vehiculo) {
    return (
      <PaginaDocumento titulo="Vehículo" rutaVolver="/vehiculos-admin" etiquetaVolver="Volver a Vehículos" haycambios={false} resumen={null} acciones={null}>
        <p className="text-sm text-slate-400">Cargando…</p>
      </PaginaDocumento>
    );
  }

  return (
    <PaginaDocumento
      titulo={esNuevo ? 'Nuevo vehículo' : vehiculo!.titulo}
      rutaVolver="/vehiculos-admin"
      etiquetaVolver="Volver a Vehículos"
      haycambios={haycambios}
      resumen={
        !esNuevo && vehiculo ? (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Estado</span>
              <Badge tono={TONO_ESTADO[vehiculo.estado] ?? 'neutro'}>{ETIQUETA_ESTADO_VEHICULO[vehiculo.estado] ?? vehiculo.estado}</Badge>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Marca/Modelo</span>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {vehiculo.marca} {vehiculo.modelo} ({vehiculo.anio})
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Precio</span>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {vehiculo.moneda === 'DOP' ? 'RD$' : 'US$'} {Number(vehiculo.precio).toLocaleString('es-DO')}
              </span>
            </div>
          </>
        ) : null
      }
      acciones={
        editando ? (
          <>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" form="form-vehiculo" disabled={guardar.isPending} className="w-full">
              {guardar.isPending ? 'Guardando…' : esNuevo ? 'Crear vehículo' : 'Guardar cambios'}
            </Button>
            <Button type="button" variante="secundario" className="w-full" onClick={() => (esNuevo ? navigate('/vehiculos-admin') : setEditando(false))}>
              Cancelar
            </Button>
          </>
        ) : (
          <>
            {error && <p className="text-sm text-red-600">{error}</p>}
            {puedeEditar && (
              <Button type="button" className="w-full" onClick={() => setEditando(true)}>
                Editar
              </Button>
            )}
            <Button type="button" variante="secundario" className="w-full" onClick={() => navigate('/vehiculos-admin')}>
              Volver
            </Button>
          </>
        )
      }
    >
      {editando ? (
        <form id="form-vehiculo" onSubmit={onSubmit} className="space-y-4">
          <Card titulo="Datos del vehículo">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="veh-codigo" label="Código" value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} required />
              <FormField
                id="veh-titulo"
                label="Título"
                value={form.titulo}
                onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                placeholder="Ej. Toyota Corolla 2022 XLE"
                required
              />
              <FormField id="veh-marca" label="Marca" value={form.marca} onChange={(e) => setForm({ ...form, marca: e.target.value })} required />
              <FormField id="veh-modelo" label="Modelo" value={form.modelo} onChange={(e) => setForm({ ...form, modelo: e.target.value })} required />
              <FormField id="veh-anio" label="Año" type="number" min={1900} value={form.anio} onChange={(e) => setForm({ ...form, anio: e.target.value })} required />

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Tipo</label>
                <Select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                  {TIPOS_VEHICULO.map((t) => (
                    <option key={t} value={t}>
                      {ETIQUETA_TIPO_VEHICULO[t]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Condición</label>
                <Select value={form.condicion} onChange={(e) => setForm({ ...form, condicion: e.target.value })}>
                  {CONDICIONES_VEHICULO.map((c) => (
                    <option key={c} value={c}>
                      {ETIQUETA_CONDICION_VEHICULO[c]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Transmisión</label>
                <Select value={form.transmision} onChange={(e) => setForm({ ...form, transmision: e.target.value })}>
                  {TRANSMISIONES_VEHICULO.map((t) => (
                    <option key={t} value={t}>
                      {ETIQUETA_TRANSMISION_VEHICULO[t]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Combustible</label>
                <Select value={form.combustible} onChange={(e) => setForm({ ...form, combustible: e.target.value })}>
                  {COMBUSTIBLES_VEHICULO.map((c) => (
                    <option key={c} value={c}>
                      {ETIQUETA_COMBUSTIBLE_VEHICULO[c]}
                    </option>
                  ))}
                </Select>
              </div>

              <FormField id="veh-km" label="Kilometraje (opcional)" type="number" min={0} value={form.kilometraje} onChange={(e) => setForm({ ...form, kilometraje: e.target.value })} />
              <FormField id="veh-color" label="Color (opcional)" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
              <FormField id="veh-placa" label="Placa (opcional)" value={form.placa} onChange={(e) => setForm({ ...form, placa: e.target.value })} />
              <FormField id="veh-chasis" label="Chasis / VIN (opcional)" value={form.chasis} onChange={(e) => setForm({ ...form, chasis: e.target.value })} />

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Estado</label>
                <Select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                  {ESTADOS_VEHICULO.map((es) => (
                    <option key={es} value={es}>
                      {ETIQUETA_ESTADO_VEHICULO[es]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Precio</label>
                <div className="flex">
                  <Select className="!w-auto rounded-r-none border-r-0" value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
                    <option value="USD">US$</option>
                    <option value="DOP">RD$</option>
                  </Select>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.precio}
                    onChange={(e) => setForm({ ...form, precio: e.target.value })}
                    className="w-full rounded-r-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <FormField id="veh-ubicacion" label="Ubicación" value={form.ubicacion} onChange={(e) => setForm({ ...form, ubicacion: e.target.value })} required />

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Agente (opcional)</label>
                <Select value={form.agenteId} onChange={(e) => setForm({ ...form, agenteId: e.target.value })}>
                  <option value="">Sin asignar</option>
                  {agentes?.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={form.destacado} onChange={(e) => setForm({ ...form, destacado: e.target.checked })} className="rounded border-slate-300" />
                Destacado en el portal
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={form.visibleEnPortal} onChange={(e) => setForm({ ...form, visibleEnPortal: e.target.checked })} className="rounded border-slate-300" />
                Visible en el portal público
              </label>
            </div>

            <div className="mt-4 flex flex-col gap-1">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Descripción (opcional)</label>
              <textarea
                value={form.descripcion}
                onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                rows={4}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Características</span>
              <div className="flex flex-wrap gap-2">
                {CARACTERISTICAS_SUGERIDAS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => alternarCaracteristica(c)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      form.caracteristicas.includes(c)
                        ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-500 dark:bg-teal-950/30 dark:text-teal-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <GaleriaImagenes valores={form.imagenes} onChange={(imagenes) => setForm({ ...form, imagenes })} label="Fotos del vehículo" />
            </div>
          </Card>
        </form>
      ) : (
        vehiculo && (
          <Card titulo="Datos del vehículo">
            <div className="grid gap-4 sm:grid-cols-2">
              <Detalle label="Marca/Modelo" valor={`${vehiculo.marca} ${vehiculo.modelo}`} />
              <Detalle label="Año" valor={vehiculo.anio.toString()} />
              <Detalle label="Tipo" valor={ETIQUETA_TIPO_VEHICULO[vehiculo.tipo] ?? vehiculo.tipo} />
              <Detalle label="Condición" valor={ETIQUETA_CONDICION_VEHICULO[vehiculo.condicion] ?? vehiculo.condicion} />
              <Detalle label="Transmisión" valor={ETIQUETA_TRANSMISION_VEHICULO[vehiculo.transmision] ?? vehiculo.transmision} />
              <Detalle label="Combustible" valor={ETIQUETA_COMBUSTIBLE_VEHICULO[vehiculo.combustible] ?? vehiculo.combustible} />
              {vehiculo.kilometraje != null && <Detalle label="Kilometraje" valor={`${vehiculo.kilometraje.toLocaleString('es-DO')} km`} />}
              {vehiculo.color && <Detalle label="Color" valor={vehiculo.color} />}
              {vehiculo.placa && <Detalle label="Placa" valor={vehiculo.placa} />}
              <Detalle label="Ubicación" valor={vehiculo.ubicacion} />
              <Detalle label="Agente" valor={vehiculo.agente?.nombre ?? 'Sin asignar'} />
            </div>
            {vehiculo.descripcion && (
              <div className="mt-4">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Descripción</span>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{vehiculo.descripcion}</p>
              </div>
            )}
            {vehiculo.caracteristicas.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {vehiculo.caracteristicas.map((c) => (
                  <span key={c} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {c}
                  </span>
                ))}
              </div>
            )}
            {vehiculo.imagenes.length > 0 && (
              <div className="mt-4 grid grid-cols-4 gap-2">
                {vehiculo.imagenes.map((img) => (
                  <img key={img.id} src={img.imagen} alt="" className="aspect-square rounded-lg object-cover" />
                ))}
              </div>
            )}
          </Card>
        )
      )}
    </PaginaDocumento>
  );
}

function Detalle({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</span>
      <span className="text-sm text-slate-900 dark:text-slate-100">{valor}</span>
    </div>
  );
}
