import { useEffect } from 'react';
import { Outlet, ScrollRestoration, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../lib/api-client';
import { useFavoritosVehiculos } from './useFavoritosVehiculos';
import { TemaPortalPublicoProvider, useTemaPortalPublico } from '../../portal-publico/TemaPortalPublicoContext';
import { ToggleTemaPortal } from '../../portal-publico/ToggleTemaPortal';
import { variablesCssTema, useCargarFuentesPortal, TemaPortalPublico, DefaultsTemaPlantilla } from '../../portal-publico/tema';

export type PlantillaVehiculosClave = 'CLASICO_LOTE' | 'CONCESIONARIO_PREMIUM' | 'LOTE_RAPIDO';

export interface ConfigVehiculosPublica {
  nombre: string;
  logo: string | null;
  plantilla: PlantillaVehiculosClave;
  banner?: string;
  colorAcento?: string;
  whatsapp?: string;
  tema: TemaPortalPublico;
  bannerAnuncio: { mensajes: unknown[]; intervaloSegundos: number };
}

export interface ContextoVehiculosPublica {
  subdominio: string;
  config: ConfigVehiculosPublica;
}

const CLAVE_STORAGE_TEMA = 'sol_vehiculos_tema';

/** Defaults propios por plantilla — mismo criterio que InmobiliariaPublicaLayout. */
const DEFAULTS_POR_PLANTILLA: Record<PlantillaVehiculosClave, DefaultsTemaPlantilla> = {
  CLASICO_LOTE: {
    colorAcento: '#1d4ed8',
    colorFondo: '#f8fafc',
    colorSuperficie: '#ffffff',
    colorTexto: '#0f172a',
    fuenteDisplay: 'DM Sans',
    fuenteBody: 'DM Sans',
  },
  CONCESIONARIO_PREMIUM: {
    colorAcento: '#111827',
    colorFondo: '#ffffff',
    colorSuperficie: '#f8fafc',
    colorTexto: '#0f172a',
    fuenteDisplay: 'Manrope',
    fuenteBody: 'Manrope',
  },
  LOTE_RAPIDO: {
    colorAcento: '#ea580c',
    colorFondo: '#fff7ed',
    colorSuperficie: '#ffffff',
    colorTexto: '#1c1917',
    fuenteDisplay: 'Poppins',
    fuenteBody: 'Work Sans',
  },
};

/**
 * Envuelve el catálogo público del plugin Vehículos — mismo criterio
 * que InmobiliariaPublicaLayout: tema claro/oscuro propio (clave de
 * storage separada), nunca aplicado a `<html>`.
 */
export function VehiculosPublicaLayout() {
  return (
    <TemaPortalPublicoProvider claveStorage={CLAVE_STORAGE_TEMA}>
      <VehiculosPublicaLayoutInterno />
    </TemaPortalPublicoProvider>
  );
}

function VehiculosPublicaLayoutInterno() {
  const { subdominio = '' } = useParams();
  const { modo } = useTemaPortalPublico();
  const { favoritos } = useFavoritosVehiculos(subdominio);

  const { data: config, isLoading, isError } = useQuery({
    queryKey: ['vehiculos-publica-config', subdominio],
    queryFn: async () => (await apiClient.get<ConfigVehiculosPublica>(`/vehiculos/${subdominio}/config`)).data,
  });

  useEffect(() => {
    const html = document.documentElement;
    const teniaDarkDeAdmin = html.classList.contains('dark');
    html.classList.remove('dark');
    return () => {
      if (teniaDarkDeAdmin) html.classList.add('dark');
    };
  }, []);

  useCargarFuentesPortal(config ? [DEFAULTS_POR_PLANTILLA[config.plantilla].fuenteDisplay, DEFAULTS_POR_PLANTILLA[config.plantilla].fuenteBody] : []);

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Cargando…</div>;
  }
  if (isError || !config) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 text-center">
        <p className="text-lg font-semibold text-slate-700">Catálogo no encontrado</p>
        <p className="text-sm text-slate-400">Revisá el enlace — puede que ya no esté disponible.</p>
      </div>
    );
  }

  const defaults = DEFAULTS_POR_PLANTILLA[config.plantilla];
  const estilo = variablesCssTema(config.tema, defaults, modo);

  return (
    <div className={modo === 'oscuro' ? 'dark' : undefined} style={estilo}>
      <div
        className="min-h-screen"
        style={{ backgroundColor: 'var(--tienda-color-fondo)', color: 'var(--tienda-color-texto)', fontFamily: 'var(--tienda-fuente-body)' }}
      >
        <nav
          className="sticky top-0 z-40 border-b backdrop-blur"
          style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)', backgroundColor: 'color-mix(in srgb, var(--tienda-color-superficie) 92%, transparent)' }}
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-5 py-3.5">
            {config.logo ? (
              <img src={config.logo} alt="" className="h-8 max-w-[160px] object-contain" />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white"
                style={{ backgroundColor: 'var(--tienda-color-acento)' }}
              >
                {config.nombre.charAt(0).toUpperCase()}
              </span>
            )}
            <Link to={`/vehiculos/${subdominio}`} className="text-base font-semibold" style={{ fontFamily: 'var(--tienda-fuente-display)' }}>
              {config.nombre}
            </Link>
            <Link to={`/vehiculos/${subdominio}/favoritos`} className="ml-auto flex items-center gap-1.5 text-sm font-medium opacity-80 hover:opacity-100">
              <Heart size={16} />
              Favoritos
              {favoritos.length > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold text-white" style={{ backgroundColor: 'var(--tienda-color-acento)' }}>
                  {favoritos.length}
                </span>
              )}
            </Link>
            <ToggleTemaPortal className="opacity-70 hover:opacity-100" />
          </div>
        </nav>

        <Outlet context={{ subdominio, config } satisfies ContextoVehiculosPublica} />
        <ScrollRestoration />

        <footer className="mt-16 border-t py-8" style={{ borderColor: 'color-mix(in srgb, var(--tienda-color-texto) 12%, transparent)' }}>
          <div className="mx-auto max-w-6xl px-5 text-sm opacity-70">
            <p className="text-base font-semibold">{config.nombre}</p>
            <p className="mt-1 opacity-80">Catálogo de vehículos — Sistema del Sol.</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
