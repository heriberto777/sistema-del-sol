import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../lib/api-client';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PaginaResultado } from '../../types/pagina-resultado';
import { VehiculoPublico } from '../../types/vehiculos';
import { ContextoVehiculosPublica } from './VehiculosPublicaLayout';
import { useFavoritosVehiculos } from './useFavoritosVehiculos';
import { ComparadorVehiculosModal } from './ComparadorVehiculosModal';
import { PLANTILLAS_VEHICULOS } from './plantillas';
import { MAX_COMPARAR } from './plantillas/utilidades';

/**
 * Contenedor de DATOS del listado público — fetch, filtros, favoritos y
 * comparador viven acá, igual para cualquier plantilla; cada una solo
 * decide la presentación (ver `plantillas/tipos.ts`).
 */
export function VehiculosPublico() {
  const { subdominio, config } = useOutletContext<ContextoVehiculosPublica>();
  const { esFavorito, alternar } = useFavoritosVehiculos(subdominio);
  const [busqueda, setBusqueda] = useState('');
  const busquedaDebounced = useDebouncedValue(busqueda);
  const [marca, setMarca] = useState('');
  const [tipo, setTipo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [seleccionComparar, setSeleccionComparar] = useState<string[]>([]);
  const [comparadorAbierto, setComparadorAbierto] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['vehiculos-publica-listado', subdominio, pagina, busquedaDebounced, marca, tipo],
    queryFn: async () =>
      (
        await apiClient.get<PaginaResultado<VehiculoPublico>>(`/vehiculos/${subdominio}`, {
          params: { pagina, busqueda: busquedaDebounced || undefined, marca: marca || undefined, tipo: tipo || undefined },
        })
      ).data,
  });

  const vehiculos = data?.datos ?? [];

  function alternarComparar(id: string) {
    setSeleccionComparar((actual) => {
      if (actual.includes(id)) return actual.filter((x) => x !== id);
      if (actual.length >= MAX_COMPARAR) return actual;
      return [...actual, id];
    });
  }

  const { Listado } = PLANTILLAS_VEHICULOS[config.plantilla];

  return (
    <>
      <Listado
        config={config}
        subdominio={subdominio}
        vehiculos={vehiculos}
        total={data?.total}
        isLoading={isLoading}
        filtros={{ busqueda, marca, tipo }}
        onFiltrosChange={(cambios) => {
          if (cambios.busqueda !== undefined) setBusqueda(cambios.busqueda);
          if (cambios.marca !== undefined) setMarca(cambios.marca);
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

      {comparadorAbierto && <ComparadorVehiculosModal subdominio={subdominio} ids={seleccionComparar} onClose={() => setComparadorAbierto(false)} />}
    </>
  );
}
