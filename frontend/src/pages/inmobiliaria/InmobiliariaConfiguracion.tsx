import { InmobiliariaConfigPanel } from '../../components/organisms/InmobiliariaConfigPanel/InmobiliariaConfigPanel';
import { RequierePermiso } from '../../components/organisms/RequierePermiso/RequierePermiso';
import { VolverAConfiguracion } from '../../components/molecules/VolverAConfiguracion/VolverAConfiguracion';

export function InmobiliariaConfiguracion() {
  return (
    <div className="space-y-4">
      <VolverAConfiguracion />
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Portal de Inmobiliaria</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Plantilla y personalización del catálogo público de propiedades.</p>
      </div>
      <RequierePermiso permiso="admin.configuracion">
        <InmobiliariaConfigPanel />
      </RequierePermiso>
    </div>
  );
}
