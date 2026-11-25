// Catálogo de permisos y roles base que se siembran en CADA tenant nuevo
// (tanto el "demo" de prisma/seed.ts como los provisionados por
// TenantsService.crear). Vive en un solo lugar para que ambos no diverjan.
export const PERMISOS_BASE = [
  'facturacion.crear', 'facturacion.anular', 'facturacion.cobrar', 'facturacion.ver', 'facturacion.imprimir',
  // CxC como ledger real (Fase 1) — saltar el bloqueo síncrono de crédito
  // es una acción sensible (permite facturar a un cliente moroso o por
  // encima de su límite), separada a propósito de `facturacion.crear`:
  // ningún rol base lo trae de fábrica salvo Admin Total (vía
  // PERMISOS_BASE), igual criterio que `productos.ia_generar`.
  'facturacion.forzarcredito',
  'cuentasporcobrar.ver',
  // Catálogo de Términos de Pago (Fase 0) — separado de `.ver` porque
  // definir plazos/descuentos es configuración, no una consulta más.
  'cuentasporcobrar.terminospago.ver', 'cuentasporcobrar.terminospago.editar',
  // Fase 4 — bitácora de gestión de cobro: `.ver`/`.crear` separados del
  // permiso general `cuentasporcobrar.ver`, mismo criterio que
  // `inventario.contar` separado de `inventario.ajustar` (quien registra
  // gestiones no necesariamente administra el catálogo de CxC).
  // `.incobrables.gestionar` es más sensible (provisionar/castigar mueve
  // asientos contables reales) — permiso aparte, un solo gate para ambos
  // pasos del flujo (mismo criterio que `contabilidad.cerrarperiodo`).
  'cuentasporcobrar.gestion.ver', 'cuentasporcobrar.gestion.crear',
  'cuentasporcobrar.incobrables.gestionar',
  'cotizaciones.crear', 'cotizaciones.editar', 'cotizaciones.ver',
  'remisiones.crear', 'remisiones.editar', 'remisiones.ver',
  'contabilidad.ver', 'contabilidad.editar', 'contabilidad.anular', 'contabilidad.cerrarperiodo', 'contabilidad.conciliar',
  'bancos.ver', 'bancos.editar',
  'gastosmenores.ver', 'gastosmenores.crear',
  'nomina.ver', 'nomina.editar',
  'rrhh.ver', 'rrhh.editar', 'rrhh.aprobar',
  'pos.ver', 'pos.editar', 'pos.supervisar',
  'ia.usar',
  'notificaciones.ver',
  // Conteo Físico vs Teórico — 'inventario.contar' separado de
  // 'inventario.ajustar' a propósito: permite que quien cuenta
  // físicamente capture cantidades sin poder mover stock a mano
  // libremente vía Ajustes. Aplicar un conteo (lo que sí mueve stock,
  // generando un Ajuste real) sigue exigiendo 'inventario.ajustar'.
  'inventario.ver', 'inventario.ajustar', 'inventario.transferir', 'inventario.contar',
  'sucursales.ver', 'sucursales.editar',
  'precios.ver', 'precios.editar',
  // Adicional opt-in (ítem "Generar con IA" al crear un producto) — no lo
  // otorga ningún rol base salvo Admin Total (hereda todo PERMISOS_BASE,
  // ver abajo); para que otro rol lo use hay que asignárselo a mano, a
  // propósito (pedido explícito del usuario).
  'productos.ia_generar',
  'ofertas.ver', 'ofertas.editar',
  'comisiones.ver',
  'lealtad.ver', 'lealtad.editar',
  'bonos.ver', 'bonos.editar',
  'compras.crear', 'compras.editar', 'compras.recibir', 'compras.pagar', 'compras.ver',
  'cuentasporpagar.ver',
  // Fase 5 (CxP) — FacturaProveedor (gasto a crédito sin orden de compra).
  'facturasproveedor.ver', 'facturasproveedor.crear', 'facturasproveedor.anular', 'facturasproveedor.pagar',
  'clientes.crear', 'clientes.editar', 'clientes.ver',
  'reportes.ver',
  'admin.configuracion', 'admin.usuarios',
  'auditoria.ver',
  // Responder la Bandeja de WhatsApp (drawer global, Facturación/POS
  // incluidos) — a propósito SEPARADO de `admin.configuracion` (que sigue
  // gateando solo la pantalla de configuración del bot): el objetivo de
  // este permiso es que Cajero/Vendedor atiendan clientes sin pasar por
  // Administración, no que un admin más lo use.
  'whatsapp.bandeja.usar',
  // Ver la página "Mensajes" (inbox completo, TODAS las conversaciones,
  // no solo las pendientes de atención) — a propósito MÁS restringido que
  // `whatsapp.bandeja.usar`: sin prefijo `admin.` así que Gerente lo hereda
  // igual que Admin Total (ambos ya tienen `whatsapp.bandeja.usar` también,
  // así que el composer/buscador de producto reusado en esa página les
  // sigue funcionando), pero NO se lo damos a Vendedor/Cajero/Supervisor de
  // Caja — ellos siguen atendiendo solo desde el drawer, sin ver el
  // historial completo de todos los clientes.
  'whatsapp.mensajes.ver',
  // Plugin de Proyectos (Fase 1) — opt-in a propósito (pedido explícito
  // del usuario), mismo criterio real que `productos.ia_generar`: como
  // ninguno de los 4 empieza con `admin.`, Admin Total (hereda TODO
  // PERMISOS_BASE) y Gerente (`PERMISOS_BASE.filter(!admin.*)`) los
  // reciben igual de forma automática por el propio mecanismo de
  // herencia — no hay forma de excluirlos de ahí sin tocar ese mecanismo.
  // Cualquier otro rol (Cajero/Vendedor/etc.) NO los trae de fábrica,
  // hay que asignárselos a mano desde Roles y Permisos.
  // `proyectos.horas.registrar` separado de `.editar` a propósito: un
  // empleado al que solo le den este permiso puede cargar sus propias
  // horas trabajadas sin poder editar la tarea/proyecto entero.
  // `proyectos.facturar` (Fase 4) separado también — generar una Factura
  // real es una acción fiscal, no una edición más del hito.
  // `proyectos.rentabilidad.ver` (dashboard de rentabilidad) separado de
  // `proyectos.ver` — expone costo interno derivado del salario de los
  // empleados (agregado, no por persona, pero más sensible que solo ver
  // el proyecto), a propósito no incluido en el permiso básico de ver.
  // `proyectos.ia_generar` (Fase 7 — "Generar tareas con IA") — mismo
  // criterio opt-in que `productos.ia_generar`: reusa la IA que el tenant
  // ya configuró para el Bot de WhatsApp (Configuraciones → Integraciones),
  // no crea una credencial propia.
  'proyectos.ver', 'proyectos.crear', 'proyectos.editar', 'proyectos.horas.registrar', 'proyectos.facturar', 'proyectos.rentabilidad.ver', 'proyectos.ia_generar',
  // Plugin de Publicaciones Sociales (Fase 1) — `.aprobar` separado de
  // `.editar` a propósito, mismo criterio que `proyectos.facturar`: es
  // la acción que habilita la entrega (descarga/WhatsApp) de un diseño,
  // no una edición más.
  'publicacionessociales.ver', 'publicacionessociales.crear', 'publicacionessociales.editar', 'publicacionessociales.aprobar',
  // Tienda Online — antes compartía admin.configuracion sin ninguna
  // granularidad propia, a diferencia de los demás plugins de esta lista
  // (auditoría de organización, "100% ERP"). "Dominio propio y branding"
  // sigue en admin.configuracion a propósito — escribe en el catálogo
  // genérico de Configuracion, compartido con módulos no relacionados.
  'ecommerce.ver', 'ecommerce.secciones.editar',
  // Plugin de Inmobiliaria (Fase 1) — mismo criterio opt-in que Proyectos/
  // Publicaciones Sociales: ninguno empieza con 'admin.', así que Admin
  // Total y Gerente los heredan automático vía PERMISOS_BASE; el resto de
  // roles no los trae de fábrica, hay que asignárselos a mano.
  'inmobiliaria.propiedades.ver', 'inmobiliaria.propiedades.crear', 'inmobiliaria.propiedades.editar', 'inmobiliaria.propiedades.eliminar',
  // Fase 3 — separado de `.propiedades.*` a propósito: cerrar un negocio
  // (y con eso, generar una comisión) es una acción de negocio más
  // sensible que solo editar el listado, mismo criterio que
  // `proyectos.facturar` separado de `proyectos.editar`.
  'inmobiliaria.contratos.ver', 'inmobiliaria.contratos.crear', 'inmobiliaria.contratos.anular',
  // Modelo 2 (administradora de alquileres) — `.gestionar` cubre cobrar/
  // facturar/liquidar (todas acciones financieras, mismo criterio de
  // agrupar que `inmobiliaria.contratos.crear` con "marcar comisión
  // pagada"); `.ver` es de solo lectura para el listado de cobros.
  'inmobiliaria.alquileres.ver', 'inmobiliaria.alquileres.gestionar',
  // Modelo 3 (preventa) — inicia/desvincula el Proyecto de preventa de una
  // propiedad; ver/gestionar los hitos en sí queda del lado de Proyectos
  // (`proyectos.ver`/`.crear`/`.facturar`), sin permiso duplicado acá.
  'inmobiliaria.preventas.crear',
  // Plugin Vehículos (Fase 2 de "Tienda Online multi-vertical") — mismo
  // criterio opt-in que Inmobiliaria: ninguno empieza con 'admin.', hay
  // que asignárselo a mano a roles que no sean Admin Total/Gerente.
  'vehiculos.ver', 'vehiculos.crear', 'vehiculos.editar', 'vehiculos.eliminar',
  // Plugin Travel Management (Fase 0 — CRUD manual de reservas). `.facturar`
  // separado de `.editar`, mismo criterio que `proyectos.facturar`: generar
  // una Factura real es una acción más sensible que editar los datos de
  // una reserva.
  'travel.ver', 'travel.crear', 'travel.editar', 'travel.eliminar', 'travel.facturar',
  // Fase 1b — búsqueda/reserva/cancelación reales contra el proveedor
  // (Duffel). Separados de crear/editar/eliminar (que siguen siendo el
  // alta manual de Fase 0): reservar de verdad gasta el Balance
  // compartido de la plataforma, amerita su propio permiso.
  'travel.buscar', 'travel.reservar', 'travel.cancelar',
  // Reglas de markup automático (sugerencia de montoVenta) — acción de
  // configuración, separada de crear/editar/reservar.
  'travel.markup',
  // Plugin de CRM (Fase 1) — mismo criterio opt-in que Proyectos/
  // Inmobiliaria: ninguno empieza con 'admin.', así que Admin Total y
  // Gerente los heredan automático vía PERMISOS_BASE; el resto de roles
  // no los trae de fábrica. `.pipeline.configurar` (editar EtapaPipeline)
  // separado de `.oportunidades.editar` — reordenar/renombrar etapas
  // afecta el pipeline entero, no una oportunidad puntual, mismo criterio
  // que `proyectos.rentabilidad.ver` separado de `proyectos.ver`.
  'crm.ver',
  'crm.leads.crear', 'crm.leads.editar',
  // Fase 2 — crea un Cliente real (dispara CLIENTE_CREADO) a partir de un
  // Lead, separado de `.editar` a propósito: es una acción con efecto
  // fuera del CRM (alta real en Contactos), mismo criterio que
  // `proyectos.facturar` separado de `proyectos.editar`.
  'crm.leads.convertir',
  'crm.oportunidades.crear', 'crm.oportunidades.editar', 'crm.oportunidades.eliminar',
  // Fase 2 — "Ganar y generar cotización" (puede convertir un Lead en
  // Cliente de paso) es más sensible que solo marcar ganada/perdida, mismo
  // criterio que `crm.leads.convertir`.
  'crm.oportunidades.convertir',
  'crm.pipeline.configurar',
  // Fase 3 — dashboard de conversión/forecast y progreso de metas de
  // venta (expone montos reales por vendedor, separado de `crm.ver` por
  // el mismo motivo que `proyectos.rentabilidad.ver`).
  'crm.reportes.ver',
  // Definir CUÁNTO debe vender cada vendedor es una decisión de gerencia,
  // separada de `crm.oportunidades.*` — un vendedor con `crm.reportes.ver`
  // puede ver su propio progreso sin poder cambiarse la meta a sí mismo.
  'crm.metas.configurar',
];

export const ROLES_BASE: Record<string, string[]> = {
  'Admin Total': PERMISOS_BASE,
  Gerente: PERMISOS_BASE.filter((p) => !p.startsWith('admin.')),
  // Vendedor y Cajero se separaron en dos roles (antes uno solo hacía
  // ambas cosas) — ver docs/ARCHITECTURE.md, "Roles de POS: Cajero,
  // Vendedor, Supervisor de Caja". Vendedor = ventas de oficina/campo
  // (cotizaciones, remisiones) SIN tocar caja; Cajero = solo POS.
  Vendedor: [
    'cotizaciones.crear', 'cotizaciones.editar', 'cotizaciones.ver',
    'remisiones.crear', 'remisiones.editar', 'remisiones.ver',
    'clientes.crear', 'clientes.ver', 'precios.ver',
    'ia.usar', 'notificaciones.ver', 'whatsapp.bandeja.usar',
  ],
  Cajero: [
    // facturacion.anular (acotado a la propia venta de POS mientras el
    // turno sigue abierto — ver FacturacionService.anular) y
    // facturacion.imprimir reusan los endpoints de Facturación normal, no
    // hay una ruta separada solo para POS.
    'facturacion.anular', 'facturacion.imprimir',
    'clientes.crear', 'clientes.ver', 'precios.ver', 'bonos.ver', 'lealtad.ver',
    'pos.ver', 'pos.editar', 'ia.usar', 'notificaciones.ver', 'whatsapp.bandeja.usar',
  ],
  // Mismo alcance que Cajero + pos.supervisar: puede cerrar el turno de
  // OTRO cajero y anular cualquier venta de POS sin la restricción de
  // "propio turno abierto" — sin darle nómina/contabilidad/admin, que sí
  // traería venir de Gerente/Admin Total.
  'Supervisor de Caja': [
    'facturacion.anular', 'facturacion.imprimir',
    'clientes.crear', 'clientes.ver', 'precios.ver', 'bonos.ver', 'lealtad.ver',
    'pos.ver', 'pos.editar', 'pos.supervisar', 'ia.usar', 'notificaciones.ver', 'whatsapp.bandeja.usar',
  ],
  Almacenero: ['inventario.ver', 'inventario.ajustar', 'inventario.transferir', 'inventario.contar', 'compras.recibir', 'remisiones.ver'],
  Contador: ['facturacion.ver', 'facturacion.cobrar', 'facturacion.imprimir', 'cuentasporcobrar.ver', 'cuentasporcobrar.terminospago.ver', 'cuentasporcobrar.terminospago.editar', 'cuentasporcobrar.gestion.ver', 'cuentasporcobrar.gestion.crear', 'cuentasporcobrar.incobrables.gestionar', 'compras.ver', 'compras.pagar', 'cuentasporpagar.ver', 'facturasproveedor.ver', 'facturasproveedor.crear', 'facturasproveedor.anular', 'facturasproveedor.pagar', 'reportes.ver', 'comisiones.ver', 'precios.ver', 'contabilidad.ver', 'contabilidad.editar', 'contabilidad.anular', 'contabilidad.cerrarperiodo', 'contabilidad.conciliar', 'bancos.ver', 'bancos.editar', 'gastosmenores.ver', 'gastosmenores.crear', 'nomina.ver', 'nomina.editar', 'rrhh.ver', 'ia.usar', 'notificaciones.ver'],
  Auditor: ['auditoria.ver', 'facturacion.ver', 'facturacion.imprimir', 'inventario.ver', 'compras.ver', 'facturasproveedor.ver', 'reportes.ver', 'cotizaciones.ver', 'remisiones.ver', 'contabilidad.ver', 'bancos.ver', 'gastosmenores.ver', 'nomina.ver', 'rrhh.ver', 'sucursales.ver', 'notificaciones.ver'],
};

export const CONFIGURACIONES_BASE: Record<string, string> = {
  ITBIS_GENERAL: '18',
  ITBIS_REDUCIDA: '8',
  PLAZO_PAGO_DIAS: '30',
  STOCK_MINIMO_DEFAULT: '10',
  // Referencia para quien registra un pago a proveedor con retención (ver
  // PagosService.registrarPagoOrdenCompra) — el disparador es manual, así
  // que el backend nunca calcula el %, solo documenta el valor vigente.
  // Tasa de ISR: hay referencias (no verificadas contra fuente oficial en
  // tiempo real) de que subió de 10% a 15% para pagos del Art. 309 desde
  // julio 2026 — confirmar antes de producción, igual que las tasas de
  // TSS/ISR de Nómina.
  RETENCION_ISR_TASA: '15',
  RETENCION_ITBIS_TASA: '30',
  // A diferencia de las anteriores, esta SÍ se lee programáticamente (ver
  // PosService.cerrarTurno): si |diferencia| del arqueo supera este monto
  // (RD$), exige justificacionDiferencia para poder cerrar el turno.
  POS_TOLERANCIA_ARQUEO: '50',
  // Formato de impresión por defecto para Facturación/Cotizaciones/
  // Remisiones/POS (ver resolver-formato-impresion.ts) — un valor del
  // enum FormatoImpresion. Una Bodega puede anularlo puntualmente.
  FORMATO_IMPRESION_DEFAULT: 'CARTA',
  // Diseño visual del PDF por defecto para Facturación/Cotizaciones/
  // Remisiones (ver resolver-plantilla-documento.ts) — un valor del enum
  // PlantillaDocumento. Eje independiente de FORMATO_IMPRESION_DEFAULT
  // (ese es tamaño de papel, este es diseño). Una Bodega puede anularlo
  // puntualmente. No aplica a los formatos TERMICA_80MM/58MM.
  PLANTILLA_DOCUMENTO_DEFAULT: 'CLASICO',
  // Cómo se abre la gaveta de dinero al cobrar en POS por defecto (ítem
  // F-9, ver resolver-metodo-apertura-caja.ts) — un valor del enum
  // MetodoAperturaCaja. Una Bodega puede anularlo puntualmente.
  CAJA_METODO_APERTURA_DEFAULT: 'NINGUNO',
  // Plan de integración Cuadre, ítem G-4 — leídas por AsistenciaService
  // al marcar la salida, para calcular `horasExtra`/`salidaAnticipada`
  // de RegistroAsistencia (ver el comentario en el schema).
  ASISTENCIA_UMBRAL_HORAS_EXTRA: '8',
  ASISTENCIA_TOLERANCIA_SALIDA_ANTICIPADA_MIN: '15',
  // Plan de integración Cuadre, ítem G-6 — tasas/topes de TSS (AFP/SFS)
  // configurables por tenant, leídos por PeriodosNominaService.generarPeriodo
  // y pasados a calcularRecibo(). Valores porcentuales (igual convención que
  // ITBIS_GENERAL/RETENCION_ISR_TASA), defaults = los mismos hardcodeados
  // en nomina-config.ts (TASAS_TSS/TOPES_TSS). El ISR (isr.util.ts) NO se
  // hizo configurable a propósito — decisión explícita, ver ARCHITECTURE.md.
  NOMINA_TASA_SFS_EMPLEADO: '3.04',
  NOMINA_TASA_SFS_EMPLEADOR: '7.09',
  NOMINA_TASA_AFP_EMPLEADO: '2.87',
  NOMINA_TASA_AFP_EMPLEADOR: '7.10',
  NOMINA_TASA_INFOTEP_EMPLEADOR: '1',
  NOMINA_TOPE_SFS: '232230',
  NOMINA_TOPE_AFP: '464460',
  // Plugin de Proyectos (Fase 1) — divide Empleado.salarioBrutoMensual
  // para estimar el costo interno de cada hora trabajada (ver
  // costo-hora.util.ts). Default = jornada estándar 40h/semana
  // (40 * 52 / 12 ≈ 173.33) — configurable si el tenant usa otra jornada.
  PROYECTOS_HORAS_LABORABLES_MES: '173.33',
  // Plugin de Proyectos — notificaciones (Event Bus): días de anticipación
  // antes de HitoProyecto.fechaObjetivo para avisar "próximo a vencer"
  // (ver HitosProyectoCronService). Configurable por tenant, mismo criterio
  // que PROYECTOS_HORAS_LABORABLES_MES arriba.
  PROYECTOS_DIAS_ALERTA_HITO: '3',
  // CxC como ledger real (Fase 1) — días vencidos tolerados antes de
  // bloquear una venta a CRÉDITO nueva a ese cliente (ver
  // FacturacionService.crear()). '0' = sin tolerancia, bloquea con
  // cualquier CuentaPorCobrar vencida. Se puede saltar puntualmente con
  // el permiso `facturacion.forzarcredito`.
  CREDITO_DIAS_MORA_MAXIMO: '0',
};
