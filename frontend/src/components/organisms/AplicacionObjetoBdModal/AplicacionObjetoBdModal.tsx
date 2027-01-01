import { FormEvent, useState } from 'react';
import { Modal } from '../../molecules/Modal/Modal';
import { FormField } from '../../molecules/FormField/FormField';
import { Button } from '../../atoms/Button/Button';

interface AplicacionObjetoBdModalProps {
  valoresIniciales?: { nombre: string; tipo: string; uso: string; esquema: string; descripcion: string };
  guardando: boolean;
  error: string | null;
  onGuardar: (valores: { nombre: string; tipo: string; uso: string; esquema?: string; descripcion?: string }) => void;
  onCerrar: () => void;
}

/** Alta/edición rápida embebida en el detalle de la aplicación — Objeto de BD no tiene ruta propia (decisión de clarify). */
export function AplicacionObjetoBdModal({ valoresIniciales, guardando, error, onGuardar, onCerrar }: AplicacionObjetoBdModalProps) {
  const [nombre, setNombre] = useState(valoresIniciales?.nombre ?? '');
  const [tipo, setTipo] = useState(valoresIniciales?.tipo ?? '');
  const [uso, setUso] = useState(valoresIniciales?.uso ?? '');
  const [esquema, setEsquema] = useState(valoresIniciales?.esquema ?? '');
  const [descripcion, setDescripcion] = useState(valoresIniciales?.descripcion ?? '');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    onGuardar({ nombre, tipo, uso, esquema: esquema || undefined, descripcion: descripcion || undefined });
  }

  return (
    <Modal titulo={valoresIniciales ? 'Editar objeto de BD' : 'Nuevo objeto de BD'} onClose={onCerrar}>
      <form onSubmit={onSubmit} className="space-y-3">
        <FormField id="objeto-nombre" label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        <FormField id="objeto-tipo" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} required placeholder="tabla, vista, procedimiento almacenado…" />
        <FormField id="objeto-uso" label="Uso" value={uso} onChange={(e) => setUso(e.target.value)} required placeholder="READ, WRITE, EXEC…" />
        <FormField id="objeto-esquema" label="Esquema (opcional)" value={esquema} onChange={(e) => setEsquema(e.target.value)} />
        <div className="flex flex-col gap-1">
          <label htmlFor="objeto-descripcion" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Descripción (opcional)
          </label>
          <textarea
            id="objeto-descripcion"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-sol-500 focus:ring-2 focus:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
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
