import { esDocumentoPosiblementeDesactualizado, MESES_DOCUMENTO_DESACTUALIZADO } from './documento-desactualizado.util';

function hace(meses: number, referencia: Date): Date {
  const fecha = new Date(referencia);
  fecha.setUTCMonth(fecha.getUTCMonth() - meses);
  return fecha;
}

describe('esDocumentoPosiblementeDesactualizado', () => {
  const ahora = new Date('2027-01-01T00:00:00Z');

  it('AC1 — marca cuando pasaron 6+ meses Y hay 3+ cambios posteriores', () => {
    const updatedAt = hace(7, ahora);
    const cambios = [hace(5, ahora), hace(4, ahora), hace(3, ahora)];

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, cambios, ahora)).toBe(true);
  });

  it('AC2 — no marca si pasaron 6+ meses pero hay menos de 3 cambios posteriores', () => {
    const updatedAt = hace(7, ahora);
    const cambios = [hace(5, ahora), hace(4, ahora)];

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, cambios, ahora)).toBe(false);
  });

  it('AC2 — no marca si no hay ningún cambio posterior, sin importar el tiempo pasado', () => {
    const updatedAt = hace(24, ahora);

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, [], ahora)).toBe(false);
  });

  it('AC3 — no marca si hay 3+ cambios posteriores pero pasaron menos de 6 meses', () => {
    const updatedAt = hace(2, ahora);
    const cambios = [hace(1, ahora), hace(1, ahora), hace(1, ahora)];

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, cambios, ahora)).toBe(false);
  });

  it('no marca cuando ninguna de las dos condiciones se cumple', () => {
    const updatedAt = hace(1, ahora);

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, [], ahora)).toBe(false);
  });

  it('borde exacto — justo en el límite de 6 meses con exactamente 3 cambios cuenta', () => {
    const updatedAt = new Date(ahora);
    updatedAt.setUTCMonth(updatedAt.getUTCMonth() - MESES_DOCUMENTO_DESACTUALIZADO);
    const cambios = [hace(5, ahora), hace(4, ahora), hace(3, ahora)];

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, cambios, ahora)).toBe(true);
  });

  it('borde — un día antes del límite de 6 meses no marca, aunque haya muchos cambios posteriores', () => {
    const updatedAt = hace(6, ahora);
    updatedAt.setUTCDate(updatedAt.getUTCDate() + 1); // justo un día antes de cumplir los 6 meses
    const cambios = [hace(5, ahora), hace(4, ahora), hace(3, ahora), hace(2, ahora)];

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, cambios, ahora)).toBe(false);
  });

  it('un cambio con la misma fecha exacta del documento no cuenta como posterior', () => {
    const updatedAt = hace(7, ahora);
    const cambios = [new Date(updatedAt), hace(5, ahora), hace(4, ahora)];

    expect(esDocumentoPosiblementeDesactualizado(updatedAt, cambios, ahora)).toBe(false);
  });
});
