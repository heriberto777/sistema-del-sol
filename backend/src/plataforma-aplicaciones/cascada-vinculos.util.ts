/**
 * Función pura, sin DI — recibe TODOS los vínculos del catálogo ya cargados
 * y calcula la cascada transitiva de impacto para una aplicación, sin tocar
 * Prisma ni la red. Ver spec aplicaciones-vinculo-app-a-app, AC4/AC5.
 */

export interface AristaVinculo {
  origenId: string;
  destinoId: string;
  origenNombre: string;
  destinoNombre: string;
  nota: string | null;
}

export interface NodoCascada {
  aplicacionId: string;
  nombre: string;
  /** 1 = vínculo directo, 2+ = transitivo (distancia mínima en el grafo) */
  saltos: number;
  /** Cadena desde el nodo de inicio (exclusivo) hasta este nodo (inclusive) */
  camino: Array<{ aplicacionId: string; nombre: string; nota: string | null }>;
}

/**
 * 'saliente' = "de qué depende" (sigue origenId -> destinoId).
 * 'entrante' = "quién depende de esta" (sigue destinoId -> origenId, invertido).
 *
 * BFS para que `saltos` sea la distancia mínima; un `visitados` global por
 * recorrido evita entrar en bucle infinito ante un ciclo (A depende de B,
 * B depende de A) y nunca repite una aplicación ya alcanzada por un camino
 * más corto.
 */
export function calcularCascada(
  aristas: AristaVinculo[],
  aplicacionIdInicio: string,
  direccion: 'saliente' | 'entrante',
): NodoCascada[] {
  const adyacencia = new Map<string, Array<{ hacia: string; nombreHacia: string; nota: string | null }>>();
  for (const arista of aristas) {
    const desde = direccion === 'saliente' ? arista.origenId : arista.destinoId;
    const hacia = direccion === 'saliente' ? arista.destinoId : arista.origenId;
    const nombreHacia = direccion === 'saliente' ? arista.destinoNombre : arista.origenNombre;
    if (!adyacencia.has(desde)) adyacencia.set(desde, []);
    adyacencia.get(desde)!.push({ hacia, nombreHacia, nota: arista.nota });
  }

  const resultado: NodoCascada[] = [];
  const visitados = new Set<string>([aplicacionIdInicio]);
  let frontera: Array<{ aplicacionId: string; camino: NodoCascada['camino'] }> = [{ aplicacionId: aplicacionIdInicio, camino: [] }];
  let saltos = 0;

  while (frontera.length > 0) {
    saltos += 1;
    const siguienteFrontera: typeof frontera = [];
    for (const nodo of frontera) {
      const vecinos = adyacencia.get(nodo.aplicacionId) ?? [];
      for (const vecino of vecinos) {
        if (visitados.has(vecino.hacia)) continue;
        visitados.add(vecino.hacia);
        const camino = [...nodo.camino, { aplicacionId: vecino.hacia, nombre: vecino.nombreHacia, nota: vecino.nota }];
        resultado.push({ aplicacionId: vecino.hacia, nombre: vecino.nombreHacia, saltos, camino });
        siguienteFrontera.push({ aplicacionId: vecino.hacia, camino });
      }
    }
    frontera = siguienteFrontera;
  }

  return resultado;
}
