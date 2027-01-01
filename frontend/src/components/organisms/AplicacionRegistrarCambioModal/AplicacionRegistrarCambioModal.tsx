import { FormEvent, useState } from 'react';
import { Modal } from '../../molecules/Modal/Modal';
import { FormField } from '../../molecules/FormField/FormField';
import { Button } from '../../atoms/Button/Button';

interface OpcionSeleccionable {
  id: string;
  nombre: string;
}

interface AplicacionRegistrarCambioModalProps {
  objetosBd: OpcionSeleccionable[];
  conexiones: OpcionSeleccionable[];
  guardando: boolean;
  error: string | null;
  onGuardar: (valores: {
    version?: string;
    tipo: string;
    resumen: string;
    detalle?: string;
    notasRollback?: string;
    objetosBdIds: string[];
    conexionesIds: string[];
  }) => void;
  onCerrar: () => void;
}

function alternar(lista: string[], id: string): string[] {
  return lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];
}

/**
 * Alta rápida embebida en el detalle de la aplicación (bitácora) — la
 * bitácora en sí no es un documento editable, es un registro de un hecho
 * ya ocurrido, por eso el modal (excepción válida: alta rápida embebida
 * en un flujo ya abierto, no edición de una entidad con vida propia).
 */
export function AplicacionRegistrarCambioModal({
  objetosBd,
  conexiones,
  guardando,
  error,
  onGuardar,
  onCerrar,
}: AplicacionRegistrarCambioModalProps) {
  const [version, setVersion] = useState('');
  const [tipo, setTipo] = useState('');
  const [resumen, setResumen] = useState('');
  const [detalle, setDetalle] = useState('');
  const [notasRollback, setNotasRollback] = useState('');
  const [objetosBdIds, setObjetosBdIds] = useState<string[]>([]);
  const [conexionesIds, setConexionesIds] = useState<string[]>([]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    onGuardar({
      version: version || undefined,
      tipo,
      resumen,
      detalle: detalle || undefined,
      notasRollback: notasRollback || undefined,
      objetosBdIds,
      conexionesIds,
    });
  }

  return (
    <Modal titulo="Registrar cambio" onClose={onCerrar} ancho="xl">
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField id="cambio-tipo" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} required placeholder="feature, fix, hotfix, refactor…" />
          <FormField id="cambio-version" label="Versión (opcional)" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="v1.2.0" />
        </div>
        <FormField id="cambio-resumen" label="Resumen" value={resumen} onChange={(e) => setResumen(e.target.value)} required />
        <div className="flex flex-col gap-1">
          <label htmlFor="cambio-detalle" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Detalle (opcional)
          </label>
          <textarea
            id="cambio-detalle"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-sol-500 focus:ring-2 focus:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            rows={3}
            value={detalle}
            onChange={(e) => setDetalle(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="cambio-rollback" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Notas de rollback (opcional)
          </label>
          <textarea
            id="cambio-rollback"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-sol-500 focus:ring-2 focus:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            rows={2}
            value={notasRollback}
            onChange={(e) => setNotasRollback(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">Objetos de BD tocados (opcional)</p>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              {objetosBd.length === 0 && <p className="text-xs text-slate-400">Sin objetos de BD registrados todavía.</p>}
              {objetosBd.map((objeto) => (
                <label key={objeto.id} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={objetosBdIds.includes(objeto.id)}
                    onChange={() => setObjetosBdIds((prev) => alternar(prev, objeto.id))}
                  />
                  {objeto.nombre}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">Conexiones tocadas (opcional)</p>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              {conexiones.length === 0 && <p className="text-xs text-slate-400">Sin conexiones registradas todavía.</p>}
              {conexiones.map((conexion) => (
                <label key={conexion.id} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={conexionesIds.includes(conexion.id)}
                    onChange={() => setConexionesIds((prev) => alternar(prev, conexion.id))}
                  />
                  {conexion.nombre}
                </label>
              ))}
            </div>
          </div>
        </div>

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={guardando}>
            {guardando ? 'Registrando…' : 'Registrar cambio'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
