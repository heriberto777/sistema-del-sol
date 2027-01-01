import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

export type ModoPortalPublico = 'claro' | 'oscuro';

interface TemaPortalPublicoState {
  modo: ModoPortalPublico;
  alternar: () => void;
}

const TemaPortalPublicoContext = createContext<TemaPortalPublicoState | null>(null);

/**
 * Modo claro/oscuro de un portal público (Tienda Online, Inmobiliaria,
 * Vehículos…) — movido 1:1 desde `pages/tienda/TiendaTemaContext.tsx`
 * (que ahora envuelve este contexto con la clave `sol_tienda_tema` de
 * siempre, para no romper nada existente).
 *
 * `claveStorage` es DELIBERADAMENTE parametrizable: cada vertical guarda
 * su propia preferencia (`sol_tienda_tema`, `sol_inmobiliaria_tema`, …) —
 * sin esto, un comprador que visita el portal de Inmobiliaria y luego la
 * Tienda Online del mismo tenant (u otro) arrastraría la preferencia de
 * un portal al otro sin haberla elegido ahí.
 */
function modoInicial(claveStorage: string): ModoPortalPublico {
  try {
    const guardado = localStorage.getItem(claveStorage);
    if (guardado === 'claro' || guardado === 'oscuro') return guardado;
  } catch {
    // localStorage puede no estar disponible (navegación privada) — cae a la preferencia del sistema.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

/** Provisto una sola vez en el layout raíz del portal — cubre todas sus rutas públicas. */
export function TemaPortalPublicoProvider({ claveStorage, children }: { claveStorage: string; children: ReactNode }) {
  const [modo, setModo] = useState<ModoPortalPublico>(() => modoInicial(claveStorage));

  useEffect(() => {
    try {
      localStorage.setItem(claveStorage, modo);
    } catch {
      // Se pierde la persistencia entre visitas, no rompe la sesión actual.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo]);

  const valor = useMemo<TemaPortalPublicoState>(
    () => ({ modo, alternar: () => setModo((m) => (m === 'claro' ? 'oscuro' : 'claro')) }),
    [modo],
  );

  return <TemaPortalPublicoContext.Provider value={valor}>{children}</TemaPortalPublicoContext.Provider>;
}

export function useTemaPortalPublico(): TemaPortalPublicoState {
  const ctx = useContext(TemaPortalPublicoContext);
  if (!ctx) throw new Error('useTemaPortalPublico debe usarse dentro de TemaPortalPublicoProvider');
  return ctx;
}
