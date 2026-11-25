import { ReactNode } from 'react';
import { ModoPortalPublico, TemaPortalPublicoProvider, useTemaPortalPublico } from '../../portal-publico/TemaPortalPublicoContext';

/**
 * Wrapper delgado sobre el contexto de tema COMPARTIDO
 * (`portal-publico/TemaPortalPublicoContext`) — fija la clave de storage
 * propia de la Tienda Online (`sol_tienda_tema`, la misma de siempre) y
 * re-exporta con los mismos nombres que usaban las 17 plantillas, para no
 * tener que tocar ninguna de ellas.
 */
export type ModoTiendaTema = ModoPortalPublico;

// Clave propia — DELIBERADAMENTE separada de `sol_tema` (ThemeContext del
// panel admin) y de la clave de cualquier otro portal público (ver
// `TemaPortalPublicoContext`). Antes de esto, la tienda pública no tenía
// tema propio: las páginas "shell" reaccionaban al `dark` global del
// admin — reportado como "salen selecciones en claro y oscuro".
const CLAVE_STORAGE = 'sol_tienda_tema';

/** Provisto una sola vez en `TiendaLayout`, cubre las 7 rutas de tienda. */
export function TiendaTemaProvider({ children }: { children: ReactNode }) {
  return <TemaPortalPublicoProvider claveStorage={CLAVE_STORAGE}>{children}</TemaPortalPublicoProvider>;
}

export const useTiendaTema = useTemaPortalPublico;
