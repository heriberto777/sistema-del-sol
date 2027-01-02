import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule, ThrottlerLimitDetail } from '@nestjs/throttler';
import { RedisModule } from './redis/redis.module';
import { RedisService } from './redis/redis.service';
import { RedisThrottlerStorage } from './redis/redis-throttler-storage.service';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { EventBusModule } from './event-bus/event-bus.module';
import { PluginsModule } from './plugins/plugins.module';
import { AuthModule } from './auth/auth.module';
import { FacturacionModule } from './facturacion/facturacion.module';
import { CuentasPorCobrarModule } from './cuentas-por-cobrar/cuentas-por-cobrar.module';
import { TerminosPagoModule } from './terminos-pago/terminos-pago.module';
import { GestionCobroModule } from './gestion-cobro/gestion-cobro.module';
import { CuentasPorPagarModule } from './cuentas-por-pagar/cuentas-por-pagar.module';
import { FacturasProveedorModule } from './facturas-proveedor/facturas-proveedor.module';
import { InventarioModule } from './inventario/inventario.module';
import { AjustesInventarioModule } from './inventario/ajustes-inventario/ajustes-inventario.module';
import { TransferenciasInventarioModule } from './inventario/transferencias-inventario/transferencias-inventario.module';
import { ConteoFisicoModule } from './inventario/conteo-fisico/conteo-fisico.module';
import { ProductosModule } from './productos/productos.module';
import { PreciosModule } from './precios/precios.module';
import { ComprasModule } from './compras/compras.module';
import { ClientesModule } from './clientes/clientes.module';
import { ProveedoresModule } from './proveedores/proveedores.module';
import { NotificacionesModule } from './notificaciones/notificaciones.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { PlanesModule } from './planes/planes.module';
import { PlatformAdminsModule } from './platform-admins/platform-admins.module';
import { PlataformaAplicacionesModule } from './plataforma-aplicaciones/plataforma-aplicaciones.module';
import { PlataformaProyectosModule } from './plataforma-proyectos/plataforma-proyectos.module';
import { FacturacionPlataformaModule } from './facturacion-plataforma/facturacion-plataforma.module';
import { PlatformDashboardModule } from './platform-dashboard/platform-dashboard.module';
import { PlataformaConfigModule } from './plataforma-config/plataforma-config.module';
import { ConfiguracionesModule } from './configuraciones/configuraciones.module';
import { PlatformAuthModule } from './platform-auth/platform-auth.module';
import { ClienteTiendaAuthModule } from './cliente-tienda-auth/cliente-tienda-auth.module';
import { TenantsModule } from './tenants/tenants.module';
import { PlatformAuditLogModule } from './platform-audit-log/platform-audit-log.module';
import { NcfModule } from './ncf/ncf.module';
import { TenantEmpresaModule } from './tenant-empresa/tenant-empresa.module';
import { PersonalizacionDocumentosModule } from './personalizacion-documentos/personalizacion-documentos.module';
import { EmisionECfModule } from './emision-ecf/emision-ecf.module';
import { NcfPlataformaModule } from './ncf-plataforma/ncf-plataforma.module';
import { CorrelativosModule } from './correlativos/correlativos.module';
import { WhatsappConfigModule } from './whatsapp-config/whatsapp-config.module';
import { EmailConfigTenantModule } from './email-config-tenant/email-config-tenant.module';
import { WhatsappBotModule } from './whatsapp-bot/whatsapp-bot.module';
import { PasarelaCobroModule } from './pasarela-cobro/pasarela-cobro.module';
import { DocumentosPublicosModule } from './documentos-publicos/documentos-publicos.module';
import { ReportesModule } from './reportes/reportes.module';
import { ReportesFiscalesModule } from './reportes-fiscales/reportes-fiscales.module';
import { CotizacionesModule } from './cotizaciones/cotizaciones.module';
import { RemisionesModule } from './remisiones/remisiones.module';
import { RecordatoriosModule } from './recordatorios/recordatorios.module';
import { ContabilidadModule } from './contabilidad/contabilidad.module';
import { NominaModule } from './nomina/nomina.module';
import { FeriadosModule } from './feriados/feriados.module';
import { PuestosModule } from './puestos/puestos.module';
import { LeyesFiscalesModule } from './leyes-fiscales/leyes-fiscales.module';
import { PlantillasHorarioModule } from './plantillas-horario/plantillas-horario.module';
import { PosModule } from './pos/pos.module';
import { IaModule } from './ia/ia.module';
import { BancosModule } from './bancos/bancos.module';
import { GastosMenoresModule } from './gastos-menores/gastos-menores.module';
import { DepositosBancariosModule } from './depositos-bancarios/depositos-bancarios.module';
import { ComentariosDocumentoModule } from './comentarios-documento/comentarios-documento.module';
import { ReportesTenantModule } from './reportes-tenant/reportes-tenant.module';
import { ProyectosModule } from './proyectos/proyectos.module';
import { InmobiliariaModule } from './inmobiliaria/inmobiliaria.module';
import { VehiculosModule } from './vehiculos/vehiculos.module';
import { TareasPersonalesModule } from './tareas-personales/tareas-personales.module';
import { CategoriasIncentivoModule } from './categorias-incentivo/categorias-incentivo.module';
import { TravelModule } from './travel/travel.module';
import { TravelConfigModule } from './travel-config/travel-config.module';
import { PublicacionesSocialesModule } from './publicaciones-sociales/publicaciones-sociales.module';
import { FormasPagoModule } from './formas-pago/formas-pago.module';
import { UnidadesMedidaModule } from './unidades-medida/unidades-medida.module';
import { CategoriasModule } from './categorias/categorias.module';
import { CategoriasClienteModule } from './categorias-cliente/categorias-cliente.module';
import { CategoriasProveedorModule } from './categorias-proveedor/categorias-proveedor.module';
import { CentrosCostoModule } from './centros-costo/centros-costo.module';
import { ListasPrecioModule } from './listas-precio/listas-precio.module';
import { AtributosModule } from './atributos/atributos.module';
import { VariantesModule } from './variantes/variantes.module';
import { OfertasModule } from './ofertas/ofertas.module';
import { ComisionesModule } from './comisiones/comisiones.module';
import { LealtadModule } from './lealtad/lealtad.module';
import { CajasModule } from './cajas/cajas.module';
import { TasasCambioModule } from './tasas-cambio/tasas-cambio.module';
import { BonosModule } from './bonos/bonos.module';
import { SucursalesModule } from './sucursales/sucursales.module';
import { EcommerceModule } from './ecommerce/ecommerce.module';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { CrmModule } from './crm/crm.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { ModuloActivoGuard } from './common/guards/modulo-activo.guard';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor';
import { TenantMiddleware } from './common/middleware/tenant.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'] }),
    ScheduleModule.forRoot(),
    RedisModule,
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({
        throttlers: [{ ttl: 60_000, limit: 120 }],
        storage: new RedisThrottlerStorage(redis),
        // Antes tiraba el genérico "ThrottlerException: Too Many Requests" —
        // sin decir POR QUÉ ni CUÁNTO esperar, un bloqueo real (ej. tope de
        // intentos de login) se veía indistinguible de un error random en el
        // frontend. `timeToBlockExpire` ya viene en segundos (ver
        // RedisThrottlerStorage.increment).
        errorMessage: (_ctx, detalle: ThrottlerLimitDetail) =>
          `Demasiados intentos — esperá ${Math.max(1, Math.ceil(detalle.timeToBlockExpire / 60))} minuto(s) e intentá de nuevo.`,
      }),
    }),
    HealthModule,
    PrismaModule,
    EventBusModule,
    PluginsModule,
    AuthModule,
    FacturacionModule,
    CuentasPorCobrarModule,
    TerminosPagoModule,
    GestionCobroModule,
    SucursalesModule,
    InventarioModule,
    AjustesInventarioModule,
    TransferenciasInventarioModule,
    ConteoFisicoModule,
    ProductosModule,
    PreciosModule,
    ComprasModule,
    CuentasPorPagarModule,
    FacturasProveedorModule,
    ClientesModule,
    ProveedoresModule,
    NotificacionesModule,
    WebhooksModule,
    UsuariosModule,
    PlanesModule,
    PlatformAdminsModule,
    FacturacionPlataformaModule,
    PlatformDashboardModule,
    PlataformaConfigModule,
    ConfiguracionesModule,
    PlatformAuthModule,
    TenantsModule,
    PlatformAuditLogModule,
    NcfModule,
    NcfPlataformaModule,
    TenantEmpresaModule,
    PersonalizacionDocumentosModule,
    EmisionECfModule,
    CorrelativosModule,
    WhatsappConfigModule,
    EmailConfigTenantModule,
    WhatsappBotModule,
    PasarelaCobroModule,
    DocumentosPublicosModule,
    ReportesModule,
    ReportesFiscalesModule,
    CotizacionesModule,
    RemisionesModule,
    RecordatoriosModule,
    ContabilidadModule,
    NominaModule,
    FeriadosModule,
    PuestosModule,
    LeyesFiscalesModule,
    PlantillasHorarioModule,
    PosModule,
    IaModule,
    BancosModule,
    FormasPagoModule,
    UnidadesMedidaModule,
    CategoriasModule,
    CategoriasClienteModule,
    CategoriasProveedorModule,
    CentrosCostoModule,
    ListasPrecioModule,
    AtributosModule,
    VariantesModule,
    GastosMenoresModule,
    DepositosBancariosModule,
    ComentariosDocumentoModule,
    ReportesTenantModule,
    ProyectosModule,
    InmobiliariaModule,
    VehiculosModule,
    TareasPersonalesModule,
    CategoriasIncentivoModule,
    TravelModule,
    TravelConfigModule,
    PublicacionesSocialesModule,
    OfertasModule,
    ComisionesModule,
    LealtadModule,
    CajasModule,
    TasasCambioModule,
    BonosModule,
    EcommerceModule,
    ClienteTiendaAuthModule,
    AuditoriaModule,
    CrmModule,
    PlataformaAplicacionesModule,
    PlataformaProyectosModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: ModuloActivoGuard },
    // PlatformPermissionsGuard NO va acá (a diferencia de los de arriba):
    // Nest ejecuta los guards globales ANTES que los de @UseGuards() a
    // nivel de controller, y PlatformAuthGuard (el que realmente puebla
    // request.user para rutas de plataforma) es de controller, no global
    // — si PlatformPermissionsGuard fuera global correría primero y
    // request.user siempre estaría vacío. Por eso se aplica junto a
    // PlatformAuthGuard en cada controller de plataforma:
    // @UseGuards(PlatformAuthGuard, PlatformPermissionsGuard).
    { provide: APP_INTERCEPTOR, useClass: AuditLogInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantMiddleware).forRoutes('*');
  }
}
