import { Moon, Sun } from 'lucide-react';
import { useTemaPortalPublico } from './TemaPortalPublicoContext';

/**
 * Botón de ícono para cambiar el modo claro/oscuro de un portal público —
 * movido 1:1 desde `pages/tienda/ToggleTemaTienda.tsx` (que ahora envuelve
 * este componente). `className` deja que cada plantilla le pase el
 * color/opacidad que ya usa para sus otros links del menú.
 */
export function ToggleTemaPortal({ className }: { className?: string }) {
  const { modo, alternar } = useTemaPortalPublico();
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={modo === 'oscuro' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      title={modo === 'oscuro' ? 'Modo claro' : 'Modo oscuro'}
      className={className}
    >
      {modo === 'oscuro' ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  );
}
