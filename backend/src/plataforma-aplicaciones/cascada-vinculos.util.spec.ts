import { calcularCascada, type AristaVinculo } from './cascada-vinculos.util';

function arista(origenId: string, destinoId: string, nota: string | null = null): AristaVinculo {
  return { origenId, destinoId, origenNombre: `App ${origenId}`, destinoNombre: `App ${destinoId}`, nota };
}

describe('calcularCascada', () => {
  it('grafo lineal A->B->C: "saliente" desde A da B (1 salto) y C (2 saltos, transitivo)', () => {
    const aristas = [arista('A', 'B', 'vía su API'), arista('B', 'C')];

    const resultado = calcularCascada(aristas, 'A', 'saliente');

    expect(resultado).toEqual([
      { aplicacionId: 'B', nombre: 'App B', saltos: 1, camino: [{ aplicacionId: 'B', nombre: 'App B', nota: 'vía su API' }] },
      {
        aplicacionId: 'C',
        nombre: 'App C',
        saltos: 2,
        camino: [
          { aplicacionId: 'B', nombre: 'App B', nota: 'vía su API' },
          { aplicacionId: 'C', nombre: 'App C', nota: null },
        ],
      },
    ]);
  });

  it('grafo lineal A->B->C: "entrante" desde C da B (1 salto) y A (2 saltos, transitivo)', () => {
    const aristas = [arista('A', 'B'), arista('B', 'C')];

    const resultado = calcularCascada(aristas, 'C', 'entrante');

    expect(resultado.map((n) => n.aplicacionId)).toEqual(['B', 'A']);
    expect(resultado.map((n) => n.saltos)).toEqual([1, 2]);
  });

  it('ciclo A<->B no repite nodos ni entra en bucle infinito', () => {
    const aristas = [arista('A', 'B'), arista('B', 'A')];

    const resultado = calcularCascada(aristas, 'A', 'saliente');

    expect(resultado).toEqual([{ aplicacionId: 'B', nombre: 'App B', saltos: 1, camino: [{ aplicacionId: 'B', nombre: 'App B', nota: null }] }]);
  });

  it('una aplicación sin vínculos devuelve una lista vacía', () => {
    const aristas = [arista('A', 'B')];

    expect(calcularCascada(aristas, 'Z', 'saliente')).toEqual([]);
  });

  it('nunca incluye al propio nodo de inicio en el resultado', () => {
    const aristas = [arista('A', 'B'), arista('B', 'A')];

    const resultado = calcularCascada(aristas, 'A', 'saliente');

    expect(resultado.some((n) => n.aplicacionId === 'A')).toBe(false);
  });
});
