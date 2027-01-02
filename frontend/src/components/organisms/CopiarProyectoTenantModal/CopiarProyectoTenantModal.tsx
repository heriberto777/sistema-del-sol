import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { platformApiClient } from '../../../lib/platform-api-client';
import { mensajeErrorApi } from '../../../lib/mensaje-error-api';
import { Button } from '../../atoms/Button/Button';
import { Select } from '../../atoms/Select/Select';

interface TenantOpcion {
  id: string;
  nombre: string;
}

interface ProyectoTenantOpcion {
  id: string;
  nombre: string;
  estado: string;
  presupuesto: string | null;
}

interface CopiarProyectoTenantModalProps {
  onCerrar: () => void;
  onCopiado: () => void;
}

export function CopiarProyectoTenantModal({ onCerrar, onCopiado }: CopiarProyectoTenantModalProps) {
  const [tenantId, setTenantId] = useState('');
  const [proyectoId, setProyectoId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: tenants = [] } = useQuery({
    queryKey: ['platform-proyectos-tenants-disponibles'],
    queryFn: async () => (await platformApiClient.get<TenantOpcion[]>('/platform/proyectos/tenants-disponibles')).data,
  });

  const { data: proyectosDelTenant = [] } = useQuery({
    queryKey: ['platform-proyectos-de-tenant', tenantId],
    queryFn: async () =>
      (await platformApiClient.get<ProyectoTenantOpcion[]>(`/platform/proyectos/tenants/${tenantId}/proyectos-disponibles`)).data,
    enabled: tenantId !== '',
  });

  const copiar = useMutation({
    mutationFn: async () => platformApiClient.post('/platform/proyectos/copiar-desde-tenant', { tenantId, proyectoId }),
    onSuccess: onCopiado,
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo copiar el proyecto.')),
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Elegí un tenant y uno de sus proyectos. Se crea una copia independiente en el catálogo de Plataforma — editar o
        borrar el proyecto original del tenant después no afecta esta copia.
      </p>

      <div className="flex flex-col gap-1">
        <label htmlFor="copiar-tenant" className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Tenant
        </label>
        <Select
          id="copiar-tenant"
          value={tenantId}
          onChange={(e) => {
            setTenantId(e.target.value);
            setProyectoId('');
          }}
        >
          <option value="">Elegí un tenant…</option>
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </Select>
      </div>

      {tenantId && (
        <div className="flex flex-col gap-1">
          <label htmlFor="copiar-proyecto" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Proyecto
          </label>
          <Select id="copiar-proyecto" value={proyectoId} onChange={(e) => setProyectoId(e.target.value)}>
            <option value="">Elegí un proyecto…</option>
            {proyectosDelTenant.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} ({p.estado.replace('_', ' ')})
              </option>
            ))}
          </Select>
          {proyectosDelTenant.length === 0 && <p className="text-xs text-slate-400">Este tenant no tiene proyectos todavía.</p>}
        </div>
      )}

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button variante="secundario" onClick={onCerrar}>
          Cancelar
        </Button>
        <Button disabled={!tenantId || !proyectoId || copiar.isPending} onClick={() => copiar.mutate()}>
          {copiar.isPending ? 'Copiando…' : 'Copiar'}
        </Button>
      </div>
    </div>
  );
}
