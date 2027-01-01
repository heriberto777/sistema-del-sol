import { Injectable } from '@nestjs/common';
import { EstadoVerificacionConexion } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PlataformaAplicacionesRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Aplicacion ----------

  listarAplicaciones(params: { skip: number; take: number; busqueda?: string }) {
    const where = params.busqueda ? { nombre: { contains: params.busqueda, mode: 'insensitive' as const } } : {};
    return Promise.all([
      this.prisma.aplicacion.findMany({
        where,
        orderBy: { nombre: 'asc' },
        skip: params.skip,
        take: params.take,
        include: {
          _count: { select: { conexiones: true, objetosBd: true, documentos: true } },
          cambios: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      this.prisma.aplicacion.count({ where }),
    ]);
  }

  buscarAplicacionPorId(id: string) {
    return this.prisma.aplicacion.findUnique({
      where: { id },
      include: {
        conexiones: { orderBy: { nombre: 'asc' } },
        objetosBd: { orderBy: { nombre: 'asc' } },
        documentos: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  buscarAplicacionPorNombre(nombre: string) {
    return this.prisma.aplicacion.findUnique({ where: { nombre } });
  }

  crearAplicacion(data: { nombre: string; descripcion?: string; repositorioUrl?: string; stackTecnico?: string[] }) {
    return this.prisma.aplicacion.create({ data });
  }

  actualizarAplicacion(
    id: string,
    data: { nombre?: string; descripcion?: string; repositorioUrl?: string; stackTecnico?: string[]; activo?: boolean },
  ) {
    return this.prisma.aplicacion.update({ where: { id }, data });
  }

  /**
   * Valores únicos de stackTecnico ya usados en el catálogo — sugerencias
   * para el selector múltiple del frontend. Volumen chico (catálogo de un
   * solo dueño, ver spec) — traer todas las filas y deduplicar en memoria
   * es más simple que un `unnest` de Postgres y no tiene costo real aquí.
   */
  async valoresStackTecnicoUnicos(): Promise<string[]> {
    const filas = await this.prisma.aplicacion.findMany({ select: { stackTecnico: true } });
    const unicos = new Set<string>();
    for (const fila of filas) {
      for (const valor of fila.stackTecnico) unicos.add(valor);
    }
    return Array.from(unicos).sort((a, b) => a.localeCompare(b));
  }

  eliminarAplicacion(id: string) {
    return this.prisma.aplicacion.delete({ where: { id } });
  }

  // ---------- Conexion ----------

  crearConexion(
    aplicacionId: string,
    data: {
      nombre: string;
      tipo: string;
      entorno: string;
      host?: string;
      variablesEntorno?: string[];
      notas?: string;
      activo?: boolean;
    },
  ) {
    return this.prisma.aplicacionConexion.create({ data: { ...data, aplicacionId } });
  }

  buscarConexionPorId(id: string) {
    return this.prisma.aplicacionConexion.findUnique({ where: { id } });
  }

  actualizarConexion(
    id: string,
    data: {
      nombre?: string;
      tipo?: string;
      entorno?: string;
      host?: string;
      variablesEntorno?: string[];
      notas?: string;
      activo?: boolean;
    },
  ) {
    return this.prisma.aplicacionConexion.update({ where: { id }, data });
  }

  eliminarConexion(id: string) {
    return this.prisma.aplicacionConexion.delete({ where: { id } });
  }

  /**
   * La fecha la fija siempre aquí (new Date()), nunca recibida como
   * parámetro — para que no se pueda registrar una fecha de verificación
   * falseada desde una capa superior.
   */
  actualizarVerificacionConexion(id: string, data: { estado: EstadoVerificacionConexion; nota: string | null }) {
    return this.prisma.aplicacionConexion.update({
      where: { id },
      data: { ultimaVerificacionEstado: data.estado, ultimaVerificacionNota: data.nota, ultimaVerificacionFecha: new Date() },
    });
  }

  // ---------- ObjetoBd ----------

  crearObjetoBd(aplicacionId: string, data: { nombre: string; tipo: string; uso: string; esquema?: string; descripcion?: string }) {
    return this.prisma.aplicacionObjetoBd.create({ data: { ...data, aplicacionId } });
  }

  buscarObjetoBdPorId(id: string) {
    return this.prisma.aplicacionObjetoBd.findUnique({ where: { id } });
  }

  actualizarObjetoBd(id: string, data: { nombre?: string; tipo?: string; uso?: string; esquema?: string; descripcion?: string }) {
    return this.prisma.aplicacionObjetoBd.update({ where: { id }, data });
  }

  eliminarObjetoBd(id: string) {
    return this.prisma.aplicacionObjetoBd.delete({ where: { id } });
  }

  // ---------- Documento ----------

  crearDocumento(aplicacionId: string, data: { titulo: string; tipo: string; url: string; notas?: string }) {
    return this.prisma.aplicacionDocumento.create({ data: { ...data, aplicacionId } });
  }

  buscarDocumentoPorId(id: string) {
    return this.prisma.aplicacionDocumento.findUnique({ where: { id } });
  }

  actualizarDocumento(id: string, data: { titulo?: string; tipo?: string; url?: string; notas?: string }) {
    return this.prisma.aplicacionDocumento.update({ where: { id }, data });
  }

  eliminarDocumento(id: string) {
    return this.prisma.aplicacionDocumento.delete({ where: { id } });
  }

  // ---------- Cambio (bitácora) ----------

  registrarCambio(
    aplicacionId: string,
    data: { version?: string; tipo: string; resumen: string; detalle?: string; notasRollback?: string },
    objetosBdTocados: { objetoBdId: string; nombreObjetoSnapshot: string }[],
    conexionesTocadas: { conexionId: string; nombreConexionSnapshot: string }[],
  ) {
    return this.prisma.aplicacionCambio.create({
      data: {
        ...data,
        aplicacionId,
        objetosBdTocados: { create: objetosBdTocados },
        conexionesTocadas: { create: conexionesTocadas },
      },
      include: {
        objetosBdTocados: true,
        conexionesTocadas: true,
      },
    });
  }

  listarHistorial(aplicacionId: string, params: { skip: number; take: number }) {
    const where = { aplicacionId };
    return Promise.all([
      this.prisma.aplicacionCambio.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
        include: {
          objetosBdTocados: true,
          conexionesTocadas: true,
        },
      }),
      this.prisma.aplicacionCambio.count({ where }),
    ]);
  }
}
