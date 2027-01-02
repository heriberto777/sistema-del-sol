import { connect } from 'net';

export type ResultadoVerificacionConexion = { estado: 'OK' | 'FALLO'; nota: string | null };

const TIMEOUT_MS_DEFAULT = 5000;

/**
 * Health check de red básico (solo alcance — nunca autenticación real, nunca
 * usa un secreto) contra `host`: si parece una URL usa HTTP; si parece
 * `host:puerto` usa un socket TCP crudo; si no matchea ninguno de los dos,
 * devuelve `null` — no verificable automáticamente (ver spec
 * aplicaciones-healthcheck-conexiones, §Behaviour y Points to clarify).
 * Cualquier respuesta HTTP, aunque sea un 4xx/5xx del servidor remoto,
 * cuenta como "responde" — solo un error de red es `FALLO`.
 */
export async function verificarHost(
  host: string | null | undefined,
  timeoutMs: number = TIMEOUT_MS_DEFAULT,
): Promise<ResultadoVerificacionConexion | null> {
  if (!host) return null;

  if (/^https?:\/\//i.test(host)) {
    return verificarHttp(host, timeoutMs);
  }

  const matchTcp = /^([^\s:/]+):(\d+)$/.exec(host);
  if (matchTcp) {
    return verificarTcp(matchTcp[1], Number(matchTcp[2]), timeoutMs);
  }

  return null;
}

async function verificarHttp(url: string, timeoutMs: number): Promise<ResultadoVerificacionConexion> {
  try {
    let respuesta = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(timeoutMs) });
    if (respuesta.status === 405) {
      // algunos servidores no soportan HEAD — un solo reintento con GET
      respuesta = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(timeoutMs) });
    }
    return { estado: 'OK', nota: null };
  } catch (error) {
    return { estado: 'FALLO', nota: tipoDeErrorDeRed(error) };
  }
}

function verificarTcp(hostname: string, puerto: number, timeoutMs: number): Promise<ResultadoVerificacionConexion> {
  return new Promise((resolve) => {
    const socket = connect({ host: hostname, port: puerto, timeout: timeoutMs });
    let resuelto = false;
    const finalizar = (resultado: ResultadoVerificacionConexion) => {
      if (resuelto) return;
      resuelto = true;
      socket.destroy();
      resolve(resultado);
    };
    socket.once('connect', () => finalizar({ estado: 'OK', nota: null }));
    socket.once('timeout', () => finalizar({ estado: 'FALLO', nota: 'timeout' }));
    socket.once('error', (error: NodeJS.ErrnoException) => finalizar({ estado: 'FALLO', nota: tipoDeErrorDeRed(error) }));
  });
}

function tipoDeErrorDeRed(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') return 'timeout';
  const causa = error instanceof Error ? (error as Error & { cause?: { code?: string } }).cause : undefined;
  const codigo = causa?.code ?? (error as NodeJS.ErrnoException)?.code;
  if (codigo === 'ECONNREFUSED') return 'conexión rechazada';
  if (codigo === 'ENOTFOUND' || codigo === 'EAI_AGAIN') return 'host no resuelve';
  return 'error de red';
}
