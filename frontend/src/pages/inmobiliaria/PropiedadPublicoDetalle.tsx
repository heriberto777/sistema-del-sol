import { Link, useOutletContext, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../lib/api-client';
import { PropiedadPublica } from '../../types/inmobiliaria';
import { ContextoInmobiliariaPublica } from './InmobiliariaPublicaLayout';
import { useFavoritosPropiedades } from './useFavoritosPropiedades';
import { PLANTILLAS_INMOBILIARIA } from './plantillas';

export function PropiedadPublicoDetalle() {
  const { propiedadId = '' } = useParams();
  const { subdominio, config } = useOutletContext<ContextoInmobiliariaPublica>();
  const { esFavorito, alternar } = useFavoritosPropiedades(subdominio);

  const { data: propiedad, isLoading, isError } = useQuery({
    queryKey: ['inmobiliaria-publica-propiedad', subdominio, propiedadId],
    queryFn: async () => (await apiClient.get<PropiedadPublica>(`/inmobiliaria/${subdominio}/propiedades/${propiedadId}`)).data,
  });

  if (isLoading) return <p className="p-10 text-center text-sm opacity-60">Cargando…</p>;
  if (isError || !propiedad) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16 text-center">
        <p className="text-lg font-semibold">Propiedad no encontrada</p>
        <Link to={`/inmobiliaria/${subdominio}`} className="mt-2 inline-block text-sm hover:underline" style={{ color: 'var(--tienda-color-acento)' }}>
          ‹ Volver al catálogo
        </Link>
      </div>
    );
  }

  const { Detalle } = PLANTILLAS_INMOBILIARIA[config.plantilla];
  return <Detalle config={config} subdominio={subdominio} propiedad={propiedad} esFavorito={esFavorito} onAlternarFavorito={alternar} />;
}
