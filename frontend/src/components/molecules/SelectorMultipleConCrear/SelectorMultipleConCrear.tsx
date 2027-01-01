import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Plus } from 'lucide-react';

interface SelectorMultipleConCrearProps {
  id?: string;
  /** Valores ya seleccionados, en el orden en que se agregaron. */
  valores: string[];
  onCambiar: (valores: string[]) => void;
  /** Catálogo completo para filtrar localmente al escribir (ej. valores ya usados en otras aplicaciones). */
  sugerencias: string[];
  placeholder?: string;
}

/**
 * Selector de varios valores de texto libre a la vez: escribís para filtrar
 * las sugerencias ya existentes, elegís una, o presionás Enter/coma con un
 * texto que no está en la lista para crearlo ahí mismo — todo en el mismo
 * input, sin modal aparte (pensado para "Stack técnico" de Aplicacion, pero
 * genérico: no sabe nada de aplicaciones).
 */
export function SelectorMultipleConCrear({ id, valores, onCambiar, sugerencias, placeholder }: SelectorMultipleConCrearProps) {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);
  const contenedorRef = useRef<HTMLDivElement>(null);

  const textoNormalizado = texto.trim().toLowerCase();
  const yaSeleccionado = (valor: string) => valores.some((v) => v.toLowerCase() === valor.toLowerCase());
  const opciones = sugerencias.filter((s) => !yaSeleccionado(s) && (!textoNormalizado || s.toLowerCase().includes(textoNormalizado)));
  const coincideExacto = sugerencias.some((s) => s.toLowerCase() === textoNormalizado);

  useEffect(() => setResaltado(0), [texto, abierto]);

  useEffect(() => {
    if (!abierto) return;
    function onClickFuera(e: MouseEvent) {
      if (!contenedorRef.current?.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener('mousedown', onClickFuera);
    return () => document.removeEventListener('mousedown', onClickFuera);
  }, [abierto]);

  function agregar(valor: string) {
    const limpio = valor.trim();
    if (!limpio || yaSeleccionado(limpio)) {
      setTexto('');
      return;
    }
    onCambiar([...valores, limpio]);
    setTexto('');
  }

  function quitar(valor: string) {
    onCambiar(valores.filter((v) => v !== valor));
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      agregar(opciones[resaltado] ?? texto);
    } else if (e.key === 'Backspace' && texto === '' && valores.length > 0) {
      quitar(valores[valores.length - 1]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (opciones.length > 0) setResaltado((r) => (r + 1) % opciones.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (opciones.length > 0) setResaltado((r) => (r - 1 + opciones.length) % opciones.length);
    } else if (e.key === 'Escape') {
      setAbierto(false);
    }
  }

  const mostrarDesplegable = abierto && (opciones.length > 0 || texto.trim().length > 0);

  return (
    <div ref={contenedorRef} className="relative">
      <div
        onClick={() => setAbierto(true)}
        className="flex min-h-[2.5rem] w-full flex-wrap items-center gap-1.5 rounded-md border border-slate-300 px-2 py-1.5 focus-within:border-sol-500 focus-within:ring-2 focus-within:ring-sol-500/30 dark:border-slate-700 dark:bg-slate-900"
      >
        {valores.map((valor) => (
          <span
            key={valor}
            className="inline-flex items-center gap-1 rounded-full bg-sol-50 px-2.5 py-0.5 text-xs font-medium text-sol-700 dark:bg-sol-900/30 dark:text-sol-300"
          >
            {valor}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                quitar(valor);
              }}
              className="text-sol-500 hover:text-sol-700 dark:hover:text-sol-100"
              aria-label={`Quitar ${valor}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={onKeyDown}
          placeholder={valores.length === 0 ? (placeholder ?? 'Escribe para buscar o crear…') : ''}
          autoComplete="off"
          className="min-w-[8rem] flex-1 border-none bg-transparent py-0.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>
      {mostrarDesplegable && (
        <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          {opciones.map((op, i) => (
            <button
              key={op}
              type="button"
              onMouseEnter={() => setResaltado(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => agregar(op)}
              className={`block w-full px-3 py-2 text-left text-sm ${
                i === resaltado
                  ? 'bg-sol-50 text-sol-700 dark:bg-sol-900/30 dark:text-sol-300'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {op}
            </button>
          ))}
          {texto.trim().length > 0 && !coincideExacto && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => agregar(texto)}
              className="flex w-full items-center gap-1.5 border-t border-slate-100 px-3 py-2 text-left text-sm font-medium text-sol-600 hover:bg-sol-50 dark:border-slate-800 dark:text-sol-400 dark:hover:bg-sol-900/20"
            >
              <Plus size={14} /> Crear "{texto.trim()}"
            </button>
          )}
          {opciones.length === 0 && texto.trim().length === 0 && <p className="px-3 py-2 text-sm text-slate-400">Sin sugerencias</p>}
        </div>
      )}
    </div>
  );
}
