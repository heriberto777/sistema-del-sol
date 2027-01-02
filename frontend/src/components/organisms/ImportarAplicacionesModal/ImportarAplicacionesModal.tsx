import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { platformApiClient } from '../../../lib/platform-api-client';
import { Button } from '../../atoms/Button/Button';
import { Badge } from '../../atoms/Badge/Badge';
import { mensajeErrorApi } from '../../../lib/mensaje-error-api';
import { parsearYValidarExcelAplicaciones, FilaAplicacionImportada } from '../../../lib/importar-aplicaciones-excel';
import { descargarBlob } from '../../../lib/descargar-archivo';

interface ResumenImportacion {
  creados: number;
  actualizados: number;
  errores: { fila: number; nombre: string; mensaje: string }[];
}

/**
 * Cargador de Aplicaciones desde Excel: el .xlsx se parsea y valida 100%
 * en el navegador (`parsearYValidarExcelAplicaciones`) antes de mandar
 * nada — recién al confirmar se envía el arreglo ya validado como JSON a
 * POST /platform/aplicaciones/importar (sin multer, mismo criterio que
 * ImportarClientesModal). `Aplicacion.nombre` es único: una fila cuyo
 * nombre ya existe en el catálogo ACTUALIZA esa aplicación en vez de
 * crear una duplicada.
 */
export function ImportarAplicacionesModal({ onImportado }: { onImportado: () => void }) {
  const [filas, setFilas] = useState<FilaAplicacionImportada[] | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [resumen, setResumen] = useState<ResumenImportacion | null>(null);
  const [descargandoPlantilla, setDescargandoPlantilla] = useState(false);

  async function descargarPlantilla() {
    setDescargandoPlantilla(true);
    try {
      const respuesta = await platformApiClient.get('/platform/aplicaciones/plantilla', { responseType: 'blob' });
      descargarBlob(respuesta.data, 'plantilla-aplicaciones.xlsx');
    } finally {
      setDescargandoPlantilla(false);
    }
  }

  async function elegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setResumen(null);
    setErrorArchivo(null);
    setFilas(null);
    try {
      const parseadas = await parsearYValidarExcelAplicaciones(archivo);
      setFilas(parseadas);
    } catch (err) {
      setErrorArchivo(mensajeErrorApi(err, 'No se pudo leer el archivo — ¿es un .xlsx válido?'));
    }
  }

  const importar = useMutation({
    mutationFn: async () => {
      const aplicaciones = (filas ?? []).map((f) => ({
        nombre: f.nombre,
        descripcion: f.descripcion,
        repositorioUrl: f.repositorioUrl,
        stackTecnico: f.stackTecnico,
        activo: f.activo,
      }));
      return (await platformApiClient.post<ResumenImportacion>('/platform/aplicaciones/importar', { aplicaciones })).data;
    },
    onSuccess: (data) => {
      setResumen(data);
      // Diferido a un macrotask separado — invalidar en el mismo tick que
      // setResumen swapea el subárbol del modal (tabla de preview → badges
      // de resumen) Y el de la tabla del listado (vacío → poblado) a la
      // vez, y React puede fallar el commit con "Failed to execute
      // 'removeChild' on 'Node'" (bug real, reproducido en vivo — mismo
      // patrón que ARCHITECTURE.md → "Auditoría UX: modal → página").
      setTimeout(() => onImportado(), 0);
    },
    onError: (err: unknown) => setErrorArchivo(mensajeErrorApi(err, 'No se pudo importar el archivo.')),
  });

  const filasConError = filas?.filter((f) => f.errores.length > 0) ?? [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Descargá la plantilla o subí un .xlsx con las mismas columnas: <strong>Nombre</strong> es la única
        obligatoria. Si el nombre de una fila coincide con una aplicación ya catalogada, se actualiza en vez de
        crear una duplicada.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variante="secundario" disabled={descargandoPlantilla} onClick={descargarPlantilla}>
          {descargandoPlantilla ? 'Generando…' : 'Descargar plantilla'}
        </Button>
      </div>

      <input
        type="file"
        accept=".xlsx"
        onChange={elegirArchivo}
        className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-sol-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-sol-700 hover:file:bg-sol-100 dark:text-slate-300 dark:file:bg-sol-900/30 dark:file:text-sol-300"
      />

      {errorArchivo && <p className="text-sm text-red-600">{errorArchivo}</p>}

      {filas && filas.length === 0 && <p className="text-sm text-amber-700 dark:text-amber-400">El archivo no tiene ninguna fila de datos.</p>}

      {filas && filas.length > 0 && !resumen && (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {filas.length} fila(s) — {filasConError.length > 0 ? (
              <span className="font-medium text-red-600">{filasConError.length} con error(es), corregí el archivo y volvé a subirlo</span>
            ) : (
              <span className="font-medium text-emerald-600">todas válidas</span>
            )}
          </p>

          <div className="max-h-80 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Nombre</th>
                  <th className="px-3 py-2 font-medium">Repositorio</th>
                  <th className="px-3 py-2 font-medium">Stack técnico</th>
                  <th className="px-3 py-2 font-medium">Activo</th>
                  <th className="px-3 py-2 font-medium">Errores</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filas.map((f, i) => (
                  <tr key={i} className={f.errores.length > 0 ? 'bg-red-50 dark:bg-red-950/30' : undefined}>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{f.nombre || '—'}</td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{f.repositorioUrl ?? '—'}</td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{f.stackTecnico?.join(', ') ?? '—'}</td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{f.activo === undefined ? '—' : f.activo ? 'Sí' : 'No'}</td>
                    <td className="px-3 py-2 text-red-600">{f.errores.join('; ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button
            type="button"
            disabled={filasConError.length > 0 || importar.isPending}
            onClick={() => importar.mutate()}
          >
            {importar.isPending ? 'Importando…' : `Confirmar importación (${filas.length} fila(s))`}
          </Button>
        </>
      )}

      {resumen && (
        <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex gap-2">
            <Badge tono="exito">{resumen.creados} creado(s)</Badge>
            <Badge tono="neutro">{resumen.actualizados} actualizado(s)</Badge>
            {resumen.errores.length > 0 && <Badge tono="peligro">{resumen.errores.length} error(es)</Badge>}
          </div>
          {resumen.errores.length > 0 && (
            <ul className="space-y-1 text-xs text-red-600">
              {resumen.errores.map((e, i) => (
                <li key={i}>
                  Fila {e.fila} ({e.nombre || 'sin nombre'}): {e.mensaje}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
