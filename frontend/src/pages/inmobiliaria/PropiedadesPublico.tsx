import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../lib/api-client';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PaginaResultado } from '../../types/pagina-resultado';
import { PropiedadPublica } from '../../types/inmobiliaria';
import { ContextoInmobiliariaPublica } from './InmobiliariaPublicaLayout';
import { useFavoritosPropiedades } from './useFavoritosPropiedades';
import { ComparadorPropiedadesModal } from './ComparadorPropiedadesModal';
import { PLANTILLAS_INMOBILIARIA } from './plantillas';
import { MAX_COMPARAR } from './plantillas/utilidades';

/**
 * Contenedor de DATOS del listado público — fetch, filtros, favoritos y
 * comparador viven acá, igual para cualquier plantilla; cada una solo
 * decide la presentación (ver `plantillas/tipos.ts`).
 */
export function PropiedadesPublico() {
  const { subdominio, config } = useOutletContext<ContextoInmobiliariaPublica>();
  const { esFavorito, alternar } = useFavoritosPropiedades(subdominio);
  const [busqueda, setBusqueda] = useState('');
  const busquedaDebounced = useDebouncedValue(busqueda);
  const [operacion, setOperacion] = useState('');
  const [tipo, setTipo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [seleccionComparar, setSeleccionComparar] = useState<string[]>([]);
  const [comparadorAbierto, setComparadorAbierto] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['inmobiliaria-publica-propiedades', subdominio, pagina, busquedaDebounced, operacion, tipo],
    queryFn: async () =>
      (
        await apiClient.get<PaginaResultado<PropiedadPublica>>(`/inmobiliaria/${subdominio}/propiedades`, {
          params: { pagina, busqueda: busquedaDebounced || undefined, operacion: operacion || undefined, tipo: tipo || undefined },
        })
      ).data,
  });

  const propiedades = data?.datos ?? [];

  function alternarComparar(id: string) {
    setSeleccionComparar((actual) => {
      if (actual.includes(id)) return actual.filter((x) => x !== id);
      if (actual.length >= MAX_COMPARAR) return actual;
      return [...actual, id];
    });
  }

  const { Listado } = PLANTILLAS_INMOBILIARIA[config.plantilla];

  return (
    <>
      <Listado
        config={config}
        subdominio={subdominio}
        propiedades={propiedades}
        total={data?.total}
        isLoading={isLoading}
        filtros={{ busqueda, operacion, tipo }}
        onFiltrosChange={(cambios) => {
          if (cambios.busqueda !== undefined) setBusqueda(cambios.busqueda);
          if (cambios.operacion !== undefined) setOperacion(cambios.operacion);
          if (cambios.tipo !== undefined) setTipo(cambios.tipo);
          setPagina(1);
        }}
        paginacion={data ? { pagina: data.pagina, tamanoPagina: data.tamanoPagina, total: data.total, onCambiarPagina: setPagina } : null}
        esFavorito={esFavorito}
        onAlternarFavorito={alternar}
        seleccionComparar={seleccionComparar}
        onAlternarComparar={alternarComparar}
        onAbrirComparador={() => setComparadorAbierto(true)}
        onLimpiarComparar={() => setSeleccionComparar([])}
      />

      {comparadorAbierto && <ComparadorPropiedadesModal subdominio={subdominio} ids={seleccionComparar} onClose={() => setComparadorAbierto(false)} />}
    </>
  );
}
