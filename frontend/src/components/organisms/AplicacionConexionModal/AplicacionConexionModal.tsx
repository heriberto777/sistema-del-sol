import { FormEvent, useState } from 'react';
import { Modal } from '../../molecules/Modal/Modal';
import { FormField } from '../../molecules/FormField/FormField';
import { Button } from '../../atoms/Button/Button';

export interface ConexionFormValores {
  nombre: string;
  tipo: string;
  entorno: string;
  host: string;
  variablesEntorno: string;
  notas: string;
}

interface AplicacionConexionModalProps {
  valoresIniciales?: Partial<ConexionFormValores>;
  guardando: boolean;
  error: string | null;
  onGuardar: (valores: {
    nombre: string;
    tipo: string;
    entorno: string;
    host?: string;
    variablesEntorno: string[];
    notas?: string;
  }) => void;
  onCerrar: () => void;
}

/** Alta/edición rápida embebida en el detalle de la aplicación — Conexión no tiene ruta propia (decisión de clarify). */
export function AplicacionConexionModal({ valoresIniciales, guardando, error, onGuardar, onCerrar }: AplicacionConexionModalProps) {
  const [nombre, setNombre] = useState(valoresIniciales?.nombre ?? '');
  const [tipo, setTipo] = useState(valoresIniciales?.tipo ?? '');
  const [entorno, setEntorno] = useState(valoresIniciales?.entorno ?? '');
  const [host, setHost] = useState(valoresIniciales?.host ?? '');
  const [variablesEntorno, setVariablesEntorno] = useState(valoresIniciales?.variablesEntorno ?? '');
  const [notas, setNotas] = useState(valoresIniciales?.notas ?? '');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    onGuardar({
      nombre,
      tipo,
      entorno,
      host: host || undefined,
      variablesEntorno: variablesEntorno
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      notas: notas || undefined,
    });
  }

  return (
    <Modal titulo={valoresIniciales ? 'Editar conexión' : 'Nueva conexión'} onClose={onCerrar}>
      <form onSubmit={onSubmit} className="space-y-3">
        <FormField id="conexion-nombre" label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        <FormField id="conexion-tipo" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} required placeholder="API REST, webhook, base de datos…" />
        <FormField id="conexion-entorno" label="Entorno" value={entorno} onChange={(e) => setEntorno(e.target.value)} required placeholder="producción, staging…" />
        <FormField id="conexion-host" label="Host (opcional)" value={host} onChange={(e) => setHost(e.target.value)} />
        <FormField
          id="conexion-variables"
          label="Variables de entorno (opcional, separadas por coma — solo nombres, nunca valores)"
          value={variablesEntorno}
          onChange={(e) => setVariablesEntorno(e.target.value)}
          placeholder="DATABASE_URL, API_KEY"
        />
        <div className="flex flex-col gap-1">
          <label htmlFor="conexion-notas" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Notas (opcional)
          </label>
          <textarea
            id="conexion-notas"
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
