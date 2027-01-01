export const MESES_DOCUMENTO_DESACTUALIZADO = 6;
export const CAMBIOS_MINIMOS_DOCUMENTO_DESACTUALIZADO = 3;

export function esDocumentoPosiblementeDesactualizado(
  documentoUpdatedAt: Date,
  fechasCambios: Date[],
  ahora: Date = new Date(),
): boolean {
  const limite = new Date(documentoUpdatedAt);
  limite.setUTCMonth(limite.getUTCMonth() + MESES_DOCUMENTO_DESACTUALIZADO);
  if (ahora < limite) return false;

  const cambiosPosteriores = fechasCambios.filter((fecha) => fecha > documentoUpdatedAt).length;
  return cambiosPosteriores >= CAMBIOS_MINIMOS_DOCUMENTO_DESACTUALIZADO;
}
