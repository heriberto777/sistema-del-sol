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

const CLAVE_PLANTILLA = 'INMOBILIARIA_PLANTILLA';
const CLAVE_LOGO = 'INMOBILIARIA_LOGO';
const CLAVE_COLOR_ACENTO = 'INMOBILIARIA_COLOR_ACENTO';
const CLAVE_WHATSAPP = 'INMOBILIARIA_WHATSAPP';

const PLANTILLAS: { value: string; label: string; descripcion: string }[] = [
  { value: 'CLASICA', label: 'Clásica Portal', descripcion: 'Grid denso con filtros persistentes — estilo portal inmobiliario tradicional.' },
  { value: 'MODERNA', label: 'Moderna Minimal', descripcion: 'Baja densidad, tarjetas grandes — para pocas propiedades premium.' },
  { value: 'LUJO', label: 'Lujo Revista', descripcion: 'Vitrina editorial, fotos grandes, sin buscador prominente.' },
];

export function InmobiliariaConfigPanel() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const [plantilla, setPlantilla] = useState('CLASICA');
  const [logo, setLogo] = useState<string | null>(null);
  const [colorAcento, setColorAcento] = useState('#0d9488');
  const [whatsapp, setWhatsapp] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: configuraciones } = useQuery({
    queryKey: ['admin-configuraciones'],
    queryFn: async () => (await apiClient.get<Configuracion[]>('/admin/configuraciones')).data,
  });

  useEffect(() => {
    if (!configuraciones) return;
    const valor = (clave: string) => configuraciones.find((c) => c.clave === clave)?.valor ?? '';
    setPlantilla(valor(CLAVE_PLANTILLA) || 'CLASICA');
    setLogo(valor(CLAVE_LOGO) || null);
    setColorAcento(valor(CLAVE_COLOR_ACENTO) || '#0d9488');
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
  const urlPortal = subdominio ? `${window.location.origin}/inmobiliaria/${subdominio}` : null;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">Portal público</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">Plantilla, logo, color y WhatsApp del catálogo público de propiedades.</p>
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
          <FormField label="Color de acento">
            <input type="color" value={colorAcento} onChange={(e) => setColorAcento(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-700" />
          </FormField>
          <FormField label="WhatsApp de contacto (opcional)">
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="18095551234"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </FormField>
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
