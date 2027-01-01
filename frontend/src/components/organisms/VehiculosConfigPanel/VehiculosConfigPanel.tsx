import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { apiClient } from '../../../lib/api-client';
import { mensajeErrorApi } from '../../../lib/mensaje-error-api';
import { CampoImagen } from '../../molecules/CampoImagen/CampoImagen';
import { Card } from '../../atoms/Card/Card';
import { Button } from '../../atoms/Button/Button';
import { FormField } from '../../molecules/FormField/FormField';
import { useAuth } from '../../../hooks/useAuth';

interface Configuracion {
  clave: string;
  valor: string;
}

const CLAVE_PLANTILLA = 'VEHICULOS_PLANTILLA';
const CLAVE_LOGO = 'VEHICULOS_LOGO';
const CLAVE_COLOR_ACENTO = 'VEHICULOS_COLOR_ACENTO';
const CLAVE_WHATSAPP = 'VEHICULOS_WHATSAPP';

const PLANTILLAS: { value: string; label: string; descripcion: string }[] = [
  { value: 'CLASICO_LOTE', label: 'Clásico Lote', descripcion: 'Grid denso con filtros persistentes — estilo marketplace tradicional de vehículos.' },
  { value: 'CONCESIONARIO_PREMIUM', label: 'Concesionario Premium', descripcion: 'Un vehículo destacado grande arriba, baja densidad — para pocas unidades de alto valor.' },
  { value: 'LOTE_RAPIDO', label: 'Lote Rápido', descripcion: 'Tarjetas tipo flyer con WhatsApp directo en cada una — para volumen de usados económicos.' },
];

export function VehiculosConfigPanel() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const [plantilla, setPlantilla] = useState('CLASICO_LOTE');
  const [logo, setLogo] = useState<string | null>(null);
  const [colorAcento, setColorAcento] = useState('#1d4ed8');
  const [whatsapp, setWhatsapp] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: configuraciones } = useQuery({
    queryKey: ['admin-configuraciones'],
    queryFn: async () => (await apiClient.get<Configuracion[]>('/admin/configuraciones')).data,
  });

  useEffect(() => {
    if (!configuraciones) return;
    const valor = (clave: string) => configuraciones.find((c) => c.clave === clave)?.valor ?? '';
    setPlantilla(valor(CLAVE_PLANTILLA) || 'CLASICO_LOTE');
    setLogo(valor(CLAVE_LOGO) || null);
    setColorAcento(valor(CLAVE_COLOR_ACENTO) || '#1d4ed8');
    setWhatsapp(valor(CLAVE_WHATSAPP));
  }, [configuraciones]);

  const guardar = useMutation({
    mutationFn: async () =>
      Promise.all([
        apiClient.put(`/admin/configuraciones/${CLAVE_PLANTILLA}`, { valor: plantilla }),
        apiClient.put(`/admin/configuraciones/${CLAVE_LOGO}`, { valor: logo ?? '' }),
        apiClient.put(`/admin/configuraciones/${CLAVE_COLOR_ACENTO}`, { valor: colorAcento }),
        apiClient.put(`/admin/configuraciones/${CLAVE_WHATSAPP}`, { valor: whatsapp }),
      ]),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['admin-configuraciones'] });
    },
    onError: (err) => setError(mensajeErrorApi(err, 'No se pudo guardar la personalización.')),
  });

  const subdominio = usuario?.tenant?.subdominio;
  const urlPortal = subdominio ? `${window.location.origin}/vehiculos/${subdominio}` : null;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">Portal público</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">Plantilla, logo, color y WhatsApp del catálogo público de vehículos.</p>
          </div>
          {urlPortal && (
            <a href={urlPortal} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-teal-700 hover:underline dark:text-teal-400">
              Ver portal <ExternalLink size={14} />
            </a>
          )}
        </div>
      </Card>

      <Card>
        <h3 className="mb-3 font-medium text-slate-900 dark:text-slate-100">Plantilla</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {PLANTILLAS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPlantilla(p.value)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                plantilla === p.value
                  ? 'border-teal-500 bg-teal-50 dark:border-teal-500 dark:bg-teal-950/30'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.label}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{p.descripcion}</p>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="mb-3 font-medium text-slate-900 dark:text-slate-100">Identidad</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoImagen valor={logo} onChange={setLogo} label="Logo del portal" />
          <FormField id="vehiculos-color-acento" label="Color de acento" type="color" value={colorAcento} onChange={(e) => setColorAcento(e.target.value)} className="h-10" />
          <FormField id="vehiculos-whatsapp" label="WhatsApp de contacto (opcional)" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="18095551234" />
        </div>
      </Card>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex justify-end">
        <Button onClick={() => guardar.mutate()} disabled={guardar.isPending}>
          {guardar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
    </div>
  );
}
