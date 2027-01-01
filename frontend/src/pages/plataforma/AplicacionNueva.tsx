import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { platformApiClient } from '../../lib/platform-api-client';
import { mensajeErrorApi } from '../../lib/mensaje-error-api';
import { PaginaDocumento } from '../../components/molecules/PaginaDocumento/PaginaDocumento';
import { Card } from '../../components/atoms/Card/Card';
import { Button } from '../../components/atoms/Button/Button';
import { FormField } from '../../components/molecules/FormField/FormField';
import { SelectorMultipleConCrear } from '../../components/molecules/SelectorMultipleConCrear/SelectorMultipleConCrear';
import { useHayCambios } from '../../hooks/useHayCambios';

export function AplicacionNueva() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [repositorioUrl, setRepositorioUrl] = useState('');
  const [stackTecnico, setStackTecnico] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const { data: sugerenciasStack = [] } = useQuery({
    queryKey: ['platform-aplicaciones-stack-tecnico'],
    queryFn: async () => (await platformApiClient.get<string[]>('/platform/aplicaciones/valores-stack-tecnico')).data,
  });

  const crear = useMutation({
    mutationFn: async () =>
      (
        await platformApiClient.post<{ id: string }>('/platform/aplicaciones', {
          nombre,
          descripcion: descripcion || undefined,
          repositorioUrl: repositorioUrl || undefined,
          stackTecnico: stackTecnico.length > 0 ? stackTecnico : undefined,
        })
      ).data,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['platform-aplicaciones'] });
      confirmarGuardado();
      // Diferido un macrotask — ver useHayCambios.ts: el navigate() del
      // propio onSuccess no debe quedar bloqueado por el guard de "salir
      // sin guardar" de PaginaDocumento (mismo patrón que TenantNuevo.tsx).
      setTimeout(() => navigate(`/plataforma/aplicaciones/${data.id}`), 0);
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo crear la aplicación. Revisa que el nombre no esté repetido.')),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    crear.mutate();
  }

  const [haycambios, confirmarGuardado] = useHayCambios({ nombre, descripcion, repositorioUrl, stackTecnico });

  return (
    <PaginaDocumento
      titulo="Nueva aplicación"
      rutaVolver="/plataforma/aplicaciones"
      etiquetaVolver="Volver a Aplicaciones"
      haycambios={haycambios}
      resumen={
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Aplicación</span>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{nombre || 'Sin nombre'}</span>
        </div>
      }
      acciones={
        <>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" form="form-nueva-aplicacion" disabled={crear.isPending} className="w-full">
            {crear.isPending ? 'Creando…' : 'Crear aplicación'}
          </Button>
          <Button type="button" variante="secundario" className="w-full" onClick={() => navigate('/plataforma/aplicaciones')}>
            Cancelar
          </Button>
        </>
      }
    >
      <form id="form-nueva-aplicacion" onSubmit={onSubmit} className="space-y-4">
        <Card titulo="Datos de la aplicación">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="nombre" label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <div className="flex flex-col gap-1">
              <label htmlFor="stackTecnico" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Stack técnico (opcional)
              </label>
              <SelectorMultipleConCrear
                id="stackTecnico"
                valores={stackTecnico}
                onCambiar={setStackTecnico}
                sugerencias={sugerenciasStack}
                placeholder="Ej. NestJS, Prisma, PostgreSQL…"
              />
            </div>
            <div className="sm:col-span-2">
              <FormField
                id="repositorioUrl"
                label="URL del repositorio (opcional)"
                value={repositorioUrl}
                onChange={(e) => setRepositorioUrl(e.target.value)}
                placeholder="https://github.com/…"
              />
            </div>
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
