import { VehiculosConfigPanel } from '../../components/organisms/VehiculosConfigPanel/VehiculosConfigPanel';
import { RequierePermiso } from '../../components/organisms/RequierePermiso/RequierePermiso';
import { VolverAConfiguracion } from '../../components/molecules/VolverAConfiguracion/VolverAConfiguracion';

export function VehiculosConfiguracion() {
  return (
    <div className="space-y-4">
      <VolverAConfiguracion />
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Portal de Vehículos</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Plantilla y personalización del catálogo público de vehículos.</p>
      </div>
      <RequierePermiso permiso="admin.configuracion">
        <VehiculosConfigPanel />
      </RequierePermiso>
    </div>
  );
}
