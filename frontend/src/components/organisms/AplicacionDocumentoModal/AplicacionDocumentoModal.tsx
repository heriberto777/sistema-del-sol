import { FormEvent, useState } from 'react';
import { Modal } from '../../molecules/Modal/Modal';
import { FormField } from '../../molecules/FormField/FormField';
import { Button } from '../../atoms/Button/Button';

interface AplicacionDocumentoModalProps {
  valoresIniciales?: { titulo: string; tipo: string; url: string; notas: string };
  guardando: boolean;
  error: string | null;
  onGuardar: (valores: { titulo: string; tipo: string; url: string; notas?: string }) => void;
  onCerrar: () => void;
}

/** Alta/edición rápida embebida en el detalle de la aplicación — Documento no tiene ruta propia (decisión de clarify). */
export function AplicacionDocumentoModal({ valoresIniciales, guardando, error, onGuardar, onCerrar }: AplicacionDocumentoModalProps) {
  const [titulo, setTitulo] = useState(valoresIniciales?.titulo ?? '');
  const [tipo, setTipo] = useState(valoresIniciales?.tipo ?? '');
  const [url, setUrl] = useState(valoresIniciales?.url ?? '');
  const [notas, setNotas] = useState(valoresIniciales?.notas ?? '');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    onGuardar({ titulo, tipo, url, notas: notas || undefined });
  }

  return (
    <Modal titulo={valoresIniciales ? 'Editar documento' : 'Nuevo documento'} onClose={onCerrar}>
      <form onSubmit={onSubmit} className="space-y-3">
        <FormField id="documento-titulo" label="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
        <FormField id="documento-tipo" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} required placeholder="manual, diagrama, runbook…" />
        <FormField id="documento-url" label="URL" value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://…" />
        <div className="flex flex-col gap-1">
          <label htmlFor="documento-notas" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Notas (opcional)
          </label>
          <textarea
            id="documento-notas"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-sol-500 focus:ring-2 focus:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            rows={2}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
