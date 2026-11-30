import { VehiculoPublico } from '../../../types/vehiculos';
import { ConfigVehiculosPublica } from '../VehiculosPublicaLayout';

/**
 * Contrato de plantilla del portal público de Vehículos — mismo criterio
 * que `pages/inmobiliaria/plantillas/tipos.ts`: el contenedor
 * (`VehiculosPublico`/`VehiculoPublicoDetalle`) resuelve TODOS los datos
 * y cada plantilla solo decide la PRESENTACIÓN.
 */
export interface PropsBase {
  config: ConfigVehiculosPublica;
  subdominio: string;
}

export interface FiltrosListado {
  busqueda: string;
  marca: string;
  tipo: string;
}

export interface PropsListado extends PropsBase {
  vehiculos: VehiculoPublico[];
  total: number | undefined;
  isLoading: boolean;
  filtros: FiltrosListado;
  onFiltrosChange: (cambios: Partial<FiltrosListado>) => void;
  paginacion: { pagina: number; tamanoPagina: number; total: number; onCambiarPagina: (pagina: number) => void } | null;
  esFavorito: (id: string) => boolean;
  onAlternarFavorito: (id: string) => void;
  seleccionComparar: string[];
  onAlternarComparar: (id: string) => void;
  onAbrirComparador: () => void;
  onLimpiarComparar: () => void;
}

export interface PropsDetalle extends PropsBase {
  vehiculo: VehiculoPublico;
  esFavorito: (id: string) => boolean;
  onAlternarFavorito: (id: string) => void;
}

export interface PlantillaVehiculos {
  Listado: (props: PropsListado) => JSX.Element;
  Detalle: (props: PropsDetalle) => JSX.Element;
}
