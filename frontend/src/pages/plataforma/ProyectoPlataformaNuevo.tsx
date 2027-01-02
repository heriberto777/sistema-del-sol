import { FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { platformApiClient } from '../../lib/platform-api-client';
import { mensajeErrorApi } from '../../lib/mensaje-error-api';
import { PaginaDocumento } from '../../components/molecules/PaginaDocumento/PaginaDocumento';
import { Card } from '../../components/atoms/Card/Card';
import { Button } from '../../components/atoms/Button/Button';
import { Select } from '../../components/atoms/Select/Select';
import { FormField } from '../../components/molecules/FormField/FormField';
import { useHayCambios } from '../../hooks/useHayCambios';

const ESTADOS = ['PLANIFICADO', 'EN_CURSO', 'PAUSADO', 'TERMINADO', 'CANCELADO'] as const;

export function ProyectoPlataformaNuevo() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [cliente, setCliente] = useState('');
  const [responsable, setResponsable] = useState('');
  const [presupuesto, setPresupuesto] = useState('');
  const [estado, setEstado] = useState<(typeof ESTADOS)[number]>('PLANIFICADO');
  const [error, setError] = useState<string | null>(null);

  const crear = useMutation({
    mutationFn: async () =>
      (
        await platformApiClient.post<{ id: string }>('/platform/proyectos', {
          nombre,
          descripcion: descripcion || undefined,
          cliente: cliente || undefined,
          responsable: responsable || undefined,
          presupuesto: presupuesto ? Number(presupuesto) : undefined,
          estado,
        })
      ).data,
    onSuccess: (data) => {
      confirmarGuardado();
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['platform-proyectos'] });
        navigate(`/plataforma/proyectos/${data.id}`);
      }, 0);
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo crear el proyecto.')),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    crear.mutate();
  }

  const [haycambios, confirmarGuardado] = useHayCambios({ nombre, descripcion, cliente, responsable, presupuesto, estado });

  return (
    <PaginaDocumento
      titulo="Nuevo proyecto"
      rutaVolver="/plataforma/proyectos"
      etiquetaVolver="Volver a Proyectos"
      haycambios={haycambios}
      resumen={
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Proyecto</span>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{nombre || 'Sin nombre'}</span>
        </div>
      }
      acciones={
        <>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" form="form-nuevo-proyecto" disabled={crear.isPending} className="w-full">
            {crear.isPending ? 'Creando…' : 'Crear proyecto'}
          </Button>
          <Button type="button" variante="secundario" className="w-full" onClick={() => navigate('/plataforma/proyectos')}>
            Cancelar
          </Button>
        </>
      }
    >
      <form id="form-nuevo-proyecto" onSubmit={onSubmit} className="space-y-4">
        <Card titulo="Datos del proyecto">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="nombre" label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <div className="flex flex-col gap-1">
              <label htmlFor="estado" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Estado
              </label>
              <Select id="estado" value={estado} onChange={(e) => setEstado(e.target.value as (typeof ESTADOS)[number])}>
                {ESTADOS.map((valor) => (
                  <option key={valor} value={valor}>
                    {valor.replace('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <FormField
              id="cliente"
              label="Cliente (opcional)"
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              placeholder="Nombre de la empresa o persona"
            />
            <FormField
              id="responsable"
              label="Responsable (opcional)"
              value={responsable}
              onChange={(e) => setResponsable(e.target.value)}
            />
            <FormField
              id="presupuesto"
              label="Presupuesto (opcional)"
              type="number"
              value={presupuesto}
              onChange={(e) => setPresupuesto(e.target.value)}
            />
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label htmlFor="descripcion" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Descripción (opcional)
              </label>
              <textarea
                id="descripcion"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-sol-500 focus:ring-2 focus:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
              />
            </div>
          </div>
        </Card>
      </form>
    </PaginaDocumento>
  );
}
