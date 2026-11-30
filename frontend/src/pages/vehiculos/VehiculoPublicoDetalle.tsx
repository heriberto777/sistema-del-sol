import { Link, useOutletContext, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../lib/api-client';
import { VehiculoPublico } from '../../types/vehiculos';
import { ContextoVehiculosPublica } from './VehiculosPublicaLayout';
import { useFavoritosVehiculos } from './useFavoritosVehiculos';
import { PLANTILLAS_VEHICULOS } from './plantillas';

export function VehiculoPublicoDetalle() {
  const { vehiculoId = '' } = useParams();
  const { subdominio, config } = useOutletContext<ContextoVehiculosPublica>();
  const { esFavorito, alternar } = useFavoritosVehiculos(subdominio);

  const { data: vehiculo, isLoading, isError } = useQuery({
    queryKey: ['vehiculos-publica-detalle', subdominio, vehiculoId],
    queryFn: async () => (await apiClient.get<VehiculoPublico>(`/vehiculos/${subdominio}/${vehiculoId}`)).data,
  });

  if (isLoading) return <p className="p-10 text-center text-sm opacity-60">Cargando…</p>;
  if (isError || !vehiculo) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16 text-center">
        <p className="text-lg font-semibold">Vehículo no encontrado</p>
        <Link to={`/vehiculos/${subdominio}`} className="mt-2 inline-block text-sm hover:underline" style={{ color: 'var(--tienda-color-acento)' }}>
          ‹ Volver al catálogo
        </Link>
      </div>
    );
  }

  const { Detalle } = PLANTILLAS_VEHICULOS[config.plantilla];
  return <Detalle config={config} subdominio={subdominio} vehiculo={vehiculo} esFavorito={esFavorito} onAlternarFavorito={alternar} />;
}
