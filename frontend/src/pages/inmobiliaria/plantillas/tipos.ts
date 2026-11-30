import { PropiedadPublica } from '../../../types/inmobiliaria';
import { ConfigInmobiliariaPublica } from '../InmobiliariaPublicaLayout';

/**
 * Contrato de plantilla del portal público de Inmobiliaria — mismo
 * criterio que `pages/tienda/plantillas/tipos.ts` (ecommerce): el
 * contenedor (`PropiedadesPublico`/`PropiedadPublicoDetalle`) resuelve
 * TODOS los datos (fetch, filtros, favoritos, comparador) y cada
 * plantilla solo decide la PRESENTACIÓN — no hay fetch ni estado propio
 * dentro de una plantilla.
 */
export interface PropsBase {
  config: ConfigInmobiliariaPublica;
  subdominio: string;
}

export interface FiltrosListado {
  busqueda: string;
  operacion: string;
  tipo: string;
}

export interface PropsListado extends PropsBase {
  propiedades: PropiedadPublica[];
  total: number | undefined;
  isLoading: boolean;
  filtros: FiltrosListado;
  onFiltrosChange: (cambios: Partial<FiltrosListado>) => void;
  paginacion: { pagina: number; tamanoPagina: number; total: number; onCambiarPagina: (pagina: number) => void } | null;
  esFavorito: (id: string) => boolean;
  onAlternarFavorito: (id: string) => void;
  /** Hasta 4 — mismo límite que `ComparadorPropiedadesModal`. */
  seleccionComparar: string[];
  onAlternarComparar: (id: string) => void;
  onAbrirComparador: () => void;
  onLimpiarComparar: () => void;
}

export interface PropsDetalle extends PropsBase {
  propiedad: PropiedadPublica;
  esFavorito: (id: string) => boolean;
  onAlternarFavorito: (id: string) => void;
}

export interface PlantillaInmobiliaria {
  Listado: (props: PropsListado) => JSX.Element;
  Detalle: (props: PropsDetalle) => JSX.Element;
}
