import { BadRequestException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { PlataformaAplicacionesRepository } from './plataforma-aplicaciones.repository';
import { verificarHost } from './conexion-healthcheck.util';
import { CrearAplicacionDto } from './dto/crear-aplicacion.dto';
import { ActualizarAplicacionDto } from './dto/actualizar-aplicacion.dto';
import { CrearConexionDto } from './dto/crear-conexion.dto';
import { ActualizarConexionDto } from './dto/actualizar-conexion.dto';
import { CrearObjetoBdDto } from './dto/crear-objeto-bd.dto';
import { ActualizarObjetoBdDto } from './dto/actualizar-objeto-bd.dto';
import { CrearDocumentoDto } from './dto/crear-documento.dto';
import { ActualizarDocumentoDto } from './dto/actualizar-documento.dto';
import { RegistrarCambioDto } from './dto/registrar-cambio.dto';
import { CrearVinculoDto } from './dto/crear-vinculo.dto';
import { ActualizarVinculoDto } from './dto/actualizar-vinculo.dto';
import { ListadoQueryDto } from '../common/dto/listado-query.dto';
import { paginar } from '../common/types/pagina-resultado';
import { calcularCascada } from './cascada-vinculos.util';
import { esDocumentoPosiblementeDesactualizado } from './documento-desactualizado.util';

@Injectable()
export class PlataformaAplicacionesService {
  constructor(private readonly repository: PlataformaAplicacionesRepository) {}

  // ---------- Aplicacion ----------

  async listarAplicaciones(query: ListadoQueryDto) {
    const { pagina, tamanoPagina, skip, take } = paginar(query.pagina, query.tamanoPagina);
    const [datos, total] = await this.repository.listarAplicaciones({ skip, take, busqueda: query.busqueda });
    return { datos, total, pagina, tamanoPagina };
  }

  async obtenerAplicacion(id: string) {
    const aplicacion = await this.repository.buscarAplicacionPorId(id);
    if (!aplicacion) throw new NotFoundException('Aplicación no encontrada');

    const fechasCambios = aplicacion.cambios.map((cambio) => cambio.createdAt);
    const documentos = aplicacion.documentos.map((documento) => ({
      ...documento,
      posiblementeDesactualizado: esDocumentoPosiblementeDesactualizado(documento.updatedAt, fechasCambios),
    }));
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- descartado a propósito: nunca exponer los cambios crudos en la respuesta
    const { cambios, ...resto } = aplicacion;
    return { ...resto, documentos };
  }

  obtenerValoresStackTecnico() {
    return this.repository.valoresStackTecnicoUnicos();
  }

  private async validarNombreDisponible(nombre: string, idAExcluir?: string) {
    const existente = await this.repository.buscarAplicacionPorNombre(nombre);
    if (existente && existente.id !== idAExcluir) {
      throw new BadRequestException('Ya existe una aplicación con ese nombre');
    }
  }

  async crearAplicacion(dto: CrearAplicacionDto) {
    await this.validarNombreDisponible(dto.nombre);
    return this.repository.crearAplicacion(dto);
  }

  async actualizarAplicacion(id: string, dto: ActualizarAplicacionDto) {
    await this.obtenerAplicacion(id);
    if (dto.nombre) await this.validarNombreDisponible(dto.nombre, id);
    return this.repository.actualizarAplicacion(id, dto);
  }

  async eliminarAplicacion(id: string) {
    await this.obtenerAplicacion(id);
    await this.repository.eliminarAplicacion(id);
  }

  // ---------- Conexion ----------

  async crearConexion(aplicacionId: string, dto: CrearConexionDto) {
    await this.obtenerAplicacion(aplicacionId);
    return this.repository.crearConexion(aplicacionId, dto);
  }

  private async validarConexionPertenece(aplicacionId: string, conexionId: string) {
    const conexion = await this.repository.buscarConexionPorId(conexionId);
    if (!conexion || conexion.aplicacionId !== aplicacionId) {
      throw new NotFoundException('Conexión no encontrada en esta aplicación');
    }
    return conexion;
  }

  async actualizarConexion(aplicacionId: string, conexionId: string, dto: ActualizarConexionDto) {
    await this.validarConexionPertenece(aplicacionId, conexionId);
    return this.repository.actualizarConexion(conexionId, dto);
  }

  async eliminarConexion(aplicacionId: string, conexionId: string) {
    await this.validarConexionPertenece(aplicacionId, conexionId);
    await this.repository.eliminarConexion(conexionId);
  }

  /**
   * Intento automático de health check (HTTP o TCP según el formato de
   * `host`, ver conexion-healthcheck.util.ts). Nunca cambia el estado
   * guardado si el host no es verificable — deja que el dueño decida
   * marcarla manual en su lugar.
   */
  async verificarConexion(aplicacionId: string, conexionId: string) {
    const conexion = await this.validarConexionPertenece(aplicacionId, conexionId);
    if (!conexion.host) {
      throw new BadRequestException('Esta conexión no tiene host configurado — usa "Marcar verificada" en su lugar.');
    }
    const resultado = await verificarHost(conexion.host);
    if (!resultado) {
      throw new UnprocessableEntityException(
        'No se pudo determinar cómo verificar esta conexión automáticamente — usa "Marcar verificada" en su lugar.',
      );
    }
    return this.repository.actualizarVerificacionConexion(conexionId, resultado);
  }

  /** La fecha la fija el repositorio, nunca un valor recibido del cliente. */
  async marcarConexionVerificadaManual(aplicacionId: string, conexionId: string) {
    await this.validarConexionPertenece(aplicacionId, conexionId);
    return this.repository.actualizarVerificacionConexion(conexionId, { estado: 'MANUAL', nota: null });
  }

  // ---------- ObjetoBd ----------

  async crearObjetoBd(aplicacionId: string, dto: CrearObjetoBdDto) {
    await this.obtenerAplicacion(aplicacionId);
    return this.repository.crearObjetoBd(aplicacionId, dto);
  }

  private async validarObjetoBdPertenece(aplicacionId: string, objetoBdId: string) {
    const objeto = await this.repository.buscarObjetoBdPorId(objetoBdId);
    if (!objeto || objeto.aplicacionId !== aplicacionId) {
      throw new NotFoundException('Objeto de BD no encontrado en esta aplicación');
    }
    return objeto;
  }

  async actualizarObjetoBd(aplicacionId: string, objetoBdId: string, dto: ActualizarObjetoBdDto) {
    await this.validarObjetoBdPertenece(aplicacionId, objetoBdId);
    return this.repository.actualizarObjetoBd(objetoBdId, dto);
  }

  async eliminarObjetoBd(aplicacionId: string, objetoBdId: string) {
    await this.validarObjetoBdPertenece(aplicacionId, objetoBdId);
    await this.repository.eliminarObjetoBd(objetoBdId);
  }

  // ---------- Documento ----------

  async crearDocumento(aplicacionId: string, dto: CrearDocumentoDto) {
    await this.obtenerAplicacion(aplicacionId);
    return this.repository.crearDocumento(aplicacionId, dto);
  }

  private async validarDocumentoPertenece(aplicacionId: string, documentoId: string) {
    const documento = await this.repository.buscarDocumentoPorId(documentoId);
    if (!documento || documento.aplicacionId !== aplicacionId) {
      throw new NotFoundException('Documento no encontrado en esta aplicación');
    }
    return documento;
  }

  async actualizarDocumento(aplicacionId: string, documentoId: string, dto: ActualizarDocumentoDto) {
    await this.validarDocumentoPertenece(aplicacionId, documentoId);
    return this.repository.actualizarDocumento(documentoId, dto);
  }

  async eliminarDocumento(aplicacionId: string, documentoId: string) {
    await this.validarDocumentoPertenece(aplicacionId, documentoId);
    await this.repository.eliminarDocumento(documentoId);
  }

  // ---------- Cambio (bitácora) ----------

  async registrarCambio(aplicacionId: string, dto: RegistrarCambioDto) {
    await this.obtenerAplicacion(aplicacionId);

    const objetosBdTocados = await Promise.all(
      (dto.objetosBdIds ?? []).map(async (objetoBdId) => {
        const objeto = await this.validarObjetoBdPertenece(aplicacionId, objetoBdId);
        return { objetoBdId, nombreObjetoSnapshot: objeto.nombre };
      }),
    );

    const conexionesTocadas = await Promise.all(
      (dto.conexionesIds ?? []).map(async (conexionId) => {
        const conexion = await this.validarConexionPertenece(aplicacionId, conexionId);
        return { conexionId, nombreConexionSnapshot: conexion.nombre };
      }),
    );

    return this.repository.registrarCambio(
      aplicacionId,
      { version: dto.version, tipo: dto.tipo, resumen: dto.resumen, detalle: dto.detalle, notasRollback: dto.notasRollback },
      objetosBdTocados,
      conexionesTocadas,
    );
  }

  async listarHistorial(aplicacionId: string, query: ListadoQueryDto) {
    await this.obtenerAplicacion(aplicacionId);
    const { pagina, tamanoPagina, skip, take } = paginar(query.pagina, query.tamanoPagina);
    const [datos, total] = await this.repository.listarHistorial(aplicacionId, { skip, take });
    return { datos, total, pagina, tamanoPagina };
  }

  // ---------- Vinculo ----------

  async crearVinculo(aplicacionId: string, dto: CrearVinculoDto) {
    if (dto.destinoId === aplicacionId) {
      throw new BadRequestException('Una aplicación no puede depender de sí misma');
    }
    await this.obtenerAplicacion(aplicacionId);
    await this.obtenerAplicacion(dto.destinoId);
    return this.repository.crearOActualizarVinculo(aplicacionId, dto.destinoId, dto.nota ?? null);
  }

  private async validarVinculoPertenece(aplicacionId: string, vinculoId: string) {
    const vinculo = await this.repository.buscarVinculoPorId(vinculoId);
    if (!vinculo || vinculo.origenId !== aplicacionId) {
      throw new NotFoundException('Vínculo no encontrado en esta aplicación');
    }
    return vinculo;
  }

  async actualizarVinculo(aplicacionId: string, vinculoId: string, dto: ActualizarVinculoDto) {
    await this.validarVinculoPertenece(aplicacionId, vinculoId);
    return this.repository.actualizarNotaVinculo(vinculoId, dto.nota ?? null);
  }

  async eliminarVinculo(aplicacionId: string, vinculoId: string) {
    await this.validarVinculoPertenece(aplicacionId, vinculoId);
    await this.repository.eliminarVinculo(vinculoId);
  }

  async obtenerCascada(aplicacionId: string) {
    await this.obtenerAplicacion(aplicacionId);
    const aristas = await this.repository.listarTodosLosVinculos();
    return {
      dependeDe: calcularCascada(aristas, aplicacionId, 'saliente'),
      dependientes: calcularCascada(aristas, aplicacionId, 'entrante'),
    };
  }
}
