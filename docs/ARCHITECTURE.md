# Arquitectura

## Multi-tenancy: single DB + tenantId + RLS

Se eligió **una sola base de datos PostgreSQL**, con `tenantId` como
columna en cada tabla de negocio, en vez de schema-por-tenant o
DB-por-tenant. A la escala objetivo (~50 tenants año 1, con vista a
~500), schema/DB-por-tenant hace que cada migración de Prisma haya que
correrla N veces y satura el pool de conexiones; single DB con un único
pool y una única migración escala mejor operativamente.

El aislamiento tiene dos capas:

1. **Aplicación** (capa principal): `TenantPrismaService`
   (`backend/src/prisma/tenant-prisma.service.ts`) es un provider
   *request-scoped* que envuelve el cliente de Prisma con una
   [Client Extension](https://www.prisma.io/docs/orm/prisma-client/client-extensions)
   que inyecta automáticamente `tenantId` en el `where` de toda lectura/
   escritura y en el `data` de toda creación, para los modelos listados
   en `TENANT_SCOPED_MODELS`. Los repositorios de cada módulo usan
   `tenantPrisma.client`, nunca el `PrismaService` singleton directamente
   (salvo en listeners de eventos fuera de contexto de request — ver
   Notificaciones/Webhooks abajo).

   **Cuidado con las tablas "hijas" sin `tenantId` propio** (`stock`,
   `precios`, `linea_factura`, etc. — ver DATABASE.md): la inyección
   automática solo protege cuando se consulta la tabla PADRE (que sí
   tiene `tenantId`). Si un endpoint recibe un id de la tabla padre desde
   el cliente y consulta la tabla hija directamente con ese id
   (`stock.findMany({where:{bodegaId}})`), **no hay ningún filtro
   automático** — fue exactamente el bug real encontrado en
   `GET /inventario/stock/:bodegaId` y en todo `PreciosService`: cualquier
   `bodegaId`/`productoId` de otro tenant, adivinado o filtrado, permitía
   leer y corromper su stock/precios. La corrección (`InventarioService.
   validarPertenencia`, `PreciosService.*`) resuelve primero el padre
   (`Producto`/`Bodega`, sí tenant-scoped) vía `TenantPrismaService` antes
   de tocar la tabla hija — si el padre no pertenece al tenant, lanza 404
   antes de llegar a la tabla hija. Cualquier módulo nuevo que reciba un
   id de una tabla padre tenant-scoped para operar sobre una tabla hija
   sin `tenantId` propio debe seguir este mismo patrón.

   **Otra variante del mismo tipo de bug, más simple pero igual de real**:
   un modelo que SÍ tiene su propia columna `tenantId` pero simplemente se
   olvidó agregar a `TENANT_SCOPED_MODELS` al crearlo. Encontrado
   2026-11-23 (al diseñar Depósito bancario, docs/PLAN.md) en `CentroCosto`
   (punto 3 de parametrización de cuentas, 2026-11-23): su repositorio
   (`listar()`/`buscarPorId()`) no filtraba `tenantId` a mano en ningún
   lado — un comentario del propio código incluso afirmaba "tenant-scoped
   vía TenantPrismaService" dando por sentado que la inyección automática
   estaba activa, sin verificarlo. Sin esa entrada, `listar()` devolvía
   centros de costo de TODOS los tenants, y `buscarPorId()` aceptaba el id
   de cualquier tenant. Corregido agregando `CentroCosto` y
   `ConfiguracionCuentaContable` (mismo punto, sin bug activo porque ese sí
   filtraba tenantId a mano, pero igual faltaba por consistencia) a
   `TENANT_SCOPED_MODELS` y a `enable-rls.sql`. **Al agregar un modelo
   nuevo con columna `tenantId` propia, agregarlo a la lista es el primer
   paso, no un detalle a repasar después** — un repositorio que confía en
   la inyección automática sin agregarlo falla en silencio (sin error, sin
   excepción — simplemente no filtra nada).
2. **Base de datos** (defensa en profundidad — implementada y verificada):
   `prisma/sql/enable-rls.sql` activa Row-Level Security en Postgres
   (`ENABLE` + `FORCE`) para las tablas tenant-scoped, con una policy que
   compara `"tenantId"` contra `current_setting('app.tenant_id', true)`.
   Esto protege de verdad porque, a diferencia del rol de migraciones
   (`sol`/`POSTGRES_USER`, superusuario, ignora RLS por completo), el
   tráfico HTTP normal corre con un rol restringido nuevo (`sol_app`,
   `APP_DB_USER`/`APP_DATABASE_URL`) sin privilegios de superusuario ni
   `BYPASSRLS` — creado con `pnpm --filter ./backend db:app-role` (una
   vez) y las policies aplicadas con `db:rls` (después de cada
   migración).

   `AppPrismaService` (`backend/src/prisma/app-prisma.service.ts`) es el
   singleton conectado como `sol_app` — un `PrismaClient` nuevo, no el
   `PrismaService` de siempre, para no agotar el pool de conexiones
   abriendo una conexión nueva por request. `TenantPrismaService` lo
   extiende por request (barato, no abre conexión) y, antes de cada
   operación, aplica `SELECT set_config('app.tenant_id', ...)` dentro de
   una transacción — o bien la que ya esté abierta (`$transaction`,
   interceptado con un `Proxy` porque Prisma no permite overridearlo vía
   extensión), o bien una transacción de una sola operación abierta para
   ese propósito si la llamada es suelta. Un `AsyncLocalStorage` marca
   "esta transacción ya tiene SET LOCAL aplicado" para no volver a
   envolver ni a re-setear innecesariamente dentro de un mismo `tx`.

   **Ojo con las tablas "hijas" también acá**: la wrapping de SET LOCAL
   no se puede limitar a `TENANT_SCOPED_MODELS` (eso solo decide si se
   inyecta `tenantId` en el `where`/`data`) — un modelo hijo sin
   `tenantId` propio (`LineaAsiento`, `LineaFactura`, `Stock`, etc.)
   puede filtrar/incluir una relación hacia un padre con RLS forzado
   (ej. `lineaAsiento.findMany({ where: { asiento: { fecha: {...} } } })`
   hace un `JOIN` contra `asientos_contables`); sin SET LOCAL en esa
   misma conexión, ese `JOIN` queda filtrado por la policy y devuelve
   cero filas aunque los datos sí pertenezcan al tenant — bug real
   encontrado en `CierrePeriodoService.cerrarPeriodo` al activar RLS
   (`lineasEnRango` no traía ninguna línea). Por eso el SET LOCAL se
   aplica a **toda** operación que pase por `TenantPrismaService`, no
   solo a los modelos tenant-scoped.

   También hay que threadear el `tx` explícitamente en cualquier helper
   invocado desde dentro de una transacción ya abierta — antes de RLS,
   `InventarioService.validarPertenencia` llamaba `this.db.producto...`
   (el cliente top-level) incluso cuando la invocaba
   `verificarYDescontarStockEnTx(tx, ...)`; sin RLS eso era inofensivo
   (cada conexión aplicaba el mismo filtro de `tenantId` en el `where`),
   pero con RLS esa consulta cae en una conexión sin `app.tenant_id`
   seteado y la policy la bloquea (0 filas, 404 "no encontrado") aunque
   el producto sí exista. Se corrigió agregando variantes `*EnTx`
   (`ProductosRepository.buscarPorIdEnTx`,
   `InventarioRepository.buscarBodegaPorIdEnTx`) y pasando el `tx` desde
   `validarPertenencia`.

   **Alcance de esta capa (decisión deliberada)**: RLS solo cubre el
   tráfico que pasa por `TenantPrismaService` (todo el HTTP normal). Los
   listeners de eventos (`ContabilidadEventosService`,
   `NotificacionesService`, `WebhooksService`) y el cron de
   `RecordatoriosService` (que además consulta **todos los tenants a la
   vez**, sin `tenantId` en el `WHERE`) siguen usando el `PrismaService`
   de siempre (rol `sol`, sin RLS) — ya filtran correctamente por
   `tenantId` en código y no procesan input de un atacante directamente,
   así que el riesgo que RLS mitiga (un bug futuro en un endpoint) no
   aplica ahí de la misma forma. Extenderles RLS requeriría reescribir
   `RecordatoriosService` para iterar tenant por tenant, fuera de
   alcance de esta pasada.

`TenantMiddleware` decodifica (sin verificar) el JWT lo antes posible en
el ciclo del request solo para tener `tenantId` disponible en logs/rate
limiting; la seguridad real la hacen `JwtAuthGuard` (verifica firma) y
`TenantPrismaService` (aísla los datos).

## RBAC

Nivel "medio": roles fijos semnbrados por tenant (Admin Total, Gerente,
Vendedor, Almacenero, Contador, Auditor — ver `prisma/seed.ts`), cada uno
con un conjunto de permisos (`facturacion.crear`, `inventario.ajustar`,
etc.) vía la tabla `role_permissions`. Los controllers declaran los
permisos requeridos con `@Permissions('facturacion.crear')` y
`PermissionsGuard` los valida contra los permisos que el JWT trae
aplanados desde el login (`AuthService.login`).

**Permisos en el frontend** (`frontend/src/contexts/AuthContext.tsx`):
la respuesta de `POST /auth/login` incluye `usuario.permisos` (el mismo
array aplanado que ya se calculaba para el JWT, ahora también expuesto
en el cuerpo de la respuesta) — el frontend lo guarda junto al resto de
`usuario` y expone `tienePermiso(clave)` vía `useAuth()`. Se usa para:

- Filtrar el `Sidebar` (nunca se muestra un enlace a una sección que el
  usuario no puede usar).
- `<RequierePermiso permiso="...">` (`components/organisms/
  RequierePermiso/`) envuelve el contenido de cada página y muestra un
  aviso en vez de disparar queries que el backend va a rechazar con 403.
- Botones de acciones mutables (crear/editar/anular/desactivar) se
  ocultan individualmente cuando el permiso `.crear`/`.editar` difiere
  del `.ver` que ya gatilló la página (p. ej. `EmitirNotaForm` requiere
  `facturacion.crear`, no solo `facturacion.ver`).

**Esto es 100% UX, no seguridad**: la aplicación real del permiso sigue
siendo enteramente responsabilidad de `PermissionsGuard` en el backend.
Un usuario que edite el JS del navegador o llame a la API directo sigue
bloqueado igual que siempre — ocultar el botón solo evita que alguien
autorizado normal se tope con un 403 innecesario, y le muestra de
entrada solo lo que puede usar.

## Concurrencia y atomicidad en flujos multi-paso

Varios flujos que tocan más de una tabla (o más de una fila) tenían el
mismo patrón de bug: cada paso confirmaba por su cuenta, así que un
fallo a mitad de camino dejaba los pasos anteriores YA aplicados sin
que el paso que falló se completara nunca — inconsistencia real, no
solo teórica (se encontró corriendo los e2e, no por inspección).

- **NCF duplicado bajo concurrencia** (`FacturacionRepository.
  siguienteNcf`): calcular `secuenciaActual + 1` en JS a partir de un
  valor leído y escribirlo de vuelta permitía que dos facturas
  concurrentes leyeran el mismo valor y terminaran con el mismo NCF —
  violación real de la norma DGII de unicidad/secuencialidad. Se
  corrigió usando `{ increment: 1 }`, que Postgres ejecuta como
  `UPDATE ... SET x = x + 1` relativo al valor de la fila en ese
  momento (bajo su lock de fila), no al valor leído antes — dos
  transacciones concurrentes se serializan en ese `UPDATE` y cada una
  incrementa desde el valor ya actualizado por la anterior.
- **Correlativo de asiento contable perdido silenciosamente**
  (`AsientosContablesRepository.crear`/`crearGlobal`): el mismo patrón
  de "leer MAX, sumar 1 en JS" sobre `AsientoContable.numero` permitía
  que dos asientos concurrentes (p. ej. dos facturas creadas a la vez,
  cada una disparando su propio listener fire-and-forget) calcularan el
  mismo número; el `@@unique([tenantId, numero])` evitaba el duplicado,
  pero antes de este fix la colisión (P2002) se propagaba sin
  reintentar — uno de los dos asientos simplemente no se creaba, con el
  error solo logueado. Se corrigió con un reintento acotado
  (`conReintentoDeNumero`, hasta 5 intentos) que recalcula el MAX en
  cada intento — seguro porque, a diferencia del NCF, este número es
  solo una referencia interna sin continuidad legal estricta.
- **`FacturacionService.crear()`/`.anular()` no eran atómicos**: el
  descuento/reintegro de stock, el consumo de NCF y la creación/cambio
  de estado de la factura corrían como llamadas sueltas, cada una con
  su propia transacción (o ninguna). Un fallo a mitad de camino (p. ej.
  la línea 2 de 3 sin stock suficiente) dejaba el stock de las líneas
  anteriores ya descontado sin ninguna factura que lo justifique. Se
  corrigió envolviendo los tres pasos en una sola transacción
  (`tenantPrisma.client.$transaction`), con variantes `*EnTx` de los
  métodos de `InventarioService`/`FacturacionRepository` que reciben el
  `tx` en vez de abrir el suyo propio. Los métodos originales
  (`verificarYDescontarStock`, `entradaStock`, `siguienteNcf`,
  `crearFactura`, `anular`) siguen existiendo sin cambios para quien no
  necesite esta atomicidad cruzada (siguen abriendo su propia
  transacción internamente).
- **`InventarioService.transferirStock()` no era atómica**: restar en
  la bodega origen y sumar en la destino eran dos llamadas
  independientes; si la segunda fallaba, el producto quedaba
  descontado del origen sin acreditarse en ningún lado (inventario
  perdido de verdad). Se corrigió con `InventarioRepository.transferir`,
  que hace ambos movimientos en una sola transacción.
- **`ComprasService.recibir()` no era atómica**: crear la recepción,
  actualizar `cantidadRecibida` por línea, mover stock, y actualizar el
  estado de la orden eran pasos sueltos — mismo problema. Se corrigió
  igual, con el `tx` compartido entre `ComprasRepository` (que ahora
  recibe `tx` explícito en `crearRecepcion`/`actualizarCantidadRecibida`/
  `actualizarEstado`/`buscarPorIdEnTx`, ya que estos métodos SOLO se
  usan dentro de `recibir()`) e `InventarioService.entradaStockEnTx`.

**Fuera de alcance deliberadamente**: la validación de "stock nunca
negativo" (`verificarYDescontarStock`) sigue teniendo una ventana TOCTOU
bajo concurrencia (lee el disponible, decide, y recién después
descuenta) — dos ventas concurrentes sobre el mismo producto/bodega
podrían ambas pasar la validación. Cerrar esa ventana del todo
requeriría un `UPDATE` condicional atómico (`WHERE cantidadActual -
cantidadReservada >= cantidad`) en vez de leer-y-decidir, que no se
implementó en esta pasada — el fix de arriba soluciona la atomicidad
del flujo completo (todo-o-nada ante un fallo), no esta carrera
específica de lectura-antes-de-escribir.

## Notas de crédito/débito: efecto en inventario y anulación

Una nota de crédito (`tipoFactura: NOTA_CREDITO`) devuelve mercancía —
`FacturacionService.crear()` la trata al revés de una venta normal:
llama `entradaStock` (no `verificarYDescontarStock`) y guarda
`subtotal`/`itbis`/`total` **en negativo**, para que sumar todas las
facturas de un rango (dashboard, reportes) dé directamente el neto
correcto sin que cada consulta necesite conocer el `tipoFactura`. Una
nota de débito (`NOTA_DEBITO`) es un ajuste monetario sin contrapartida
física — no toca inventario en absoluto.

`anular()` reversa el efecto de inventario de la factura que anula
(devuelve stock si era una venta normal, lo retira de nuevo si era una
nota de crédito), y es idempotente por diseño: anular una factura ya
`ANULADA` lanza 400. El punto delicado es **anular una venta que ya tiene
notas de crédito parciales**: `Factura.bodegaId` (agregado para esto — no
existía antes) permite saber a qué bodega reintegrar, y
`buscarPorId` trae `notasRelacionadas` (las notas de crédito `EMITIDA`
que la referencian) para calcular cuánto de cada línea **ya se devolvió**
antes de reintegrar — sin esto, anular duplicaría la devolución de lo que
una nota parcial ya había devuelto (bug real encontrado probando a mano
contra Docker, no solo con mocks: unit tests con repos falsos no lo
detectaron porque el mock no modelaba la relación entre notas y su
factura origen).

**Módulo propio de Notas** (Fase 4a de adopción de Cuadre,
`frontend/src/pages/NotasCredito.tsx`, ruta `/notas-credito`): antes
`EmitirNotaForm` solo existía como modal colgado de la pantalla de
Facturación, sin listado dedicado. Nada nuevo del lado de negocio —
reusa el mismo `EmitirNotaForm` y el mismo `FacturasTable`, que ganó un
prop `tiposFactura?` para filtrar el listado (`['NOTA_CREDITO',
'NOTA_DEBITO']` acá). El filtro real vive en
`GET /facturas?tipoFactura=...` (repetible en el query string,
`ListarFacturasQueryDto`, `FacturacionRepository.listar` arma
`{ tipoFactura: { in: [...] } }`) — el listado normal de Facturación
sigue sin mandar el parámetro, así que no cambia en nada.

## Ofertas — motor de descuentos automáticos (Fase 4b de adopción de Cuadre)

`backend/src/ofertas/` (`Oferta`, tenant-scoped) es un catálogo de
descuentos automáticos que se resuelven al facturar/cotizar — tres
alcances: `PRODUCTO` (un producto puntual), `CATEGORIA` (todos los
productos de una categoría) y `CARRITO` (sobre el subtotal completo de
la venta, con `montoMinimoCarrito` opcional). `productoId`/
`categoriaId`/`montoMinimoCarrito` son mutuamente exclusivos según
`alcance` — validado en `OfertasService.validarAlcance` (el schema no
lo puede exigir, son todas columnas nullable), mismo criterio que
`ProductosService.validarComponentes` para las reglas de COMBO.

**Combinación de ofertas simultáneas — ampliado en ítem A-2** (ver
subsección "A-2" más abajo para el mecanismo completo): originalmente,
si una línea matcheaba más de una oferta se aplicaba siempre la de
mayor descuento (`Math.max`), nunca la suma. Con A-2 esto pasó a
depender de la columna `acumulable` de cada oferta — el criterio base
("gana la de mayor descuento entre las que compiten") se mantiene para
las no acumulables, y se suma aparte a las marcadas `acumulable`.

**Solo aplica a ventas nuevas** (`CONTADO`/`CREDITO`) — nunca a
`NOTA_CREDITO`/`NOTA_DEBITO`, que ajustan un monto YA facturado, no
calculan una venta fresca (`FacturacionService.crear`, guardia
`esVentaNormal`). Un descuento manual explícito en la línea (`linea.
descuento`, aunque sea `0`) siempre gana sobre el automático — nunca
se resuelve `OfertasService.resolverDescuentoLinea` si el caller ya
mandó un valor.

**Dos puntos de conexión** (decisión explícita del usuario — las
ofertas deben verse reflejadas antes de facturar, no solo al momento
de vender): `FacturacionService.crear()` (con lo cual `PosService` y
la conversión de Cotización→Factura lo heredan gratis, sin tocarlos)
y `CotizacionesService.calcularLineas()` — una cotización ya muestra
el precio con descuento. Remisiones NO lo necesita: `LineaRemision` no
tiene `precioUnitario` ni `descuento` en su modelo (documento sin
efecto fiscal, solo cantidades — ver "Cotizaciones y Remisiones" más
abajo).

**Descuento de carrito y prorrateo de ITBIS**: un descuento de
`CARRITO` no puede aplicarse como un número suelto al total — para que
el ITBIS de cada línea siga siendo correcto, `OfertasService.
resolverDescuentoCarritoTotal()` devuelve el monto total a descontar
(ya evaluado contra `montoMinimoCarrito`), y `prorratearDescuentoCarrito()`
(`backend/src/ofertas/prorratear-descuento-carrito.ts`, función pura
sin acceso a DB, testeada sin mocks) lo reparte proporcionalmente al
monto de cada línea (después de su propio descuento automático de
línea, si tuviera uno) — cada `FacturacionService.crear()`/
`CotizacionesService.calcularLineas()` suma ese extra al `descuento` de
la línea y recalcula `montoItbis`/`montoTotal` antes de sumar los
totales finales.

`ofertas.ver`/`ofertas.editar` son permisos nuevos en `PERMISOS_BASE`
— como con cualquier permiso agregado después de que un tenant ya fue
provisionado, no llega solo a tenants existentes (ver nota en
`backfill-permisos.ts`); correr `pnpm --filter ./backend
permisos:backfill` una vez.

**Previsualización antes de cobrar (`POST /pos/cotizar`)**: el POS
calculaba "Total a cobrar"/"Pendiente" en el navegador a partir del
carrito, sin conocer las ofertas que el backend recién resolvía dentro
de `FacturacionService.crear()` — si el cajero completaba el pago
exacto según ese estimado sin descuento, la venta explotaba con el
`BadRequestException` existente "La suma de los pagos... no coincide
con el total de la venta" en cuanto había una oferta vigente (bug real,
encontrado al verificar Bonos junto con Ofertas). Se resolvió
extrayendo el cálculo de líneas/descuento/ITBIS de `crear()` a
`FacturacionService.calcularLineasYTotales()` (privado, sin efectos
secundarios), reusado por un nuevo método público `cotizar()` — mismo
resultado que `crear()` pero sin abrir transacción ni tocar stock/NCF/
pagos. `PosService.cotizar()`/`POST /pos/cotizar` (`pos.editar`) lo
exponen al POS: `TurnoCajaDetalle.onAbrirCheckout()` lo llama al armar
el carrito, ANTES de abrir el modal de pago, y el checkout se arma
sobre ESE total ya resuelto — no sobre el estimado del navegador.

### A-2 — Motor de ofertas ampliado: BOGO, tope, acumulabilidad y prioridad

Amplía el motor de la sección anterior sin tocar sus dos puntos de
conexión (`FacturacionService.crear()`/`CotizacionesService.
calcularLineas()`) ni el prorrateo de carrito — todo el cambio vive
dentro de `OfertasService`.

**`TipoDescuentoOferta.BOGO`** ("Compra X Lleva Y" / "Segunda Unidad",
`Oferta.valor` ahora nullable porque BOGO no lo usa):
`comprarCantidad`/`llevarCantidad` (la "X"/"Y") son obligatorios solo
para este tipo (`OfertasService.validarTipoDescuento`), y
`porcentajeDescuentoLlevar` (0-100, default 100) define qué tan
"gratis" es la unidad llevada (50 = "segunda unidad a mitad de
precio"). Cálculo (`montoDescuentoOferta`):

```
tamanoGrupo = comprarCantidad + llevarCantidad
gruposCompletos = Math.floor(cantidad / tamanoGrupo)
unidadesConDescuento = gruposCompletos * llevarCantidad
descuento = unidadesConDescuento * precioUnitario * (porcentajeDescuentoLlevar / 100)
```

Un grupo incompleto no aporta descuento — hay que completar la compra
(mismo criterio que cualquier promoción real). BOGO se restringe a
`alcance PRODUCTO`/`CATEGORIA` (400 si se intenta con `CARRITO` —
"comprar X unidades" no tiene sentido sobre un total sin unidad que
contar).

**`descuentoMaximoMonto`** (cualquier tipo): topa el descuento bruto de
UNA oferta antes de compararla con otras — sin esto, sin límite más
allá del propio monto de la línea/carrito que descuenta (el resultado
final tampoco puede superarlo, ya evitaba montos negativos desde
antes de A-2).

**Acumulabilidad y prioridad — decisión confirmada con el usuario**:
cada oferta pasa a tener `acumulable` (default `false`) y `prioridad`
(default `0`, menor = mayor prioridad). Cuando varias ofertas vigentes
matchean la misma línea/carrito, `OfertasService.combinarDescuentos`
las separa en dos grupos y calcula el descuento final como el MAYOR
entre:

- la SUMA de todas las marcadas `acumulable`, y
- la MEJOR (mayor descuento resultante) entre las NO acumulables —
  `prioridad` solo desempata si dos no acumulables devuelven el mismo
  monto, no cambia el número calculado.

Los dos grupos nunca se combinan entre sí (no se suma "el total
acumulable" + "la mejor no acumulable") — es una elección entre "sumar
lo acumulable" o "aplicar la mejor exclusiva en solitario", la que le
convenga más al cliente. El resultado sigue topado por la propia base
(línea o carrito) al final, igual que antes de A-2.

**`pagaComision`** (default `true`, columna en el mismo `Oferta` de
Cuadre): consumido por el ítem A-1 (comisiones de venta, ver más abajo)
— si es `false`, una línea descontada por ESTA oferta no genera
comisión.

**Vigencia por hora**: `fechaInicio`/`fechaFin` pasaron de fecha-only a
timestamp completo (el schema ya los tenía como `DateTime`, el límite
era solo de UI). El frontend usa `<input type="datetime-local">` +
`aFechaHoraUtc(valorLocal) = new Date(valorLocal).toISOString()` para
convertir el string sin zona horaria del input a un instante UTC
preciso antes de mandarlo a la API — mismo tipo de bug de zona horaria
ya documentado en otros campos de fecha de este proyecto, evitado acá
desde el origen en vez de parcheado después con `timeZone: 'UTC'` en
la visualización.

Migración: `20260828090000_ofertas_bogo_acumulable`.

### A-1 — Comisiones de venta de punta a punta

`backend/src/comisiones/` (`ComisionVenta`, tenant-scoped) calcula y
persiste una comisión por cada `LineaFactura` que corresponda — nunca
un endpoint de escritura: se genera sola, vía Event Bus
(`ComisionesEventosService` reacciona a `factura.creada`/
`factura.anulada`, mismo patrón que `ContabilidadEventosService` —
corre fuera de un request HTTP, usa `PrismaService` global + `tenantId`
explícito, y un fallo nunca tumba la venta que ya se facturó, solo se
loguea). El módulo solo expone 3 endpoints de lectura (los reportes).

**Decisiones confirmadas con el usuario** (`AskUserQuestion`):

1. **Configuración por producto**: `Producto.porcentajeComision`
   (% sobre el monto neto) o `Producto.montoComisionFijo` (RD$ por
   unidad) — mutuamente excluyentes (validado en `ProductosService.
   validarComision`, igual criterio que `Oferta.valor`/
   `comprarCantidad`). Sin ninguno de los dos configurado, el producto
   simplemente no genera comisión.
2. **Base de cálculo**: monto neto SIN ITBIS, después de descuento
   (`cantidad × precioUnitario − descuento` de la `LineaFactura`) — el
   ITBIS es del Estado, no ingreso del negocio.
3. **Acreditación**: solo si la factura tiene `vendedorEmpleadoId`
   (ventas de POS con vendedor elegido, ítem F-2 — `Factura.
   vendedorEmpleadoId`, distinto de `vendedorId`/`User`, que solo
   registra/cobra la venta). Sin eso, la venta no genera comisión —
   facturación normal fuera de POS no tiene forma de elegir un
   vendedor-empleado hoy.
4. **Anulación**: al anular la factura de origen, sus `ComisionVenta`
   se marcan `anulada: true` (nunca se borran, mismo criterio de rastro
   permanente que Contabilidad, aunque esto no sea un registro fiscal).

**Conexión con Ofertas (ítem A-2)**: `LineaFactura.pagaComision`
(nueva columna, default `true`) se resuelve UNA vez en
`FacturacionService.calcularLineasYTotales`, en el mismo punto donde ya
se resolvía el descuento automático de línea — `OfertasService.
resolverDescuentoLineaConComision` (variante de
`resolverDescuentoLinea` que además informa si el grupo de ofertas que
ganó incluye alguna con `pagaComision: false`, "todo o nada": una sola
oferta que no paga comisión dentro de la combinación ganadora anula la
comisión de TODA la línea, no se prorratea un "medio pago"). Un
descuento manual explícito en la línea (que ya gana sobre cualquier
oferta automática) deja `pagaComision: true` sin evaluar ninguna
oferta. Esta resolución queda **acotada a la oferta automática de
línea** — el descuento de carrito y el descuento general de documento
(ítem B-8) no afectan `pagaComision` (alcance reducido a propósito: son
descuentos repartidos, no atados a una oferta puntual con su propio
flag). `ComisionesEventosService.generarDesdeFactura` excluye
directamente en el `where` las líneas con `pagaComision: false`, así
que ni siquiera calcula su monto.

**Reportes** (`GET /comisiones/por-venta`\|`por-vendedor`\|
`por-producto`, permiso `comisiones.ver`): una sola consulta base
(`ComisionesRepository.listar`, tenant-scoped) y agregación en JS sobre
el resultado — mismo criterio que `ReportesService.reporteVentas`
(`reduce` en memoria, no `groupBy` de Prisma), suficiente para el
volumen esperado (comisiones solo existen para ventas de POS con
vendedor elegido, un subconjunto de las ventas totales).

Migración: `20260828100000_comisiones_venta`. Permiso nuevo
`comisiones.ver` (Admin Total, Gerente, Contador) — backfill con
`pnpm --filter ./backend permisos:backfill`.

### A-3 — Lealtad / puntos

`backend/src/lealtad/` (`ConfiguracionLealtad` + `MovimientoLealtad`,
ambos tenant-scoped) es un programa de puntos por venta, apagado por
defecto — mismo espíritu que el "Lealtad" de Cuadre (`/settings/rewards`),
sin Apple/Google Wallet (excluidos de este primer corte, decisión ya
registrada en el plan de integración).

**`ConfiguracionLealtad`** es una fila única por tenant (mismo patrón
"config singleton" que `PlataformaConfiguracion`, pero tenant-scoped):
`modoAcumulacion` (`POR_MONTO`/`POR_UNIDAD`), `montoPorPunto`
(obligatorio solo si `POR_MONTO`), `calcularSobre` (`SUBTOTAL`/`TOTAL` —
decisión confirmada con el usuario: configurable por tenant, no fijo),
`itemsConDescuentoGeneranPuntos`, `valorPunto` (RD$ que vale un punto al
canjear) y `diasExpiracion` (`null` = nunca expiran).

**Acumulación — reactor de eventos, igual patrón que Comisiones/
Contabilidad**: `LealtadEventosService` reacciona a `factura.creada`
(nunca bloquea la venta, un fallo solo se loguea) y, si el programa está
activo y la venta es `CONTADO`/`CREDITO`, calcula los puntos sobre las
líneas "calificantes" (todas si `itemsConDescuentoGeneranPuntos`, o solo
las que tienen `descuento: 0` si no) — `POR_MONTO`:
`floor(suma_de_bases / montoPorPunto)` (cada línea aporta
`cantidad×precioUnitario − descuento`, más `montoItbis` si
`calcularSobre: TOTAL`); `POR_UNIDAD`: suma directa de `cantidad`, sin
mirar el monto. Con `diasExpiracion` configurado, la acumulación queda
con `expiraEn = ahora + diasExpiracion` — sin eso, `expiraEn: null`
(nunca vence). Se persiste como una fila `MovimientoLealtad`
(`tipo: ACUMULACION`) con `puntosDisponibles` igual al total ganado —
ese campo es lo que se va consumiendo con el tiempo (canje/expiración),
mismo rol que `Lote.cantidadActual` en inventario.

**Canje — síncrono, dentro de la transacción de la venta (decisión
confirmada con el usuario), igual patrón que `BonosService.
procesarPagoEnTx`**: `FormaPago.esPuntosLealtad` (nueva fila sembrada
"Puntos de Lealtad", `FORMAS_PAGO_BASE`) marca una línea de pago para
canjear en vez de cobrar. `FacturacionService.crear()` llama
`LealtadService.procesarPagoEnTx(tx, tenantId, dto.clienteId, facturaId,
pago)` en el mismo loop que ya llamaba a Bonos, ANTES de tocar stock/
NCF — convierte el monto RD$ a puntos (`Math.ceil(monto/valorPunto)`,
redondeando a favor del negocio) y rechaza (400, aborta toda la venta)
si el programa no está activo, `valorPunto` es 0,
`puntosNecesarios < minimoParaCanjear`, o el cliente no tiene saldo. El
consumo real (`LealtadRepository.canjearEnTx`) descuenta primero los
lotes `ACUMULACION` más próximos a vencer (`ORDER BY expiraEn ASC NULLS
LAST, createdAt ASC`) — mismo criterio FEFO que el consumo de lotes de
inventario.

**Expiración — cron diario** (`LealtadExpiracionCronService`, patrón
`LotesCronService`/`RecordatoriosService`: cruza todos los tenants con
`PrismaService` global, **inyectado DIRECTO sin pasar por
`LealtadRepository`** — un `@Cron` no puede registrarse sobre un
provider que dependa de `TenantPrismaService`, `Scope.REQUEST`, bug real
ya encontrado con `BonosCronService`): busca lotes `ACUMULACION` con
`expiraEn` vencido y `puntosDisponibles > 0`, genera un
`MovimientoLealtad` (`tipo: EXPIRACION`) y descuenta del saldo del
cliente.

**Reversión al anular una factura** — `LealtadEventosService` reacciona
a `factura.anulada`: una `ACUMULACION` de esa venta pierde lo que le
quede sin canjear/expirar (nunca se borra, se marca `anulado: true`); un
`CANJE` de esa venta se reintegra como una **nueva** `ACUMULACION` sin
fecha de expiración (un reintegro no debería traer un vencimiento
arbitrario). **Limitación conocida, documentada a propósito**: esto NO
reconstruye los lotes exactos que ese canje consumió en su momento (si
ya se habían usado para otro canje posterior, esos siguen gastados) —
el saldo total del cliente siempre queda numéricamente correcto, pero
la fecha de expiración de los puntos reintegrados no es la original.

`Cliente.puntosLealtad` es un saldo denormalizado (mismo criterio que
`Stock.cantidadActual`) — la fuente de verdad es la suma de
`MovimientoLealtad`, mantenida consistente por `LealtadRepository` en
cada escritura.

Migración: `20260829090000_lealtad_puntos_enum` +
`20260829090001_lealtad_puntos` (separadas porque Postgres no permite
usar un valor de enum recién agregado — `PUNTOS_LEALTAD` — dentro de la
misma transacción que lo agregó). Permisos nuevos `lealtad.ver`
(+ Cajero/Supervisor de Caja, para ver el saldo del cliente al cobrar)
y `lealtad.editar` (Admin Total, Gerente) — backfill corrido.

## Bonos — gift cards canjeables como forma de pago (Fase 4c de adopción de Cuadre)

`backend/src/bonos/` (`Bono`, tenant-scoped) son gift cards emitidas en
lote (`POST /bonos/lotes`, hasta 500 por lote,
`EmitirLoteBonosDto.cantidad/montoPorBono/fechaVencimiento`) con código
generado (`generarCodigoBono()`, `BONO-` + 8 caracteres sin
ambigüedad O/0/I/1) y vencimiento configurable por lote — decisión
explícita del usuario, contra la alternativa más simple de "sin
vencimiento".

**Sin tabla de movimientos propia**: `Bono.saldoActual` es la única
fuente de verdad, descontada atómicamente dentro de la MISMA
transacción de la venta que lo canjea. El propio `PagoVenta` (filtrado
por `formaPago.esBono` + `referencia = código`) ya sirve como libro de
canjes — mismo criterio que `MovimientoInventario`/`LineaAsiento` como
libros canónicos en vez de tablas redundantes.

**Reusa el catálogo de `FormaPago` en vez de inventar schema nuevo**:
`FormaPago.esBono: Boolean` sigue el mismo patrón que `esEfectivo` —
identifica la forma de pago programáticamente sin comparar por
`nombre`. Ya existía una forma de pago puramente informativa ("Nota de
Crédito", sin validación real detrás); Bono es la primera con
validación de negocio y efecto secundario real (descuento de saldo) al
canjearse. Un tenant existente puede autoservirse la forma "Bono" desde
`FormasPagoPanel` (checkbox "Es canje de Bono...") — no hace falta
backfill para esto, a diferencia de los permisos nuevos.

**Punto de conexión — `FacturacionService.crear()`**: dentro de la
misma transacción de la venta, ANTES de descontar inventario (fail
fast), se recorre cada pago resuelto y se llama
`BonosService.procesarPagoEnTx(tx, tenantId, pago)`, que es un no-op
si `formaPago.esBono` es `false`. Si es un canje de Bono, valida en
orden: viene `referencia` (código) → existe el código → no está
`ANULADO` → no está vencido (por fecha, aunque el estado en la fila
todavía diga `ACTIVO` — cubre la ventana antes de que corra el cron
diario) → el saldo alcanza (con el mismo `EPSILON = 0.005` que
`PagosService`/`PagosPlataformaService`). Si pasa todo, descuenta el
saldo y deja el bono en `AGOTADO` si llegó a cero, o `ACTIVO` si le
queda remanente. `BonosRepository.buscarPorCodigoEnTx`/
`descontarSaldoEnTx` reciben y reusan el mismo `tx` que abrió
`FacturacionService.crear()` — igual que con `InventarioService.
validarPertenencia`, si se usara el cliente top-level en vez del `tx`
recibido, RLS bloquearía la query en otra conexión sin el `SET LOCAL`
de esa transacción.

`BonosCronService` (`@Cron(CronExpression.EVERY_DAY_AT_8AM)`, patrón
igual a `RecordatoriosService`) marca `VENCIDO` los bonos cuya
`fechaVencimiento` ya pasó, vía `BonosRepository.marcarVencidosGlobal`
con el `PrismaService` global (no `TenantPrismaService`) — corre fuera
de cualquier request/tenant, mismo criterio que el resto de los crons.

`bonos.ver`/`bonos.editar` son permisos nuevos en `PERMISOS_BASE` —
igual que con `ofertas.*`, no llegan solo a tenants existentes; correr
`pnpm --filter ./backend permisos:backfill`. `bonos.ver` se otorga
también a Cajero/Supervisor de Caja (necesitan poder ver el catálogo al
cobrar), `bonos.editar` queda solo para Admin Total/Gerente.

## Kardex (Fase 5a de adopción de Cuadre)

Historial cronológico de `MovimientoInventario` por variante+bodega con
saldo corriente — `InventarioService.kardex()`
(`GET /inventario/kardex/:varianteId?bodegaId&desde&hasta`, permiso
`inventario.ver`), molde calcado de
`EstadosFinancierosService.libroMayor()` (Contabilidad): saldo inicial
acumulado antes de `desde` + movimientos del rango con saldo corriente
+ saldo final, **sin paginar** (mismo criterio que todos los reportes
de este proyecto — el rango completo se trae y se calcula en el propio
proceso Node). Frontend: `KardexView.tsx`, montado en un modal desde
`Inventario.tsx` (acción "Ver kardex" por fila de stock — sin selector
propio de producto/bodega, ya vienen resueltos por la fila elegida).

**`MovimientoInventario.direccion` (nuevo campo, `ENTRADA`/`SALIDA`)**:
`cantidad` siempre se guarda en valor absoluto
(`Math.abs(delta)`/`cantidad` positivo tal cual) — el signo real de un
movimiento no se puede inferir de `tipo` solo, porque `TRANSFERENCIA`
se usa para AMBOS lados de una transferencia (origen y destino, mismo
valor de enum) y `AJUSTE` puede ser positivo o negativo sin que quedara
registrado cuál. `direccion` se calcula automáticamente dentro de los
dos únicos escritores de bajo nivel de `InventarioRepository`
(`ajustarCantidadEnTx`: signo de `delta`; `descontarStockCondicionalEnTx`:
siempre `SALIDA`, por definición solo resta) — ningún caller externo
(Facturación, Compras, POS) tuvo que cambiar. **Limitación conocida**:
el backfill de la migración no puede reconstruir el signo real de
movimientos `AJUSTE`/`TRANSFERENCIA` anteriores a esta fase (el dato ya
se perdía al guardar `Math.abs(delta)`) — se asumieron `ENTRADA` por
defecto, así que el saldo inicial de un Kardex que cruce esa frontera
puede no ser exacto; desde esta fase en adelante el signo siempre es
correcto.

**`bodegaId` opcional (plan de integración Cuadre, ítem E-3)**: omitido,
`kardex()` agrega el movimiento de TODAS las bodegas del tenant — sin
ningún cambio en el cálculo de saldo corriente, porque cada fila de
`MovimientoInventario` ya trae su propio signo real vía `direccion`
(ver arriba), independiente de en cuál bodega ocurrió; cada fila
agregada incluye su `bodega` (`{id, nombre}`) para mostrarla en la
columna extra que aparece en `KardexView.tsx` solo en este modo
("Todas las bodegas").

## Costeo de inventario (Promedio Ponderado) y Costo de Ventas automático

Hasta esta pieza, Inventario llevaba cantidades (Kardex, arriba) pero
**nunca llevaba valor**: `Precio.costo` era un campo manual para calcular
margen de venta, no un costo que se recalculara solo con cada compra, y
la cuenta "Costo de Ventas" (`CODIGOS_CUENTA.COSTO_DE_VENTAS`, código
5010) existía en el catálogo contable pero ningún servicio la usaba
nunca — una venta nunca bajaba Inventario ni subía Costo de Ventas, así
que el Balance General no reflejaba la salida de mercancía vendida y no
se podía sacar margen bruto real de los libros. Encontrado auditando el
sistema contra un pedido explícito de motor de costeo real tipo
Softland/Exactus.

**`Stock.costoPromedio`** (nueva columna, una por variante+bodega, igual
granularidad que `cantidadActual`) es el costo promedio ponderado
vigente. Se recalcula **solo en una entrada con costo real asociado**:

- Recepción de compra (`ComprasService.recibir`, usa
  `LineaRecepcion.costoUnitario`, lo que el proveedor cobró de verdad).
- Transferencia recibida (`InventarioRepository.transferirEnTx` pasa el
  `costoPromedio` de la bodega ORIGEN como costo de la entrada en
  destino — una transferencia traslada valor, no lo revaloriza como si
  fuera una compra nueva).

Una **salida** (venta, ajuste negativo) consume al costo vigente sin
tocarlo — vender no cambia cuánto costó lo que queda en el estante. Un
**ajuste manual positivo sin costo informado** (el único caso de entrada
que queda sin blindar a propósito, ver "Fuera de alcance" más abajo)
tampoco lo toca — es indistinguible de "no sé cuánto costó esto",
preferible a inventar un número.

**Fórmula** (Promedio Ponderado estándar):

```
nuevoCostoPromedio = (cantidadAnterior × costoAnterior + cantidadEntrante × costoEntrante)
                      / (cantidadAnterior + cantidadEntrante)
```

Con stock previo en 0 (primera entrada, o se vendió todo antes), el
nuevo costo es directamente el de la entrada — sin eso la fórmula
dividiría por el denominador correcto pero el término `cantidadAnterior
× costoAnterior` sumaría basura si `costoAnterior` quedó en un valor
viejo de cuando había stock.

**Todo el cálculo vive en un único `INSERT ... ON CONFLICT DO UPDATE`
atómico** (`InventarioRepository.ajustarCantidadEnTx`, mismo criterio
anti-TOCTOU que `descontarStockCondicionalEnTx` con su `UPDATE`
condicional) — nunca "leer cantidad/costo actuales, calcular en JS,
escribir": dos entradas concurrentes sobre la misma variante+bodega
(ej. dos recepciones de compra en paralelo) podrían leer el mismo valor
"viejo" y promediar mal. Sin `costoUnitario` informado, se usa el
`upsert` simple de Prisma de siempre — cero cambio de comportamiento
para quien no participa de esta pieza.

### Costo de Ventas automático

`LineaFactura.costoUnitario` (nueva columna, nullable) es un snapshot
del `costoPromedio` realmente consumido/devuelto al mover stock para
esa línea — null para SERVICIO y líneas manuales (ítem B-9, nunca
mueven stock, nunca tienen Costo de Ventas). Para una línea COMBO,
`FacturacionService.crear()` acumula `cantidad × costoPromedio` de
**cada componente físico** (pueden venir de bodegas o historiales de
compra distintos) y lo guarda como costo unitario del combo entero —
coherente con lo que de verdad salió de Inventario, aunque ya no se
pueda desglosar por componente desde la factura.

`ContabilidadEventosService.alFacturarse`/`alAnularFactura` relee
`Factura.lineas` (mismo patrón que `alRecibirCompra` releyendo
`LineaRecepcion` — el evento no manda el detalle de líneas, el listener
lo busca) y suma `cantidad × (costoUnitario ?? 0)` de todas para armar
`costoVenta`. NOTA_CREDITO aplica el mismo signo que ya usa
`FacturacionService` para `subtotal`/`itbis`/`total` (sus líneas se
guardan en positivo, el signo es a nivel de documento) — así
`lineaSegunSigno` invierte Débito/Crédito automáticamente, sin rama de
código aparte. `AsientosContablesService.generarDesdeFactura` agrega
Débito Costo de Ventas / Crédito Inventario solo si `costoVenta` es
distinto de 0 — una factura toda de servicios nunca toca esas cuentas.

### Nota de Crédito — aproximación deliberada, no el costo exacto de la venta original

Una Nota de Crédito no guarda relación 1:1 con la línea de la venta que
devuelve (se recalcula independiente, solo atada a `facturaOrigenId` a
nivel de documento) — reconstruir el costo EXACTO de esa venta
específica exigiría una trazabilidad que el sistema no tiene. Se usa en
cambio el **costoPromedio vigente al momento de la devolución**: la
entrada de stock (`entradaStockEnTx`) no recibe `costoUnitario` (no
revaloriza el promedio como si la devolución fuera una compra nueva) y
el costo que se persiste en la línea de la nota es el que ya tenía el
stock en ese instante. Para la inmensa mayoría de las devoluciones
(cercanas en el tiempo a la venta) esto coincide con el costo real; el
error crece solo si pasó mucho tiempo y hubo compras intermedias a otro
precio. Mismo criterio aplicado a `anular()` reintegrando una venta
CONTADO/CREDITO: tampoco revaloriza el promedio al reintegrar — a
diferencia de la Nota de Crédito, ahí la reversa contable SÍ es exacta
(lee `costoUnitario` de la propia factura que se anula, no una
aproximación).

### Backfill y fuera de alcance (decisiones explícitas del usuario)

- **Stock existente antes de esta columna**: `costoPromedio` arranca en
  0 (default de schema) — correr
  `pnpm --filter ./backend costo-promedio:backfill` una vez por entorno
  para sembrarlo desde `Precio.costo` (lista GENERAL vigente) donde
  exista, la mejor aproximación disponible sin inventar un número.
  Idempotente (solo toca filas en `costoPromedio: 0` con
  `cantidadActual > 0`); loguea cuántas filas quedaron sin precio del
  cual aproximar.
- **Ajuste manual de inventario sin costo**: no pide costo en el
  formulario — una corrección de conteo no es una compra, y no hay
  dato confiable de qué costó. `costoPromedio` queda intacto.
- **Devolución a proveedor** (`LineaDevolucionCompra`, ya existía):
  saca stock sin revalorizar el promedio hacia abajo — decisión
  explícita de dejarlo fuera de esta entrega, caso más raro que el
  resto.
- **FIFO/Último Costo**: no se construyó una interfaz polimórfica para
  métodos de costeo alternativos — Promedio Ponderado es el único
  método real hoy, YAGNI hasta que alguien necesite de verdad otro.
- **"Solicitud de Compra" con límite de presupuesto**: gap encontrado en
  la misma auditoría, explícitamente fuera de alcance de esta entrega
  (la conversión de unidades de medida, el otro gap de esa auditoría,
  se construyó después — ver la sección siguiente).

## Conversión de unidades de medida

Gap real encontrado en la auditoría de la sección anterior: no había
forma de crear unidades de medida nuevas (`Producto.unidadMedida` era
una lista cerrada de valores fijos en código, ítem E-8 de Cuadre — ver
más abajo) ni de expresar que un producto se compra por Caja pero su
stock/venta vive en Unidad. Pedido explícito del usuario, con dos
decisiones de alcance tomadas en contra de la opción más simple que se
recomendó: **varias unidades alternativas por producto** (no una sola)
y **Compras y Ventas juntas** (Ventas, Fase 3, todavía no construida —
ver el final de esta sección).

### Catálogo y conversión por producto (Fase 1)

`UnidadMedida` (tenant-scoped, `codigo`/`nombre`/`activa`, sembrado al
provisionar con `UNIDADES_MEDIDA_BASE`: UND/CAJA/DOC/LB/KG/LT,
editable desde `/inventario/configuracion`) reemplaza de a poco al
viejo `UNIDADES_MEDIDA` (lista cerrada en TS, ítem E-8 de Cuadre) — ese
campo (`Producto.unidadMedida: String`) queda intacto y marcado
`@deprecated` en el schema, nunca se borra ni se reescribe desde el
formulario nuevo (compatibilidad con Excel import/reportes viejos).

El motor de conversión real es **opt-in por producto**, mismo criterio
que `controlaVencimiento`: `Producto.unidadMedidaBaseId` (nullable — la
unidad en la que viven `Stock`/`MovimientoInventario`/`Kardex`/
`costoPromedio`, nunca cambia una vez que el producto tiene
movimientos) y `ProductoUnidadConversion` (tabla hija sin `tenantId`
propio, igual patrón que `ComponenteCombo`: `productoId`,
`unidadMedidaId`, `factorConversion` — cuántas unidades BASE equivalen
a 1 de esa unidad alternativa, ej. 144 si "Caja" es la alternativa y la
base es "Unidad"). `ProductosService.validarUnidadesConversion` exige
una base antes de aceptar conversiones, rechaza que una conversión
coincida con la base o se repita, y valida cada id contra el catálogo
tenant-scoped. Un producto sin `unidadMedidaBaseId` sigue funcionando
exactamente igual que antes de esta feature.

**Diseño clave — la conversión se empuja al borde, nunca al centro**:
`Stock`/`MovimientoInventario`/`Kardex`/el motor de costeo (sección
anterior) siguen operando en unidades base, sin ningún cambio — la
conversión ocurre solo en el único punto de contacto de cada módulo con
`InventarioService`. `ProductosService.resolverFactorConversion(productoId,
unidadMedidaId?)` es el método central: sin `unidadMedidaId` (o si
coincide con la base) devuelve 1 (comportamiento histórico); si no
coincide con ninguna `ProductoUnidadConversion` del producto, 400.

### Compras (Fase 2)

`LineaOc`/`LineaRecepcion` ganan `unidadMedidaId`/`factorConversion` —
`cantidad`/`costoUnitario`/`cantidadRecibida` quedan en ESA unidad (ej.
10 Cajas a RD$72/Caja), nunca en unidades base. `factorConversion` es
un **snapshot** tomado con `resolverFactorConversion` al crear/editar
la OC (`ComprasService.crear()`/`actualizar()`) — si el catálogo de
conversión del producto cambia después, una OC ya emitida no se ve
afectada, mismo criterio que un precio ya facturado no cambia si la
lista de precios cambia después.

Al recibir (`ComprasService.recibir()`), `unidadMedidaId`/
`factorConversion` se **heredan** de la `LineaOc` correspondiente —
igual que `varianteId`, nunca se vuelven a pedir en
`RecibirOrdenCompraDto`. La conversión a unidades base ocurre ahí
mismo, en el único punto de contacto con `InventarioService.
entradaStockEnTx`: `cantidadBase = cantidadRecibida * factorConversion`,
`costoUnitarioBase = costoUnitario / factorConversion` (y la cantidad
de cualquier lote Fase 5b también va en base, es la que termina en
`Stock`). `LineaRecepcion` guarda `cantidadRecibida`/`costoUnitario` en
la unidad elegida (para mostrar/auditar), no el valor convertido.

`LineaOc.cantidadRecibida` (para decidir `RECIBIDA_PARCIAL`/
`RECIBIDA_TOTAL`, y lo que compara `ComprasService.devolver()`) se
acumula **en la unidad elegida al ordenar**, nunca en base — comparar
"pedido 10 Cajas" contra "recibido 10 Cajas" tiene que vivir en el
mismo espacio de unidades; convertir uno de los dos a base sin el otro
sería un bug real. Al devolver, mismo patrón que recibir: `cantidad`
(unidad elegida) se compara contra `cantidadRecibida` y actualiza la OC
tal cual, pero `InventarioService.verificarYDescontarStockEnTx` recibe
`cantidad * factorConversion` (base). `LineaDevolucionCompra` no lleva
`unidadMedidaId` propio — decisión de alcance acotado, audita en la
misma unidad que la OC (consultable ahí).

### Backfill y fuera de alcance

- **Tenants existentes**: `pnpm --filter ./backend
  unidades-medida:backfill` siembra `UNIDADES_MEDIDA_BASE` donde falte
  y vincula cada `Producto` sin `unidadMedidaBaseId` a una
  `UnidadMedida` creada (o encontrada) a partir de su `unidadMedida` de
  texto libre actual — no agrega ninguna `ProductoUnidadConversion`
  (esa es una decisión del admin del tenant, no algo inferible de datos
  viejos).
- **"Solicitud de Compra" con límite de presupuesto**: sigue fuera de
  alcance (ver la sección anterior).

### Ventas (Fase 3) — Facturación, Cotizaciones, Remisiones

Mismo patrón que Compras, aplicado a cada módulo de venta —
`LineaFactura`/`LineaRemision` ganan `unidadMedidaId`/`factorConversion`
(ambos necesarios: los dos mueven stock); `LineaCotizacion` gana solo
`unidadMedidaId` (nunca toca Stock, no necesita snapshot de factor).

**Facturación** (`FacturacionService.calcularLineasYTotales`) resuelve
`factorConversion` vía `ProductosService.resolverFactorConversion` para
una venta normal (CONTADO/CREDITO) — `cantidad`/`precioUnitario` quedan
en la unidad elegida, `costoUnitario` que arma el motor de costeo
(sección "Costeo de inventario" arriba) termina siendo
automáticamente "costo por unidad elegida" porque se divide por
`linea.cantidad` (no por la cantidad base) — ninguna fórmula de esa
sección necesitó cambiar. El único punto de contacto con
`InventarioService` (`verificarYDescontarStockEnTx`/
`entradaStockEnTx`/`expandirParaInventario`) recibe
`cantidad * factorConversion`.

**NOTA_CREDITO/NOTA_DEBITO — unidad heredada, nunca re-elegida**: la
unidad de cada línea de una nota se resuelve contra la línea de la
`facturaOrigenId` con el mismo `productoId` (`unidadMedidaId` del DTO
se ignora por completo para estas dos) — mismo criterio que
`ComprasService.devolver()` heredando de la `LineaOc`. Es necesario
para que `FacturacionService.anular()` pueda comparar
`yaDevueltoPorProducto` (acumulado de `lineaNota.cantidad` de todas las
notas contra una línea) contra `linea.cantidad` de la factura original
sin mezclar unidades — si una nota pudiera elegir una unidad distinta
a la de la venta, esa resta quedaría corrupta sin que nada lo avise.

**Remisiones** (`RemisionesService.resolverLineas`) resuelve y
snapshotea su propio `factorConversion` al crear/editar (como Compras)
porque una Remisión mueve stock ella misma en `cambiarEstado()`
(BORRADOR→ENTREGADA descuenta, ENTREGADA→ANULADA reintegra) — ninguno
de esos dos movimientos pasa por `FacturacionService.crear()`.
`convertirEnFactura()` solo propaga `unidadMedidaId` (no el factor):
`FacturacionService` resuelve el suyo fresco al convertir, igual
criterio que `precioUnitario` nunca se re-usa tal cual de un documento
a otro.

**Cotizaciones**: documento sin efecto fiscal, nunca toca
`InventarioService` — `calcularLineas` solo propaga `unidadMedidaId`
tal cual (sin resolver nada), y `convertirEnFactura()` lo pasa a
`LineaFacturaDto.unidadMedidaId`, donde recién se resuelve el factor.

**POS**: capa delgada sobre `FacturacionService.crear()` — el backend
ya soporta unidad de conversión en una venta de POS sin ningún cambio
adicional (`RegistrarVentaDto`/`CotizarVentaDto` reusan `LineaFacturaDto`
tal cual). `PosService.registrarDevolucion()` (Nota de Crédito desde
POS) tampoco necesitó cambios: no manda `unidadMedidaId`, así que
siempre hereda de la factura origen — mismo camino que cualquier otra
nota.

### El carrito del POS (`TurnoCajaDetalle.tsx`) y el precio por unidad alternativa

El carrito (~1800 líneas, pantalla de mayor tráfico del sistema — atajos
de teclado, aparcar/restaurar venta, descuentos, devolución) sí tiene
`SelectorUnidadLinea` por línea, con el mismo criterio de identidad que
el resto del carrito: `claveLinea` (productoId+varianteId) NO incluye
la unidad — cambiar de unidad es un campo mutable más de una línea ya
existente (como `precioUnitario`/`cantidad`), no crea una línea nueva.
Esto significa que **no se puede tener en el carrito, a la vez, "2
Unidades sueltas" y "1 Caja" del mismo producto** como dos líneas
separadas — agregar el mismo producto otra vez suma a la línea que ya
existe, en la unidad que esa línea ya tenga. Decisión de alcance
deliberada: evita rehacer la identidad de línea (y todo lo que la usa:
merge al agregar, descuento por línea, quitar del carrito) en la
pantalla más grande y de mayor riesgo del sistema, a cambio de un caso
de uso raro en la práctica.

**Hallazgo real durante la verificación en vivo**: `producto.precios[0]
?.precioVenta` (el precio de lista que `calcularLineasYTotales`/
`CotizacionesService.calcularLineas` usan como default cuando la línea
no manda `precioUnitario`) es **siempre el precio en la unidad BASE** —
no existe, en ningún punto del sistema, un "precio por Caja" propio.
Antes de este hallazgo, elegir una unidad alternativa y dejar el precio
en blanco habría vendido 1 Caja al precio de 1 Unidad, en silencio — un
error de monto real, no solo de presentación. Corregido con una
validación explícita en `FacturacionService.calcularLineasYTotales` y
`CotizacionesService.calcularLineas`: si la línea usa una unidad
distinta a la base (`factorConversion !== 1`, o `unidadMedidaId !==
producto.unidadMedidaBaseId` en Cotizaciones, que no resuelve el
factor) y no trae `precioUnitario`, 400 explícito en vez de un monto
incorrecto. El carrito del POS muestra el campo de precio editable
(igual criterio visual que `precioVariable`, ítem E-8) apenas se elige
una unidad alternativa, con un aviso explícito de que no hay precio
automático — y solo manda `precioUnitario` al backend cuando la línea
tiene una unidad elegida (una línea en la unidad base nunca lo manda,
conserva el comportamiento de siempre: precio resuelto en vivo contra
el catálogo al momento de la venta, no congelado al agregar al
carrito).

**Segundo hallazgo relacionado, también corregido**: el mismo payload del
carrito (`registrarVenta`/`onAbrirCheckout` en `TurnoCajaDetalle.tsx`)
nunca mandaba `precioUnitario` para NINGUNA línea, ni siquiera para un
producto `precioVariable` (ítem E-8) cuyo precio el cajero edita a mano
en el carrito — el campo se mostraba editable, pero el valor tipeado se
descartaba en silencio al cobrar, y la venta siempre terminaba cobrando
el precio vigente del catálogo. Preexistente, sin tests, no relacionado
con unidades — encontrado al revisar esta misma zona del código.
Corregido con el mismo mecanismo: se manda `precioUnitario` cuando la
línea es `precioVariable` O usa una unidad distinta a la base; cualquier
otra línea sigue sin mandarlo (el backend resuelve el precio vigente al
momento de la venta, no uno congelado al agregar al carrito). Verificado
en vivo: un producto `precioVariable` con precio de lista RD$100,
editado a RD$80 en el carrito, cobra RD$94.40 (80 + 18% ITBIS) en vez de
RD$118.00.

`VentaAparcadaLinea` (F12, "Guardar venta"/aparcar) sí persiste
`unidadMedidaId` (columna real, migración propia) — puramente para
restaurar el carrito tal cual quedó; nunca se usa para mover stock
desde ahí, y al recuperar la venta aparcada y cobrarla de verdad, es
`POST /pos/ventas` el que resuelve su propio `factorConversion` fresco,
igual que cualquier otra venta. El borrador silencioso del carrito
(`CarritoBorrador.lineas`, columna `Json`, autoguardado debounced en
cada cambio) también preserva la unidad sin necesitar ninguna migración
— es JSON libre, el campo nuevo en `LineaBorradorCarritoDto` alcanza.

**Cubierto con UI real, verificado en vivo** (crear, no solo backend):
`FacturacionNueva`/`CotizacionNueva` (vía el componente compartido
`TablaLineasEditable`, que de paso cubre `ModalGenerarCotizacionOportunidad`
del CRM), `CotizacionEditar`, `RemisionNueva`/`RemisionEditar`
(`SelectorUnidadLinea` propio, igual patrón que Compras), el carrito del
POS (`TurnoCajaDetalle.tsx`), y `EmitirNotaForm`/`ModalDevolucion` (solo
lectura — muestran la unidad heredada junto a "original"/"disponible",
nunca la dejan elegir). El componente compartido
`TablaArticulosDocumento` (usado por "Ver detalle" de Factura/
Cotización/Remisión) también muestra la unidad.

## Vencimientos — lotes con consumo FEFO (Fase 5b de adopción de Cuadre)

Control de vencimientos por lote, **opt-in por producto**
(`Producto.controlaVencimiento: Boolean`, mismo patrón que
`esEfectivo`/`esBono`) — un producto sin el flag sigue funcionando
exactamente igual que antes de esta fase, nunca exige lote. Nuevo
modelo tenant-scoped `Lote` (`id, tenantId, varianteId, bodegaId,
numeroLote, fechaVencimiento, cantidadActual`,
`@@unique([tenantId, varianteId, bodegaId, numeroLote])`) — el mismo
lote físico transferido a otra bodega es una fila nueva ahí, misma
granularidad que `Stock` (también por variante+bodega).

**FEFO ("first expired, first out") automático en la salida** — venta,
transferencia-origen, devolución a proveedor sin `loteId` explícito:
`InventarioRepository.consumirLotesFefoEnTx` recorre los `Lote` de esa
variante+bodega con saldo, ordenados por `fechaVencimiento asc`, y
descuenta hasta cubrir la cantidad, repartiendo entre varios lotes si
el primero no alcanza — decisión explícita del usuario: la venta
consume sola, sin que el cajero elija nada. Un caller puede pasar
`loteId` explícito para saltarse FEFO (devolución a proveedor, ajuste
manual negativo — ahí SÍ tiene sentido que el usuario elija, está
devolviendo/dando de baja un lote físico concreto).

**Un movimiento de `MovimientoInventario` POR LOTE tocado** (no uno
agregado): cuando el producto controla vencimiento,
`InventarioRepository.ajustarCantidadEnTx`/`descontarStockCondicionalEnTx`
escriben una fila por cada lote consumido/acreditado (cada una con su
`loteId` y su porción de `cantidad`) en vez de la fila única que
escriben para productos sin el flag — la suma da el total, y el Kardex
ya queda granular a nivel de lote sin tabla adicional. El
`UPDATE`/`upsert` de `Stock.cantidadActual` (el agregado) sigue
exactamente igual que antes de esta fase — misma garantía de
atomicidad ya probada contra condiciones de carrera, no se toca.

**`referenciaTipo`/`referenciaId` (ya existían en el schema, sin usar
en ningún lado hasta esta fase)**: cada movimiento de lote por venta
setea `referenciaTipo: 'FACTURA'`, `referenciaId: factura.id`; por
recepción de compra, `'RECEPCION_COMPRA'` + `recepcion.id`. Esto es lo
que le permite a una **Nota de Crédito reconstruir sola** (sin pedirle
nada al usuario) de qué lote(s) salió la venta original —
`InventarioRepository.reconstruirLotesDeVentaEnTx` consulta los
`MovimientoInventario` de esa factura y reparte la cantidad devuelta
proporcionalmente a como se consumió (ej. una venta de 5 que consumió
4 de un lote + 1 de otro, y se devuelven 3 → 2.4 al primero + 0.6 al
segundo). **Límite conocido**: no descuenta lo ya devuelto por notas de
crédito PREVIAS contra la misma factura+producto, así que una tercera
devolución parcial (rara) puede repartir levemente distinto de lo
ideal — el total devuelto siempre es el correcto, solo cambia a qué
lote se acredita. Un componente de COMBO con `controlaVencimiento`
tampoco reconstruye solo (solo la línea directa lo hace) — fallaría
pidiendo el lote, con un 400 claro en vez de corromper datos.

**`facturaId` se pre-genera** (`randomUUID()`, antes de abrir la
transacción) en `FacturacionService.crear()`: el descuento/reintegro de
stock corre ANTES de crear la fila `Factura` (ver "Concurrencia y
atomicidad" más arriba), pero necesita `referenciaId` para vincular sus
movimientos — Prisma acepta pasar un `id` explícito en `create()`
sobreescribiendo el `@default(uuid())`, así que se decide el id una
vez y se reusa en ambos lados.

**Bug real encontrado y corregido durante esta fase — RLS con el
cliente equivocado dentro de una transacción**: la primera versión de
`reconstruirLotesDeVenta` usaba `this.db` (el cliente top-level de
`TenantPrismaService`) en vez del `tx` de la transacción ya abierta por
`FacturacionService.crear()` — exactamente el bug ya documentado en
"Multi-tenancy: single DB + tenantId + RLS" más arriba
(`InventarioService.validarPertenencia`): la query cae en otra conexión
sin el `SET LOCAL app.tenant_id` de esa transacción y RLS la bloquea (0
filas), aunque los datos sí pertenezcan al tenant. Se corrigió
agregando la variante `reconstruirLotesDeVentaEnTx(tx, ...)`, que
recibe y reusa el mismo `tx` — encontrado manualmente (con RLS activo)
al verificar una Nota de Crédito real, no algo que un test con mocks
hubiera detectado.

**Integración por módulo**:
- `ComprasService.recibir()`: `LineaRecepcionDto` gana
  `numeroLote?`/`fechaVencimiento?` (obligatorios si
  `lineaOc.producto.controlaVencimiento` — mismo patrón ya usado hoy
  para chequear `tipo !== 'SERVICIO'`, el `producto` completo ya viene
  incluido).
- `ComprasService.devolver()`: `LineaDevolucionDto` gana `loteId?`
  (obligatorio si controla vencimiento, elegido a mano — nunca FEFO acá).
  `GET /inventario/lotes?varianteId&bodegaId` (permiso `inventario.ver`)
  lista lotes con saldo para ese selector.
- `InventarioService.ajustarStock()`: `AjustarStockDto` gana
  `numeroLote?`/`fechaVencimiento?` (si `cantidad > 0`, entrada) o
  `loteId?` (si `cantidad < 0`, salida — siempre explícito, una
  corrección manual apunta a un lote puntual, nunca FEFO).
- `InventarioService.transferirStock()`: sin cambios de DTO — FEFO
  automático en origen, mismo `numeroLote`/`fechaVencimiento`
  preservados en la fila nueva de destino.
- `FacturacionService.crear()`: sin cambios de DTO — la salida por
  venta ya es FEFO automático; la entrada por `NOTA_CREDITO`
  reconstruye lotes sola (ver arriba).

**Reporte + alerta de vencimientos**:
- `GET /inventario/vencimientos?diasProximidad` (default 30, permiso
  `inventario.ver`) — lotes con `cantidadActual > 0` y vencimiento
  dentro del rango, todas las bodegas del tenant (Patrón A de
  `reportes/`: sin paginar). Frontend: `VencimientosPanel.tsx`, en un
  modal desde `Inventario.tsx` ("Vencimientos próximos").
- `LotesCronService.avisarLotesPorVencer()`
  (`@Cron(CronExpression.EVERY_DAY_AT_8AM)`) recorre todos los tenants
  y emite `EVENTOS.LOTE_POR_VENCER` por cada lote con saldo dentro de
  30 días (fijo, no configurable por tenant en v1). Nuevo listener
  `NotificacionesService.alVencerLote()` (`@OnEvent`), calcado de
  `alBajarStock()`: notifica por EMAIL a `User` con rol
  `Admin Total`/`Almacenero`, `clave: 'lote_por_vencer'` — como con
  `stock_bajo`, si el tenant no creó su propia `NotificacionPlantilla`
  para esa clave, es un no-op silencioso.

**Alertas de inventario segmentadas en el Dashboard** (plan de
integración Cuadre, ítem E-4): antes, `GET /reportes/dashboard`
exponía un solo contador `productosStockBajo` (mezclaba "sin stock" y
"stock bajo pero > 0") y nada sobre vencimientos. `ReportesRepository.
alertasInventarioSegmentadas()` agrega 4 categorías —
`sinStock`/`stockBajo` (mismo `Stock` que `stockBajoConteo`, ahora
partido por `cantidadActual <= 0` vs. `0 < cantidadActual <
stockMinimo`) y `porVencer7Dias`/`vencidos` (`Lote`, umbral fijo de 7
días — **deliberadamente independiente** del umbral de 30 días del cron
de avisos de arriba: acá es solo lectura para un panel, no dispara
ninguna notificación). `productosStockBajo` (el contador viejo) se dejó
intacto para no romper a nadie que ya lo lea — `alertasInventario` es
un objeto nuevo, aditivo. Frontend: segunda fila de `StatCard` en
`Dashboard.tsx`, filtrada por la misma `sucursalId` que el resto del
dashboard.

**Bug real preexistente encontrado y corregido durante esta fase —
crons que nunca corrían**: al agregar `LotesCronService`, NestJS logueó
`"Cannot register cron job ... because it is defined in a non static
provider"` — y el MISMO warning ya existía para `BonosCronService`
desde que se implementó Bonos en Fase 4c (confirmado en los logs: el
warning aparece en cada arranque anterior, nunca solo desde esta fase).
Causa: `BonosCronService`/`LotesCronService` dependían de
`BonosRepository`/`InventarioRepository`, que a su vez dependen de
`TenantPrismaService` (`Scope.REQUEST`) — NestJS propaga el scope hacia
arriba en TODO el grafo de dependencias (aunque el método que el cron
realmente llama use `PrismaService` global, no `TenantPrismaService`),
así que ambos servicios de cron terminaban siendo REQUEST-scoped
también, y `@Cron` no puede registrar un provider sin una única
instancia estática — **el cron de vencimiento de Bonos nunca había
corrido desde que se implementó**. Se corrigió haciendo que ambos
crons inyecten `PrismaService` DIRECTO (sin pasar por el repositorio
respectivo) e inline su query, mismo patrón que
`RecordatoriosService`/`FacturasPlataformaCronService` (que nunca
tuvieron este problema, porque tampoco pasan por un repositorio
request-scoped).

**Bug real preexistente encontrado y corregido durante esta fase — una
orden de compra recién creada no se podía recibir nunca desde la UI**:
`frontend/src/pages/Compras.tsx` gateaba la acción "Recibir" con
`ESTADOS_RECIBIBLES = ['PENDIENTE', 'RECIBIDA_PARCIAL']` — pero
`'PENDIENTE'` no existe en el enum `EstadoOrdenCompra`
(`BORRADOR`/`ENVIADA`/`RECIBIDA_PARCIAL`/`RECIBIDA_TOTAL`/`CANCELADA`),
y toda orden nueva arranca en `BORRADOR` (default del schema) — sin
ningún endpoint de "aprobar"/"enviar" que la mueva a otro estado. Se
corrigió a `['BORRADOR', 'ENVIADA', 'RECIBIDA_PARCIAL']`.

## Cotizaciones y Remisiones

Documentos sin efecto fiscal que preceden a una factura, cada uno en su
propio módulo (`backend/src/cotizaciones/`, `backend/src/remisiones/`),
pero ambos reutilizan `FacturacionService.crear()` para el paso final de
"convertir en factura" — ninguno duplica la lógica de NCF/ITBIS/descuento
de stock.

- **Cotización**: `BORRADOR → ENVIADA → ACEPTADA/RECHAZADA`. "Vencida" es
  un estado **derivado**, no persistido: si `fechaVigenciaHasta` ya pasó y
  el estado real sigue en BORRADOR/ENVIADA, el servicio lo muestra como
  `VENCIDA` en la respuesta sin necesidad de un cron que actualice la fila.
  Al convertir, copia sus líneas (con el `precioUnitario` que ya tenía) a
  una factura nueva.
- **Remisión**: `BORRADOR → ENTREGADA → FACTURADA`. **"Remisión + stock"
  (2026-08-26)**: `BORRADOR → ENTREGADA` descuenta inventario de verdad
  (`RemisionesService.cambiarEstado`, misma transacción, mismas
  primitivas de `InventarioService` que usa `FacturacionService.crear()`
  — `verificarYDescontarStockEnTx`, con `expandirParaInventario` movido a
  `inventario/expandir-para-inventario.ts` para que ambos servicios lo
  reusen) — una remisión entregada representa mercancía que YA salió
  físicamente. `ENTREGADA → ANULADA` reintegra ese stock
  (`entradaStockEnTx`); `BORRADOR → ANULADA` nunca movió nada, no
  reintegra. Al convertir en factura, `FacturacionService.crear()` recibe
  `sinMovimientoInventario: true` si la remisión ya pasó por ENTREGADA
  (el stock ya se movió ahí, no hay que descontarlo dos veces) — si se
  convierte directo desde BORRADOR (sin pasar por ENTREGADA, camino que
  sigue existiendo), `crear()` descuenta como siempre. Antes de este
  ítem, la remisión no tocaba stock por sí sola (simplificación
  deliberada de v1, evitaba duplicar la lógica de movimiento en dos
  lugares) — se cerró esa brecha reusando en vez de duplicar. Al
  convertir, las líneas van sin `precioUnitario` (la remisión no guarda
  precio) — se resuelve al precio vigente del producto en ese momento,
  igual que una factura normal sin precio explícito.

Ambos quedan con `facturaId` (único) apuntando a la factura resultante
una vez convertidos, y no se pueden operar ni reconvertir después de eso
(`validarQueSigaAbierta` en cada servicio).

**Línea manual/libre (ítem B-9, 2026-08-26)**: `LineaFactura`/
`LineaCotizacion` ganan `productoId`/`varianteId` **nullable** +
`descripcionManual String?` — una línea sin producto del catálogo (ej.
"Instalación", "Servicio no catalogado"). Invariante "exactamente uno de
(`productoId`) o (`descripcionManual`)" validado en
`FacturacionService.calcularLineasYTotales`/`CotizacionesService.
calcularLineas` (`BadRequestException` si vienen los dos), **no** con un
CHECK de Postgres — mismo criterio de "invariante de aplicación" que ya
usa el proyecto para otros casos similares. Una línea manual:
- No resuelve variante/precio/oferta/ley fiscal — `precioUnitario` y
  `cantidad` pasan a ser explícitos y obligatorios (el DTO los exige con
  `@ValidateIf` cuando no hay `productoId`).
- Su ITBIS reusa el toggle `aplicaItbis` (B-7, ya existente): con
  `aplicaItbis !== false` aplica la tasa `ITBIS_GENERAL` del tenant
  (`ConfiguracionesService`, mismo origen que el recargo de B-4); con
  `false`, 0% — **no se agregó ningún campo nuevo para esto**.
- Nunca mueve inventario — `FacturacionService.crear()`/`anular()`
  saltan la línea entera con un guard `if (!linea.productoId) continue`
  antes de llamar a `expandirParaInventario` (mismo criterio que un
  `Producto.tipo === 'SERVICIO'`, que tampoco mueve stock).
- Nunca genera comisión — `ComisionesService.generarDesdeFactura` agrega
  `productoId: { not: null }` al `where` de origen.
- Queda fuera del reporte de rentabilidad y de las dimensiones
  `producto`/`categoria`/`codigoAlterno` de "ventas agrupadas" (ver
  sección de Reportes más abajo) — sin costo/variante real contra qué
  comparar, no se inventa uno ficticio.
- Al convertir una cotización con línea manual en factura, `descripcionManual`
  se propaga tal cual (el ITBIS se recalcula en `crear()` sobre la tasa
  vigente, no se snapshotea desde la cotización).
- Fuera de alcance a propósito: **Remisión** (no tiene campo de precio,
  no hay dónde encajar una línea manual con sentido) y el exportador
  fiscal 606/607/608 (confirmado que no lee `LineaFactura`, usa
  agregados de `RecepcionCompra` — cero impacto real ahí). La devolución
  de POS (`PosService.obtenerFacturaParaDevolucion`) y `EmitirNotaForm`
  (Nota de crédito/débito por NCF buscado) excluyen las líneas manuales
  de sus listas — no hay match posible sin `productoId`.

**Nota de mantenimiento**: agregar un permiso nuevo a `PERMISOS_BASE`
(`backend/src/tenants/roles-base.ts`) solo afecta tenants creados
**después** de ese cambio — los tenants ya provisionados no reciben el
permiso nuevo automáticamente en sus roles existentes (se descubrió al
agregar `cotizaciones.*`/`remisiones.*`: el tenant demo no podía usar los
endpoints nuevos hasta otorgárselos a mano). No hay todavía un mecanismo
de "backfill" de permisos para tenants existentes — si se necesita,
otorgarlos manualmente vía `rolePermission.create` o construir una
migración de datos para ese propósito.

## Reportes de ventas ampliados (plan de integración Cuadre, ítem J-2)

`ReportesRepository.facturasEnRangoConLineas()` es la query compartida
por dos endpoints nuevos — trae `Factura` (solo `CONTADO`/`CREDITO`
`EMITIDA`, una nota de crédito/débito no es una venta nueva) con
`lineas.producto.categoria`, `lineas.variante` (`codigoBarras` +
`precios` vigente de la lista `GENERAL`), `vendedorEmpleado` y
`formaPago` — todo en un solo `include`, sin N+1:

- **`GET /reportes/ventas/agrupado?dimension=...`**
  (`ReportesService.reporteVentasAgrupado`) agrega en Node (mismo
  criterio sin paginar que Kardex/libro mayor) por una de 6 dimensiones
  — `cliente`/`vendedor`/`formaPago` agregan a nivel de FACTURA
  completa; `categoria`/`producto`/`codigoAlterno` agregan a nivel de
  LÍNEA (una factura con productos de 2 categorías cuenta en ambas).
  Cubre "por Cliente/Categoría/Producto/Código Alterno/Tipo de
  Pago/Vendedor" de la comparación original — "Resumida/Detallada/por
  Fecha" ya existían en `reporteVentas`, y "Comisiones" queda
  deliberadamente fuera (ver ítem A-1, motor de comisiones completo).
- **`GET /reportes/ventas/rentabilidad`**
  (`ReportesService.reporteRentabilidad`) calcula margen bruto por
  producto: ventas netas (sin ITBIS) menos costo. **Limitación
  conocida**: usa el costo VIGENTE HOY de la variante (`Precio.costo`,
  lista `GENERAL`), no el costo real al momento de cada venta —
  `LineaFactura` no snapshotea costo (solo precio de venta), así que
  reconstruir el costo histórico exacto exigiría un modelo distinto;
  documentado en la UI (`ReporteRentabilidad.tsx`) para que no se lea
  como un número contable exacto. **Ítem B-9**: una línea manual/libre
  (sin `productoId`) se excluye de ambos reportes en las dimensiones que
  dependen de producto/variante — sin catálogo ni costo real contra qué
  agrupar/comparar.

Ninguno de los dos tiene exportador xlsx/pdf todavía (a diferencia de
`reporteVentas`/`reporteInventario`/`reporteCompras`) — se dejó fuera
para no duplicar el trabajo de armado de Excel/PDF por cada dimensión;
agregarlo es la extensión natural si se prioriza.

## Reportes fiscales DGII (606/607/608)

`backend/src/reportes-fiscales/` genera los tres formatos que exige la
Norma General 07-18: **607** (ventas, desde `facturas` EMITIDA), **608**
(comprobantes anulados, desde `facturas` ANULADA) y **606** (compras,
desde `recepcion_compra` — se usa la recepción, no la orden, porque es
ahí donde vive `facturaProveedorNumero`, el número del comprobante del
proveedor). Cada uno tiene una vista JSON (`GET .../607`) para revisar en
pantalla y una exportación a texto (`GET .../607/exportar`, `|` como
delimitador, fechas en `AAAAMMDD`).

**Limitación importante, y por qué existe**: el layout **exacto** de
estos archivos (orden de columnas, códigos de tipo de ingreso/bien/
anulación) no se pudo verificar byte a byte — los instructivos oficiales
de la DGII son PDFs no extraíbles como texto (se investigó a fondo:
múltiples fuentes secundarias corroboran QUÉ datos van en cada formato,
pero no el layout binario exacto, y la DGII solo valida eso de verdad con
su herramienta de pre-validación de la Oficina Virtual, a la que no hay
acceso aquí). Es exactamente el mismo tipo de bloqueo que ya existía para
la firma digital de e-CF: se implementa la lógica de datos (que sí se
puede verificar contra la propia base) y se documenta la brecha en vez
de fingir una certeza que no existe. **Antes de remitir esto a la DGII en
producción, hay que validarlo con esa herramienta oficial.** El
frontend (`Reportes` → pestaña "DGII") muestra esta advertencia también.

Por la misma razón de datos disponibles, **606 calcula el ITBIS por
línea** usando `producto.porcentajeItbis` (igual que facturación) en vez
de leerlo de un campo propio — `linea_recepcion` no guarda ITBIS todavía,
así que se deriva del producto en el momento de generar el reporte.

`itbis-resumen` no es un formato DGII per se — es el neto (607 - 606) que
alimenta la declaración de ITBIS; se agregó porque es un subproducto
directo de tener ambos formatos ya calculados.

**606 también incluye gastos menores** (ver sección de abajo): las filas
de `comprasRecibidasEnRango` (compras formales, con RNC de proveedor) y
`gastosMenoresEnRango` (mercado informal, `rncProveedor: ''`) se
mezclan y ordenan por fecha en `formato606()`.

**606 NO incluye todavía las columnas de ITBIS/ISR retenido** que sí
contempla el layout oficial: la retención (ver "Retenciones a
proveedores" más abajo) se registra por fecha de **pago** (`Pago`), no
por fecha de recepción/factura (`RecepcionCompra`, que es la fuente de
606) — mezclarlas correctamente exigiría relacionar cada pago con la(s)
línea(s) de recepción que salda, algo que el schema no modela hoy. Se
optó por un reporte separado (`retenciones-proveedores`, ver abajo) en
vez de forzar un cruce incorrecto entre dos períodos distintos.

## Retenciones a proveedores (ISR/ITBIS)

Cuando el tenant le paga a un proveedor por servicios, la DGII exige
retener parte del pago (ISR, Art. 309 — honorarios/alquileres/servicios
en general prestados por Personas Físicas; ITBIS, Art. 349, en ciertas
categorías de servicios) y remitirlo aparte a la DGII en vez de pagarlo
al proveedor. El disparador es **manual**: una casilla al registrar el
pago de una orden de compra (`PagosService.registrarPagoOrdenCompra`,
campos `retencionIsr`/`retencionItbis` en `Pago`) — el sistema no intenta
inferir automáticamente si un proveedor es persona física ni qué
servicio califica, eso lo decide quien registra el pago.

El monto bruto (`Pago.monto`) sigue siendo el que salda `OrdenCompra.total`
sin cambios; la retención solo afecta cuánto sale de Caja y a qué cuentas
se acredita (`AsientosContablesService.generarDesdePagoOrdenCompra`):
débito Cuentas por Pagar por el bruto, crédito Caja y Bancos por el neto,
crédito "ISR Retenido a Terceros por Pagar" (`2040`) y/o "ITBIS Retenido a
Terceros por Pagar" (`2050`) por lo retenido — cuentas nuevas en
`CUENTAS_BASE`, distintas de `2030 TSS e ISR por Pagar` (esa es de
nómina/empleados, declaración distinta).

La tasa de referencia (`CONFIGURACIONES_BASE.RETENCION_ISR_TASA`/
`RETENCION_ITBIS_TASA`, editable en Admin → Configuración general, mismo
mecanismo que `ITBIS_GENERAL`) es puramente informativa — igual que el
resto de `CONFIGURACIONES_BASE`, no se lee en ningún cálculo del backend,
ya que el disparador es manual y el monto retenido lo decide quien
registra el pago. **Default 15% de ISR**: hay referencias (no verificadas
contra una fuente oficial en tiempo real) de que la tasa subió de 10% a
15% para pagos del Art. 309 desde julio 2026 — confirmar antes de
producción, mismo tipo de brecha ya documentada para las tasas de TSS/ISR
de Nómina.

`ReportesFiscalesService.retencionesProveedores()` (endpoint
`GET /reportes-fiscales/retenciones-proveedores`) lista los pagos con
retención en un rango — junto con `retencionesNomina()` cubre las dos
secciones de la declaración mensual de retenciones que pide la DGII
(formulario IR-17); no es el layout oficial del formulario, son los
montos reales.

## Gastos menores y Bancos

Dos flujos coexisten a propósito y no se deben confundir:

- **`crearGasto`** (dentro de Contabilidad, `AsientosContablesService`):
  un asiento manual de 2 líneas (débito a una cuenta de gasto, crédito a
  una cuenta genérica), sin NCF, para quien solo necesita registrar un
  movimiento contable rápido.
- **`backend/src/gastos-menores/`** (`GastoMenorService.crear`): un flujo
  completo pensado para compras en el mercado informal — múltiples
  líneas (cada una con su propia cuenta de gasto, ITBIS % y cantidad),
  un **NCF autoasignado tipo `B11`** (o `E43` si el tenant está en
  modalidad e-CF, mismo campo `Tenant.modalidadFacturacion` de
  facturación) obtenido con el mismo mecanismo atómico
  (`NcfAsignado` + `{ increment: 1 }`) que usa `FacturacionService`, y
  una **cuenta bancaria** (`backend/src/bancos/`, modelo
  `CuentaBancaria`) como origen del dinero en vez de una cuenta contable
  cruda.

`CuentaBancaria` es deliberadamente una capa fina de UX, no un módulo de
conciliación bancaria (eso sigue fuera de alcance, ver más abajo): no
guarda saldo propio, no importa extractos ni concilia transacciones — el
saldo real vive en el libro mayor de la `cuentaContable` que tiene
vinculada (`GET /contabilidad/libro-mayor/:cuentaId`, ya existente).

**Secuencias de NCF por sucursal + umbral de alerta** (plan de
integración Cuadre, ítem B-2): `NcfAsignado` ganó `sucursalId` (nullable
= secuencia COMPARTIDA por todas las sucursales, comportamiento
histórico y default) y `umbralAlerta` (nullable = sin alerta).
`FacturacionRepository.siguienteNcfEnTx(tx, tipoNcf, sucursalId?)`
intenta primero la fila específica de la sucursal de la bodega de la
venta (resuelta en `FacturacionService.crear()` vía
`InventarioService.validarAccesoBodega`, ya necesaria para Fase 9) y
cae a la compartida si no existe — un tenant sin secuencias por
sucursal sigue funcionando exactamente igual que antes, sin ningún
cambio de comportamiento. `NcfService.crear()` exige que `sucursalId`
pertenezca al tenant (mismo patrón IDOR-safe de FKs suministradas por
el cliente) y valida en CÓDIGO que a lo sumo exista una fila compartida
activa por tipo — Postgres no deduplica `NULL` en el índice único
compuesto (`@@unique([tenantId, tipoNcf, sucursalId])`), así que esta
invariante no se puede expresar como constraint de DB (mismo criterio
que `PlantillaHorario.predeterminada`, código en vez de índice parcial).
`GastosMenoresRepository.siguienteNumeroEnTx` (B11/E43, sin concepto de
sucursal) filtra explícito `sucursalId: null` para no matchear
ambiguamente si alguna vez se crea una secuencia de esos tipos
específica de una sucursal. El umbral se evalúa en
`FacturacionService.crear()` después de tomar el NCF (necesita el valor
YA actualizado de `secuenciaActual`) y emite `EVENTOS.NCF_POR_AGOTARSE`
(consumido por `NotificacionesService.alAgotarseNcf`, mismo criterio
que `STOCK_BAJO` pero avisando solo a `Admin Total` — gestionar NCF es
`admin.configuracion`, exclusivo de ese rol) — como toda notificación de
este proyecto, requiere que el tenant tenga creada la plantilla
`ncf_por_agotarse` (Admin → Notificaciones); sin ella, no falla, solo no
envía nada (mismo degrade que el resto de `NotificacionPlantilla`).
Migración `20260826100000_ncf_sucursal_umbral`. El `PATCH` de una
secuencia pasó de identificarse por `tipoNcf` a por `id` (ver API.md) —
ya no es válido asumir una sola fila por tipo.

**Tipo de comprobante especial en Facturación** (plan de integración de
brechas Cuadre, ítem B-1): `FacturacionService.crear()` resolvía el
`TipoNcf` siempre de forma automática a partir de `tipoFactura`
(`NCF_POR_TIPO`/`ECF_POR_TIPO`, ambos `Record<TipoFactura, TipoNcf>`) — B14
(Régimen Especial) y B15 (Gubernamental) ya estaban en el enum `TipoNcf`
desde antes, pero ningún flujo real los podía producir. `CrearFacturaDto`
gana `tipoComprobanteEspecial?: 'REGIMEN_ESPECIAL' | 'GUBERNAMENTAL'` —
solo válido con `tipoFactura` CONTADO/CREDITO (una Nota de Crédito/Débito
sigue siendo siempre B03/B04, reversar un documento no cambia de
"régimen") — que sustituye el NCF resuelto automáticamente por B14/B15 (o
sus equivalentes electrónicos nuevos, `E44`/`E45`) vía el mapa
`TIPO_NCF_ESPECIAL`. Deliberadamente fuera de alcance: `B16`
(Exportaciones) y `B17` (Pagos al Exterior) — no tenemos ningún proceso de
negocio (venta de exportación, pago al exterior) que los produciría, así
que agregarlos al enum sin nada que los use sería una brecha decorativa,
no una brecha cerrada.

**Consecutivos automáticos genéricos** (plan de integración Cuadre, ítem
K-1): `backend/src/correlativos/`, un `Correlativo` por
`(tenantId, tipo)` — `TipoCorrelativo` = `COTIZACION`/`REMISION`/
`ORDEN_COMPRA`/`CAJA`/`PRODUCTO`/`CUENTA_CONTABLE`, `@@unique([tenantId,
tipo])`. Reusa el MISMO mecanismo atómico que NCF
(`CorrelativosRepository.siguienteEnTx`, `{ increment: 1 }` sobre
`siguienteNumero` dentro de la transacción del caller, formateado como
`prefijo + String(valorPrevio).padStart(digitos, '0')`) en vez de
inventar un patrón nuevo. Decisión confirmada con el usuario
(`AskUserQuestion`, alcance total): Cotización/Remisión/Orden de
compra/Caja consumen el correlativo automáticamente al crearse (el
`numero`/`codigo` deja de ser un campo del DTO de creación — cada
`service.crear()` ahora abre su propia `$transaction`, con variantes
`crearEnTx` de los repositorios correspondientes, mismo criterio
`*EnTx` que el resto del proyecto); Producto y CuentaContable
**mantienen el campo de texto libre** y solo suman un botón "Asignar"
(`POST /admin/correlativos/:tipo/siguiente`, sin permiso extra — el
formulario que lo llama ya está gateado por su propio permiso de
módulo) que rellena el campo sin bloquear que el usuario lo edite
después. Prefijo/próximo número/dígitos son editables desde Admin →
Facturación → Consecutivos (`GET`/`PATCH /admin/correlativos`,
`admin.configuracion`, mismo permiso que NCF) — el "próximo número" es
editable directamente (a diferencia de NCF, que no expone esto), porque
acá no hay una autorización DGII externa que ligue el rango. Seeding:
las 6 filas se crean al aprovisionar un tenant nuevo
(`TenantsRepository.crearConProvisioning`, mismo momento que
`Suscripcion`); tenants preexistentes necesitaron un backfill
(`pnpm --filter ./backend correlativos:backfill`, ya corrido en dev).

**Categoría de cliente y comprobante por defecto** (ítem E-5): nuevo
catálogo plano `CategoriaCliente` (`categorias-cliente/`, mismo molde que
`ListasPrecioModule` — crear/listar/actualizar, sin `eliminar`, se
desactiva) y `Cliente.comprobantePorDefecto` (enum `ComprobantePorDefecto`,
los mismos 4 valores seleccionables al facturar: `CONTADO`/`CREDITO`/
`REGIMEN_ESPECIAL`/`GUBERNAMENTAL`). El frontend (`ModalNuevaFactura` en
`Facturacion.tsx`) autoselecciona `tipoFactura`+`tipoComprobanteEspecial`
al elegir un cliente con este campo seteado — `CONTADO`/`CREDITO` fijan
`tipoFactura` y limpian el especial; `REGIMEN_ESPECIAL`/`GUBERNAMENTAL`
solo fijan el especial, dejando `tipoFactura` en lo que ya estuviera. Es
puramente un valor inicial — el usuario lo puede cambiar antes de guardar,
nunca bloquea.

**Forma de pago: tipo estructurado** (ítem E-11): `FormaPago.tipo` (enum
`TipoFormaPago`, 7 categorías calcadas del catálogo de Cuadre) es
puramente informativo — `esEfectivo`/`esBono` siguen siendo los flags que
gatillan comportamiento real (arqueo de caja del POS, canje de Bono) y no
se tocaron. Nullable: no hay forma confiable de inferir el tipo de una
fila con nombre personalizado ya existente, así que el backfill de la
migración solo clasificó las 7 filas de fábrica (`FORMAS_PAGO_BASE`) por
nombre exacto. "Crédito Cliente" ya existía como una de esas 7 filas de
fábrica desde antes de este ítem (solo el nombre) — clasificarla como
`CREDITO` no le agrega ningún comportamiento nuevo: sigue sin descontar
contra `Cliente.limiteCredito`. Implementar eso (pagar contra el balance
real de cuenta corriente del cliente) queda deliberadamente fuera de
este ítem — es una funcionalidad de cuentas por cobrar más grande,
candidata a su propia sesión de diseño, no un campo de catálogo chico.

**Toggle de ITBIS por línea y descuento general de documento** (plan de
integración Cuadre, ítems B-7/B-8): ambos viven en
`FacturacionService.calcularLineasYTotales()`, el único punto de cálculo
de líneas/totales (compartido por Facturación directa, Cotizaciones,
Remisiones y POS). `LineaFacturaDto.aplicaItbis` (default `true`, B-7)
fuerza 0% en esa línea sin tocar `producto.porcentajeItbis` — para una
venta puntual exenta. `CrearFacturaDto.descuentoGeneralPct`/
`descuentoGeneralMonto` (B-8, mutuamente excluyentes, 400 si vienen
ambos) reutilizan `prorratearDescuentoCarrito()` — la misma función pura
que ya reparte el descuento automático de Ofertas de carrito (Fase 4b)
— para repartir un descuento manual de documento completo entre las
líneas y recalcular el ITBIS de cada una. Se aplica DESPUÉS del
prorrateo de Ofertas (sobre lo que ya quedó tras ese descuento), así que
ambos se acumulan en vez de pisarse — mismo criterio de acumulación que
ya usa el descuento manual por línea sobre Ofertas automáticas. Ninguno
de los dos aplica a `NOTA_CREDITO`/`NOTA_DEBITO` (mismo guard
`esVentaNormal` que ya protegía el bloque de Ofertas: un ajuste sobre un
monto ya facturado no recalcula descuentos frescos). Implementado solo
en el formulario de Facturación (`ModalNuevaFactura`) — el POS no
necesitó UI nueva para B-8 porque `ModalDescuento` (F-1, "seleccionar
todos" + %/monto) ya logra el mismo efecto aplicando el mismo descuento
línea por línea.

**Condición de pago explícita** (plan de integración Cuadre, ítem B-6):
`Factura.plazoPagoDias` (`Int @default(30)`) YA existía en el schema
desde antes de este ítem y `RecordatoriosService` YA lo consumía
(`fecha + plazoPagoDias` para detectar facturas vencidas) — el gap real
no era el modelo, era que ningún flujo dejaba ELEGIRLO: `CrearFacturaDto`
no lo exponía, así que toda factura quedaba silenciosamente en el
default de 30 días. `CrearFacturaDto.plazoPagoDias?` (uno de
`15`/`30`/`45`/`60`/`90`, mismas opciones que el "Condición de Pago" de
Cuadre) se propaga a `crearFacturaEnTx` sin tocar el resto del cálculo
— sin enviarlo, se comporta exactamente igual que antes (Prisma cae al
default del schema). El frontend (`ModalNuevaFactura`) solo muestra el
selector cuando `tipoFactura === 'CREDITO'` (un `CONTADO` se paga ahora,
el plazo no tiene sentido) y calcula el "Vencimiento" mostrado como
`hoy + plazoPagoDias` en el navegador — mismo cálculo que
`RecordatoriosService`, sin persistir una columna redundante.

**Leyes Fiscales — reducción de ITBIS por producto** (plan de
integración Cuadre, ítem B-3): `LeyFiscal` (catálogo plano, `codigo`/
`nombre`/`porcentajeItbisAPagar`/`descripcion`/`activa`) se ata a
`Producto.leyFiscalId` — decisión explícita del usuario (no al Cliente
ni a la Factura): la reducción depende de QUÉ se vende (ej. materiales
de construcción bajo la Norma 07-2007), no de quién compra. En
`calcularLineasYTotales()`, el ITBIS efectivo de la línea es
`producto.porcentajeItbis * (leyFiscal.porcentajeItbisAPagar / 100)` —
ej. 18% normal con una ley al 10% da 1.8% efectivo. Se evalúa DESPUÉS
del toggle de ITBIS por línea (B-7): si `aplicaItbis: false`, el 0%
gana y la ley fiscal no tiene nada que reducir. `FacturacionRepository.
obtenerProductoConPrecioVigente` trae `leyFiscal.porcentajeItbisAPagar`
en el mismo `include` que ya resuelve precio/componentes — sin query
adicional. `LeyesFiscalesModule` es un catálogo standalone (mismo molde
que `CategoriasClienteModule`/`PuestosModule`), importado por
`ProductosModule` para validar el FK; `FacturacionModule` no lo importa
como servicio — solo lee el campo ya incluido en la query existente.

**Producto: campos avanzados** (plan de integración Cuadre, ítem E-8,
alcance reducido a propósito): de la lista completa auditada contra
Cuadre (OTP requerido, precio variable, unidad de medida real,
presentación de compra con conversión bulto→unidad, "es ingrediente",
"permite devolución", códigos alternos múltiples), se entregó lo que
tiene un efecto real y contenido en este release — **"Requiere OTP"**
(un flujo de autorización nuevo, mismo nivel de diseño que el PIN de
Fase 9, no algo para sumar como campo suelto), **presentación de compra
con conversión bulto→unidad** (toca `OrdenCompra`/`RecepcionCompra`, un
cambio real de UI+cálculo en Compras) y **códigos alternos múltiples**
(necesita una tabla hija nueva y tocar el matching de escaneo de
`VarianteProducto.codigoBarras` en el POS) quedan **deliberadamente
fuera** — cada uno es una pieza propia, no un campo agregado a
`Producto`. Entregado: `Producto.precioVariable` (habilita un input de
precio editable en la fila del carrito del POS —
`TurnoCajaDetalle.tsx`, en vez del precio fijo de catálogo; útil para
artículos de precio negociado o pesados sin báscula integrada),
`esIngrediente` (puramente informativo, no hay motor de recetas/BOM,
mismo criterio que `Categoria.color`), `permiteDevolucion` (default
`true` — `FacturacionService.crear()` rechaza con 400 una
`NOTA_CREDITO` que incluya un producto con este flag en `false`), y
`unidadMedida` pasó de `String` libre sin validar a una lista cerrada
de 10 valores (`UNIDADES_MEDIDA` en `crear-producto.dto.ts`) validada
con `@IsIn` — sin migración de columna (sigue siendo `String`, mismo
criterio que el propio catálogo sugería: "alcanza con ampliarlo si se
necesita una lista cerrada").

Al crear un gasto menor, `GastoMenorService` emite
`EVENTOS.GASTO_MENOR_CREADO` (mismo patrón fire-and-forget del Event
Bus) y `ContabilidadEventosService.alCrearGastoMenor` genera el asiento
(`AsientosContablesService.generarDesdeGastoMenor`): un débito por cada
línea a su cuenta de gasto, un débito a "ITBIS Adelantado" por el ITBIS
total (si > 0), y un crédito a la cuenta contable vinculada a la cuenta
bancaria por el total — `origen: 'GASTO_MENOR'`.

## Listados: búsqueda y paginación

Todos los endpoints de listado que pueden crecer sin límite (facturas,
clientes, productos, proveedores, compras, usuarios, notificaciones,
audit-log de plataforma) comparten el mismo contrato: `ListadoQueryDto`
(`backend/src/common/dto/listado-query.dto.ts`, query params `pagina`,
`tamanoPagina`, `busqueda`) de entrada, y `PaginaResultado<T>`
(`backend/src/common/types/pagina-resultado.ts`, `{ datos, total, pagina,
tamanoPagina }`) de salida — nunca un array plano, precisamente para que
el frontend pueda pintar controles de paginación reales con el total
verdadero, no solo el tamaño de la página actual. `paginar()` en el mismo
archivo centraliza el cálculo de `skip`/`take` con los defaults
(`pagina=1`, `tamanoPagina=20`).

Cada repositorio implementa su propio `busqueda` como un `OR` de
`contains`/`insensitive` sobre los campos de texto relevantes de ese
modelo (nombre, email, NCF, número de orden, etc.) — no hay un mecanismo
de búsqueda genérico entre modelos. Un módulo nuevo que liste algo que
pueda crecer debería seguir este mismo patrón en vez de devolver
`findMany()` sin paginar.

Nota: `productos` y `proveedores` ya tienen búsqueda/paginación en el
backend pero **no tienen página propia en el frontend todavía** (nunca la
tuvieron en este scaffold) — no es una regresión, es trabajo pendiente
si se decide construir esas pantallas de administración.

## Categorías de productos (jerarquía real, Fase 3a de adopción de Cuadre)

`Categoria` (`backend/src/categorias/`) reemplaza el antiguo
`Producto.categoria` de texto libre por un catálogo tenant-scoped con
jerarquía real: `categoriaPadreId` es una self-relation
(`@relation("JerarquiaCategoria")`) — mismo patrón ya presente pero sin
explotar en `CuentaContable.cuentaPadreId`/`subcuentas`
(`@relation("JerarquiaCuenta")`), no un esquema de prefijos de código.
`Producto.categoriaId` (`onDelete: SetNull`) apunta a ella.

`GET /categorias` sirve el listado plano (con `categoriaPadreId`); el
árbol se arma en el cliente (`frontend/src/lib/categorias-arbol.ts`,
`aplanarArbolCategorias()`, depth-first con `profundidad` calculada) para
pintar `<select>`/chips indentados sin construir un árbol de verdad en
el DOM — reusado por `SelectCategoria` (formularios de Productos/
Categorías), `CategoriasPanel` (admin) y `CatalogoProductosPos` (chips
del POS).

`categoriaPadreId` es una FK cliente-suministrable a una tabla
tenant-scoped: `CategoriasService.crear()`/`actualizar()` la validan vía
`CategoriasRepository.buscarPorId()` (auto-scoped por
`TenantPrismaService`, 404 cross-tenant) antes de usarla, mismo patrón
que cualquier otra FK de este tipo en el proyecto (ver
`ProductosService` para `categoriaId`). `actualizar()` además rechaza
auto-referencia directa y ciclos: `validarNoEsDescendiente` recorre
hacia arriba la cadena de padres del candidato hasta encontrar la
categoría que se está editando (rechazo) o la raíz (válido) — es la
única lógica de prevención de ciclos en un árbol auto-referenciado que
existe hoy en el proyecto (el equivalente en `CuentaContable` nunca se
llegó a necesitar porque nada arma su jerarquía en código todavía).
Eliminar una categoría con productos o subcategorías asignadas se
rechaza (400), sin cascada silenciosa.

El filtro por categoría (`GET /productos?categoriaId=`, `GET
/productos/catalogo?categoriaId=`, chips del POS) es siempre exacto —
no incluye descendientes. Decisión deliberada para no over-engineering
esta sub-fase: filtrar por "Bebidas" no trae los productos de su hija
"Gaseosas" a menos que se seleccione "Gaseosas" directamente.

## Precios multinivel (Fase 3b de adopción de Cuadre)

`Precio.listaPrecio` ya era un `String` libre con índice (default
`"GENERAL"`) — el modelo ya soportaba múltiples listas por producto sin
migración de esa tabla. Lo que faltaba era de dónde sale la lista
aplicable a cada venta, sin quedar hardcodeada. `ListaPrecio` (tenant-scoped,
`backend/src/listas-precio/`, mismo patrón CRUD que `FormaPago` — sin
endpoint de borrado, solo activar/desactivar) es un catálogo de UI, **sin
FK real desde `Precio.listaPrecio`**: sirve para poblar selectores
(formulario de Precio en Productos, `Cliente.listaPrecioId`, el override
manual al facturar) y debe usar exactamente los mismos strings que ya
circulan como `listaPrecio` en `Precio` — empezando por `"GENERAL"`, que
sigue siendo el default hardcodeado del schema y de varios services.
Cambiar esa relación a una FK real habría exigido migrar/validar todo el
histórico de `Precio` ya escrito con ese string, para una tabla que hoy
está en uso — se optó por el catálogo desacoplado (mínimo cambio posible
sobre una tabla ya viva). `ListasPrecioService.actualizar()` rechaza
renombrar la fila `"GENERAL"` (400) por esta misma razón: haría
inalcanzables desde el catálogo los precios ya creados con ese nombre.

Resolución del nivel de precio, con override manual (requisito explícito
del usuario: "si al momento se puede asignar un precio diferente, se
puede?"): `Cliente.listaPrecioId` (`onDelete: SetNull`) fija el nivel por
defecto de un cliente. `FacturacionService.crear()`/`CotizacionesService.
crear()` resuelven `dto.listaPrecio ?? cliente.listaPrecio?.nombre ??
'GENERAL'` — el override explícito del DTO siempre gana sobre el default
del cliente, que a su vez gana sobre `"GENERAL"`. El override por venta
convive sin conflicto con el override por línea ya existente
(`LineaFacturaDto.precioUnitario`): la lista resuelve el precio de
catálogo cuando la línea NO trae un `precioUnitario` explícito, nunca al
revés. `PosService.registrarVenta`/`RegistrarVentaPosDto.listaPrecio`
exponen el mismo override en el checkout del POS. `CotizacionesService.
convertirEnFactura()` no participa de esta resolución: siempre manda
`precioUnitario` explícito por línea (el ya congelado al crear la
cotización), así que el nivel de precio es irrelevante en ese paso.

Como efecto colateral de resolver el cliente en `FacturacionService.
crear()`/`CotizacionesService.crear()` (`clientesService.buscarPorId(dto.
clienteId)`, tenant-scoped vía `TenantPrismaService`), ambos services
ahora también 404 si `clienteId` pertenece a otro tenant — antes de esta
fase no había ninguna validación de tenant sobre esa FK en particular.

**Fuera de alcance a propósito**: `ProductosRepository.catalogo()` (la
grilla visual del POS) sigue mostrando siempre el precio `GENERAL` como
referencia de navegación — resolver la lista multi-nivel ahí habría
significado re-resolver precio por cliente en cada tecla de búsqueda,
para una grilla que es solo apoyo visual (el precio real correcto se
resuelve recién al facturar, con el mecanismo de arriba).

## Atributos y variantes de producto (Fase 3c de adopción de Cuadre)

`Stock`/`Precio` ya no cuelgan directo de `Producto` — cuelgan de
`VarianteProducto` (nuevo modelo tenant-scoped, `variantes_producto`).
`MovimientoInventario` conserva su `productoId` (denormalizado, de solo
lectura, para no romper reportes que ya filtran por él) y gana
`varianteId` como FK real. Todo producto tiene siempre **al menos una
variante** — la "por defecto", sin `ValorAtributoVariante` asociados —
para que un producto que nunca usó atributos reales (Talla/Color) siga
teniendo exactamente una fila de stock/precio, igual que antes de esta
fase. `VarianteProducto` tiene `tenantId` propio (a diferencia de
`LineaFactura`/`PagoVenta`, hijas sin tenantId): se va a consultar
directo muy seguido (Stock, catálogo del POS, código de barras — Fase
3d) y necesita `@@unique([tenantId, codigoBarras])` sin depender de un
join a `Producto`.

### Incremento 1: schema

Migración (`20260819100000_variantes_producto`): crea las 4 tablas
nuevas (`variantes_producto`, `atributos`, `valores_atributo`,
`valores_atributo_variante`), siembra una variante "por defecto" por
cada `Producto` existente, agrega `varianteId` NULLABLE a
`precios`/`stock`/`movimiento_inventario`, migra los datos usando el
`productoId` todavía presente en esas tres tablas, y solo entonces
borra `precios.productoId`/`stock.productoId` (con sus constraints
viejas) y endurece `varianteId` a `NOT NULL` en las tres.

**Este incremento es solo schema + la plomería mínima de repositorio
para que nada se rompa — cero cambios en la capa de servicio.** Como
todo producto tiene exactamente una variante hasta el incremento 2 (que
recién habilita atributos/variantes reales), cada repositorio que tocaba
`Stock`/`Precio` gana un paso de resolución `productoId → variante
"por defecto"` (`VarianteProducto.findFirst({where:{productoId},
orderBy:{createdAt:'asc'}})`, o su variante `EnTx` cuando el caller ya
abrió una transacción) y sigue exponiendo el mismo parámetro
`productoId`/la misma forma de retorno que antes — así
`FacturacionService`, `CotizacionesService`, `PosService`,
`ComprasService` y `ProductosService` no cambian ni una línea:
- `InventarioRepository` (obtenerStock, listarStockPorBodega,
  ajustarCantidadEnTx, descontarStockCondicionalEnTx — incluida la
  única query SQL cruda del proyecto que tocaba `stock` directo).
- `PreciosRepository` (vigente, historial, crear).
- `FacturacionRepository`/`CotizacionesRepository.
  obtenerProductoConPrecioVigente` y `ProductosRepository.catalogo()`:
  la nested-select de `precios` ahora va vía `variantes` y se
  **reaplana** al shape viejo (`{...producto, precios: variantes[0]?.
  precios ?? []}`) antes de devolver, para que el caller siga leyendo
  `producto.precios[0]?.precioVenta` sin saber que por debajo hay una
  variante de por medio.
- `ReportesRepository` (stockBajoConteo, stockActual): mismo criterio,
  reaplana `variante.producto` a `producto` en cada fila.

### Incremento 2: CRUD de atributos/variantes + generación de combinaciones

`AtributosModule` (`backend/src/atributos/`) es el catálogo tenant-scoped
de atributos (`POST/GET /atributos`) y sus valores (`POST /atributos/
:id/valores`, `DELETE /atributos/:id/valores/:valorId`, `DELETE
/atributos/:id`). `ValorAtributo` es una tabla "hija" sin tenantId
propio (mismo patrón que `ComponenteCombo`) — su aislamiento depende de
validar primero el `Atributo` padre (tenant-scoped) y recién ahí
confirmar que el valor realmente pertenece a ESE atributo, antes de
tocarlo (`AtributosService.eliminarValor`). Eliminar un valor o un
atributo con algún valor en uso por una variante real se rechaza (400)
— igual criterio que `Categoria`/`ListaPrecio`.

`VariantesModule` (`backend/src/variantes/`) genera el producto
cartesiano de los valores elegidos por atributo — una
`VarianteProducto` por combinación — vía `VariantesService.
generarCombinaciones(productoId, tenantId, seleccion)`, invocado desde
`ProductosService.actualizar()` cuando el `PATCH` trae el campo
`atributos` (ausente = no tocar variantes; `[]` = revertir a una única
variante "por defecto" sin atributos). Mismo patrón "borrar todo y
recrear" que `ComponenteCombo` ya usa para combos: se borran TODAS las
variantes actuales del producto y se crean las nuevas dentro de una
transacción. Antes de borrar, valida dos cosas:
- Cada `valorId` elegido realmente pertenece al `atributoId` indicado
  (400 si no) — mismo espíritu que el resto de FKs cliente-suministradas.
- **Ninguna de las variantes actuales tiene movimientos de inventario
  registrados** (`MovimientoInventario.varianteId` es `RESTRICT`, no
  `Cascade`, a propósito — ver el modelo) — si los tiene, rechaza (400)
  en vez de dejar que el `DELETE` explote con una violación de FK cruda.
  Esto significa que **regenerar variantes reales solo es posible antes
  de la primera venta/movimiento de stock del producto** — una
  limitación real y deliberada: Precio/Stock si cuelgan con `Cascade` y
  se pierden silenciosamente al regenerar (aceptable, porque en ese
  punto no hay historial de movimientos que perder), pero el
  movimiento de inventario si existiera se perdería de verdad, y eso sí
  se bloquea. Un tope de 400 combinaciones (`MAX_COMBINACIONES` en
  `variantes.service.ts`) es solo un salvavidas contra una combinatoria
  descontrolada (varios atributos con muchos valores cada uno), no un
  límite de negocio.

`ProductosRepository.crear()` ahora también crea la variante "por
defecto" del producto nuevo en la misma transacción — un gap real que
el incremento 1 había dejado abierto (todo producto creado *antes* de
esa migración tenía su variante por el backfill, pero nada creaba una
para los productos *nuevos* hasta este incremento; se detectó y corrigió
acá, verificado manualmente contra la base real: crear un producto,
asignarle un precio, y confirmar que resuelve sin 404).

`GET /productos/:productoId/variantes` (`VariantesController`) expone
el listado de variantes de un producto con sus valores de atributo —
para el consumo de incrementos posteriores (selector de variante en
Facturación/POS, tabla de variantes en Productos.tsx).

### Incremento 3: líneas con `varianteId` explícito

Las líneas de venta/compra (`LineaFactura`, `LineaCotizacion`,
`LineaRemision`, `LineaOc`, `LineaRecepcion`, `LineaDevolucionCompra`,
`VentaAparcadaLinea`) ganan `varianteId` (migración
`20260819110000_lineas_variante`, `NOT NULL` + FK `RESTRICT` — perder a
qué variante corresponde una línea ya emitida/recibida sería perder
historial real). Backfill determinista: cada línea existente se asigna
a la variante más antigua de su producto (en ese momento todo producto
tiene como mucho una variante real, porque regenerar variantes ya
estaba bloqueado si el producto tenía movimientos — ver incremento 2).

`VariantesService.resolverObligatoria(productoId, varianteId?)` es el
único punto que decide qué variante usa una línea: si el producto tiene
una sola variante, se resuelve sola (el `varianteId` del DTO puede
omitirse — retrocompatible con todo lo que no usa atributos reales); si
tiene más de una, exige `varianteId` explícito (400 si falta) y valida
que esa variante realmente pertenezca a ese producto (mismo patrón de
IDOR ya documentado para FKs cliente-suministradas). `FacturacionService.
crear()`/`CotizacionesService.calcularLineas()`/`RemisionesService.
resolverLineas()`/`ComprasService.crear()`/`PosService.
guardarVenta()` resuelven la variante **una vez por línea** y reusan ese
mismo id tanto para el precio (`obtenerProductoConPrecioVigente(productoId,
varianteId, listaPrecio)`) como para el movimiento de stock
(`InventarioService.*(..., varianteId?)`, que a su vez llama
`resolverObligatoria` internamente si no le llega ya resuelto) — nunca
dos resoluciones independientes que podrían discrepar. `ComprasService.
recibir()`/`devolver()` NO piden `varianteId` de nuevo al cliente: lo
leen de la línea de la OC ya creada (mismo criterio que `costoUnitario`
en `devolver()` — se lee de la línea original, no se vuelve a preguntar).

Bug real encontrado por el e2e de atomicidad de Compras (`recibir con
una línea de producto inexistente...`) y corregido en este incremento:
`resolverObligatoria` no validaba el caso de **cero** variantes (un
`productoId` que no existe, o de otro tenant) — `variantes[0].id`
explotaba con un `TypeError` crudo (500) en vez de un 404 claro. Ahora
lanza `NotFoundException` en ese caso; el e2e correspondiente pasó de
esperar 409 (violación de FK cruda, el comportamiento viejo) a esperar
404 (validación limpia antes de tocar la base).

Verificado manualmente contra la base real: producto con dos variantes
reales (Talla S/M) rechaza facturarse sin `varianteId` ("tiene varias
variantes — indicá varianteId en la línea"), acepta con `varianteId`
explícito, y el descuento de stock queda aislado a esa variante (la
otra no se toca).

### Incremento 4: frontend

`SelectorLineaProducto` (`frontend/src/components/molecules/
SelectorLineaProducto/`) reemplaza el `<select>` de producto duplicado
en cada formulario de línea (Facturación/Cotizaciones/Remisiones/
Compras) por un componente que, además, resuelve la variante:
consulta `GET /productos/:id/variantes` al elegir producto y — si hay
más de una — muestra un segundo `<select>` de variante (etiquetado por
sus valores de atributo, ej. "Talla: M, Color: Azul"), obligatorio
antes de poder enviar la línea. Con una sola variante no se muestra
nada extra — se resuelve sola, igual que en el backend. `EmitirNotaForm`
(nota de crédito/débito) no necesita este selector: la variante ya
viene fija en la línea de la factura original, solo se propaga.
`ComprasService.recibir()`/`devolver()` tampoco: la variante se lee de
la línea de la OC ya creada, nunca se le vuelve a preguntar al usuario
(mismo criterio que `costoUnitario` en `devolver()`).

**POS** (`CatalogoProductosPos.tsx`): clic en una tarjeta con más de una
variante abre un modal para elegir cuál antes de agregar al carrito —
no hay forma de mostrar N variantes como N tarjetas distintas en la
grilla sin rehacer el catálogo completo, así que se resuelve al
momento del clic. El precio mostrado en la tarjeta de catálogo es el de
la variante "representativa" (ver el "fuera de alcance" documentado en
Precios multinivel) — al elegir la variante real en el modal, se
resuelve su precio específico (`GET /precios/:productoId?varianteId=`)
antes de agregarla al carrito, para no cobrar el precio de una variante
distinta a la elegida (bug real, encontrado y corregido en este
incremento: antes se arrastraba el precio de la tarjeta sin re-resolver).

**Precios por variante**: `PreciosService`/`PreciosRepository`/
`CrearPrecioDto` ganan `varianteId` (mismo criterio `resolverObligatoria`
que el resto) — antes de este incremento, `POST /precios` siempre
resolvía "la variante más antigua del producto" sin importar cuántas
variantes reales tuviera, así que no había forma de asignarle un precio
distinto a cada Talla/Color (gap real, encontrado y corregido en este
incremento). `FormularioPrecio` (Productos.tsx) gana el mismo selector
de variante condicional; la celda "Precio vigente" del listado general
muestra "Varias variantes" en vez de "—" cuando el producto tiene más
de una (mostrar "—" ahí sería indistinguible de "sin precio").

**Atributos y armado de variantes** (`Productos.tsx`): nuevo
`AtributosPanel` (Admin → Catálogo → Atributos) para el CRUD de
`Atributo`/`ValorAtributo`. `VariantesProductoPanel`, embebido en el
formulario de producto (solo tipo `PRODUCTO`, solo editando uno ya
creado — `ProductosService.actualizar()` es el único que dispara la
regeneración), deja elegir qué valores de cada atributo aplican, arma
el producto cartesiano en el cliente para mostrar cuántas variantes se
generarían, y llama `PATCH /productos/:id` con `atributos: [...]` al
confirmar. Precarga la selección desde las variantes ya existentes del
producto para no perderla al reabrir el formulario.

**Inventario** (`Inventario.tsx`): la pantalla de Stock por bodega pasa
a operar por variante — cada fila ya trae `varianteId` y
`valoresAtributo` (ver arriba, `listarStockPorBodega`), se muestra el
valor de atributo junto al nombre del producto cuando aplica, y
Ajustar/Transferir stock envían el `varianteId` de esa fila específica
en vez de asumir "la variante por defecto del producto" (que ya no
existe como concepto único una vez que el producto tiene variantes
reales).

Dos bugs reales encontrados por verificación manual en este incremento
(ninguno cubierto por los tests automatizados, que no ejercitan la UI):
un `reduce` multiplicativo con acumulador inicial `0` en vez de `1` en
`VariantesProductoPanel` (mostraba "0 variantes" sin importar la
selección), y el precio-de-tarjeta-sin-re-resolver del POS descrito
arriba.

### Código de barras (Fase 3d)

`VarianteProducto.codigoBarras`/`sku` ya existían en el schema desde el
incremento 1 (`@@unique([tenantId, codigoBarras])`), sin usarse en
ningún lado hasta esta sub-fase. `VariantesService.actualizarCodigoBarras`
(`PATCH /productos/:productoId/variantes/:varianteId`) los completa:
valida que la variante realmente pertenezca a `productoId` (mismo
patrón de IDOR que `resolverObligatoria`) antes de escribir; `null`
explícito quita el código asignado.

`ProductosRepository.whereBusqueda()` extiende su `OR` para matchear
también `variantes.some.codigoBarras` — un lector de código de barras
USB (emula teclado + Enter, sin integración especial) ya funciona tal
cual contra el buscador existente de catálogo/POS, sin ningún endpoint
ni modo especial nuevo.

**Impresión de etiquetas es 100% client-side** (`frontend/src/lib/
etiquetas-codigo-barras.ts`, dependencia `jsbarcode`) — mismo criterio
que el ticket térmico del backend (`documento-ticket.ts`): arma un
documento HTML standalone con `window.onload = () => window.print()` y
lo abre con `abrirBlob()`, sin pasar por el servidor. La única
diferencia real es que acá el renderizado del barcode en sí (SVG) tiene
que ocurrir en el navegador — `JsBarcode()` puede dibujar sobre un
`<svg>` creado con `document.createElementNS` sin insertarlo en el DOM
real; se serializa con `.outerHTML` y se concatena directo en el HTML
de salida, junto al nombre del producto y la etiqueta de la variante
(escapados a mano, mismo `escaparHtml` que ya usa el ticket térmico —
nombre de producto es texto influenciable por el usuario final). Solo
se ofrecen para imprimir las variantes que ya tienen `codigoBarras`
asignado. `jsbarcode` no trae sus propios tipos en el paquete (no
declara `types`/`typings` en su `package.json`) — se instaló
`@types/jsbarcode` aparte como devDependency.

**ZPL/EPL para impresoras de etiquetas** (plan de integración Cuadre,
ítem J-1): `generarZplEtiquetas()`/`generarEplEtiquetas()` (mismo
archivo) generan el texto de comandos Zebra/Eltron y lo descargan como
`.zpl`/`.epl` (`descargarZplEtiquetas()`/`descargarEplEtiquetas()`) —
sin agente local ni driver propio, mismo criterio que la impresión
térmica del backend y que la exclusión deliberada de F-9 (ESC/POS): el
usuario manda el archivo a su impresora con lo que ya tenga configurado
(spooler "Generic/Text Only", `copy /b archivo.zpl LPT1`, envío directo
al puerto 9100). `escaparZpl()`/`escaparEpl()` sanean los caracteres de
control de cada lenguaje (`^`/`~` en ZPL, `"` en EPL) para que un
nombre de producto con esos caracteres no rompa el comando siguiente.

## Import/export de catálogo por Excel (Fase 3e)

**Export** (`GET /productos/exportar`, `ProductosService.exportar()`)
reusa `generarExcel()` (`backend/src/reportes/exportadores/
excel-exportador.ts`), el mismo helper que ya usa `ReportesService` —
sin exportador nuevo. `ProductosRepository.exportarDatos()` trae TODAS
las variantes de cada producto (no solo la "por defecto" como
`catalogo()`): el precio GENERAL de la columna sigue el mismo criterio
de "variante representativa" (la más antigua) que `catalogo()`, pero
código de barras y stock se agregan sobre TODAS las variantes (join de
códigos de barras con `, `, suma de stock de todas las bodegas de todas
las variantes) — reflejar el catálogo completo en un export importa más
que mantener la misma simplificación que la grilla del POS.

**Import** (`POST /productos/importar`,
`ProductosService.importar()`/`importarFila()`) deliberadamente **no
usa `multer`** — sigue la misma filosofía 100% client-side que
`CampoImagen` (comprime y manda base64 en JSON, nunca multipart): el
`.xlsx` se parsea y valida ENTERO en el navegador
(`frontend/src/lib/importar-productos-excel.ts`, con ExcelJS también —
ver más abajo) antes de mandar nada; recién al confirmar se envía el
arreglo ya validado como JSON plano. Upsert por código
(`ProductosRepository.buscarPorCodigo`), **fila por fila, sin
transacción cruzada entre filas** — cada fila se procesa de forma
independiente y un error en una no aborta las demás (`try/catch` por
fila dentro de `importar()`), por eso el resumen es
`{ creados, actualizados, errores }` en vez de todo-o-nada. Si la
categoría indicada (por nombre) no existe, se crea a nivel raíz
(`CategoriasRepository.buscarPorNombre` + `crear`) — más amigable para
una carga masiva que rechazar la fila por un nombre no precreado.

Deliberadamente **fuera de alcance** (documentado, no un gap
accidental): productos `COMBO` (sin forma razonable de expresar
`componentes` en una fila plana — la validación del DTO ya rechaza
`tipo` fuera de `PRODUCTO`/`SERVICIO`), variantes reales de Talla/Color
(precio/código de barras de una fila importada siempre se aplican a la
variante "por defecto" vía `VariantesService.resolverObligatoria` sin
`varianteId` — si el producto YA tiene variantes reales de una edición
anterior por la UI, esa llamada explota con 400 y la fila queda en
`errores`, aunque el nombre/categoría/código ya se hayan actualizado
con éxito: comportamiento correcto, no un bug, ver el comentario en
`ProductosService.importarFila`), y stock (se gestiona vía Inventario,
nunca sobreescribiéndolo desde un catálogo — para stock inicial de una
carga masiva nueva, el flujo recomendado es importar el catálogo sin
stock y cargarlo después desde Conteo Físico). Cuando la fila trae
`precioGeneral`, se crea un `Precio` vía `PreciosRepository`: con
`costo` también presente en la fila, el margen se calcula con la misma
fórmula que `PreciosService.crear` (`margenPct = (precioVenta - costo)
/ costo * 100`); sin `costo`, se mantiene el comportamiento original
(`costo = precioVenta`, margen 0%). `costo` sin `precioGeneral` en la
misma fila es un error de fila (no hay precio de venta con el que
calcular el margen).

`PreciosRepository` se provee directo en `ProductosModule` (no
importando `PreciosModule`) para que `ProductosService` pueda crear ese
`Precio` sin ciclo de módulos: `PreciosModule` ya importa
`ProductosModule` (para `PreciosService`), así que lo inverso
(`ProductosModule` importando `PreciosModule`) sería circular.
`PreciosRepository` no depende de nada de Productos, así que darle su
propia instancia en `ProductosModule.providers` es seguro (dos módulos
proveyendo la misma clase, cada uno con su propia instancia stateless
salvo por `TenantPrismaService`, ya request-scoped).

**El parseo del `.xlsx` en el navegador usa ExcelJS, no `xlsx`/SheetJS**
(la dependencia que suele mencionarse por defecto para esto): la
versión de `xlsx` publicada en el registro de npm (0.18.5) tiene
vulnerabilidades conocidas (prototype pollution, ReDoS) sin parche ahí
— SheetJS solo publica versiones arregladas en su propio CDN, no en
npm. ExcelJS ya está vetado en el proyecto (lo usa el backend para
reportes) y no tiene ese historial, así que se reusó en vez de sumar
una dependencia nueva con ese riesgo. Import **dinámico**
(`await import('exceljs')`) en vez de import top-level — ExcelJS pesa
~1MB minificado y solo hace falta para quien realmente abre "Importar
Excel"; Vite lo separa en su propio chunk (`exceljs.min-*.js`), sin
inflar el bundle principal para todo el mundo.

`Modal` (`frontend/src/components/molecules/Modal/Modal.tsx`) ganó un
prop opcional `ancho?: 'lg' | 'xl'` (default `'lg'`, retrocompatible con
los ~25 usos existentes) para la vista previa de importación, que
necesita más espacio horizontal que un formulario normal.

## Plugin system

Instalación **manual** (git/deploy): un plugin es un paquete del
workspace bajo `plugins/<nombre>/` con un `plugin.json` (manifiesto) y su
propio módulo NestJS, que se importa a mano en `backend/src/app.module.ts`
y se compila junto al resto del backend (un solo proceso, no
microservicios). `PluginLoaderService` escanea `plugins/*/plugin.json` al
boot solo para loguear qué hay disponible en el código desplegado.

La **activación por tenant** usa el mismo mecanismo de Planes/módulos
descrito abajo (ver "Planes y módulos activables por tenant") — un
plugin como Inmobiliaria es, para efectos de activación, un módulo más
del catálogo (`@RequiereModulo('inmobiliaria')`), no un sistema aparte.
Así un mismo release del backend sirve a tenants con distintos
plugins/módulos activos, sin recompilar ni redeployar por cliente.

Roadmap: Inmobiliaria → Clínica → Casa de Cambio. Ver
`plugins/inmobiliaria/README.md` para el patrón a seguir en cada plugin
nuevo.

## Planes y módulos activables por tenant

Desde la plataforma (super admin), qué módulos ve/puede usar cada tenant
se decide con dos capas:

1. **`Plan`** (`planes`): catálogo global (no por tenant) de "paquetes" —
   cada uno con un set de `Modulo` incluidos vía `PlanModulo`. Un tenant
   tiene a lo sumo un plan (`Tenant.planId`). Los planes por defecto
   (Básico/Profesional/Premium) viven como código en
   `backend/src/tenants/modulos-base.ts` (`PLANES_BASE`) y se siembran
   una sola vez por entorno con `pnpm --filter ./backend planes:seed`
   (catálogo de planes, NO por tenant — a diferencia de `PERMISOS_BASE`/
   `CUENTAS_BASE`, que se siembran en cada `crearConProvisioning`).
2. **`TenantModuloOverride`** (`tenant_modulo_overrides`, sí tenant-scoped):
   excepción puntual que gana sobre el plan en cualquier dirección —
   `activo:true` fuerza encendido aunque el plan no lo incluya (upsell de
   un módulo suelto sin cambiar de plan entero), `activo:false` fuerza
   apagado aunque el plan sí lo incluya.

La regla de resolución (override manda; si no hay, decide el plan; sin
plan asignado, deniega) vive en un solo lugar,
`backend/src/planes/resolver-modulos-activos.ts` (funciones puras, no un
servicio inyectable, justo para que no puedan divergir entre quien la
usa): `ModuloActivoGuard` (`backend/src/common/guards/modulo-activo.guard.ts`,
decorator `@RequiereModulo('clave')`) la aplica por request, y
`AuthService.login` la usa para mandar `usuario.modulosActivos` al
frontend (mismo criterio que `usuario.permisos`: solo UX para ocultar
sidebar, la aplicación real es 100% el guard).

`ModuloActivoGuard` está registrado **globalmente** vía `APP_GUARD` en
`app.module.ts` (a diferencia del `PluginActiveGuard` que reemplaza, que
nunca llegó a conectarse a ningún controller ni a `APP_GUARD` — quedó
código muerto cubierto solo por su propio test unitario). Un controller
sin `@RequiereModulo` no se ve afectado (no-op); un request sin
`request.user` (rutas públicas) tampoco.

**Contabilidad, Contactos, Reportes, Notificaciones y Admin quedan
siempre activos, sin `@RequiereModulo` y sin poder togglearse** — decisión
explícita: Contabilidad genera asientos automáticos consumidos por
Bancos/Gastos Menores (apagarla dejaría huecos en el libro si se
reactiva después) y los otros cuatro son plomería compartida entre
varios módulos de negocio (ej. Contactos lo usan Facturación y Compras
por igual).

Cada `Plan` tiene también `precio` (`Decimal(12,2)`, default `0`) y
`cicloFacturacion` (enum `MENSUAL`/`ANUAL`, default `MENSUAL`) — precio
de lista editable desde `/plataforma/planes`
(`PATCH /platform/planes/:id`). El precio de lista es la base de la
suscripción/facturación de plataforma (ver más abajo); un descuento
puntual se registra en la factura, nunca en el `Plan`.

## Suscripción y facturación de plataforma

Lo que la plataforma le cobra a cada tenant por el servicio — no
confundir con `Factura` (lo que un tenant le cobra a SUS clientes).
Tres modelos nuevos en `backend/prisma/schema.prisma`, deliberadamente
**fuera de `TENANT_SCOPED_MODELS`/RLS** (misma categoría que
`Modulo`/`Plan`/`PlanModulo`): solo se acceden desde controllers de
plataforma vía `PrismaService` raw.

- **`Suscripcion`** (`tenantId` único — una por tenant): `planId`,
  `estado` (`ACTIVA`/`CANCELADA`, cancelar pausa la generación
  automática sin tocar `Tenant.estado` — son ejes independientes),
  `fechaProximoCorte`, `feeMoraPct` (default 5, editable por tenant).
  Creada automáticamente en `TenantsRepository.crearConProvisioning`
  (`fechaProximoCorte: new Date()` — la primera factura sale en el
  próximo tick del cron, sin período de gracia). Tenants creados antes
  de esta feature (ej. "demo") no la tienen — se backfillean con
  `pnpm --filter ./backend suscripciones:backfill`. Si `TenantsService.
  actualizar` cambia el `planId` del tenant, también actualiza el de su
  `Suscripcion` (la próxima factura cobra el precio del plan nuevo).
- **`FacturaPlataforma`**: `monto`/`descuento`/`montoMora`/`total`
  (`Decimal(14,2)`), `estado` (`PENDIENTE`/`PAGADA`/`VENCIDA`/
  `ANULADA`), `fechaEmision`/`fechaVencimiento` (iguales al generarse —
  sin período de gracia; el admin puede moverla con `PATCH` si hace
  falta). Editable (`FacturasPlataformaService.actualizar`, recalcula
  `total`) mientras esté `PENDIENTE`/`VENCIDA`; `anular` rechaza si ya
  está `PAGADA` o si tiene algún `PagoPlataforma` registrado (evita
  reversar cobros parciales ya hechos).
- **`PagoPlataforma`**: mismo patrón de pagos parciales que `Pago` de
  tenant (`PagosPlataformaService`, `EPSILON = 0.005` de tolerancia de
  redondeo, marca `PAGADA` + `fechaPago` cuando el acumulado cubre el
  `total`) pero simplificado — sin `EventBusService` (tenant-scoped, no
  aplica) ni `CierrePeriodoService` (no hay contabilidad de plataforma).
  Reutiliza el enum `MetodoPago` ya existente. `registradoPorId` es
  nullable con `onDelete: SetNull` (mismo criterio que
  `PlatformAuditLog.adminId`): borrar un admin no debe bloquear ni hacer
  desaparecer los pagos que registró.

`FacturasPlataformaCronService` (`@Cron(EVERY_DAY_AT_8AM)`, mismo patrón
que `RecordatoriosService` — `PrismaService` global, sin contexto de
tenant) hace dos pasadas diarias:

1. `generarFacturasDelDia()`: por cada `Suscripcion` `ACTIVA` con
   `fechaProximoCorte` vencida, genera la factura
   (`FacturasPlataformaService.generarDesdeSuscripcion`, reutilizado
   también por "generar factura ahora" manual desde
   `/plataforma/tenants`) y avanza `fechaProximoCorte` sumando 1 mes o 1
   año según `Plan.cicloFacturacion` (`sumarCiclo()`, `setMonth`/
   `setFullYear` nativos — no hay librería de fechas en el proyecto).
2. `marcarVencidasYAplicarMora()`: por cada factura `PENDIENTE` ya
   vencida, aplica `feeMoraPct` sobre el total **una sola vez** (no
   compone día a día) y la pasa a `VENCIDA`.

Ambos pasos notifican por email al usuario `Admin Total` más antiguo del
tenant (`EmailChannel.enviar()` directo, HTML inline — mismo criterio
que `PlatformAuthService.olvidePassword`, sin pasar por el sistema de
plantillas por-tenant de `NotificacionesService`, que no aplica acá). Es
un email simple por evento, no el sistema completo de "N avisos
configurables con offsets de días + canal activable" de una fase futura
— esa richness se construye después, sobre este mismo cron.

Permisos nuevos en el catálogo de plataforma:
`platform.facturacion.ver`/`.gestionar`, `platform.pagos.registrar`
(separado de `.gestionar` a propósito — un rol puede poder cobrar sin
poder editar descuentos/mora).

**Facturas manuales con líneas múltiples** (`POST /platform/facturas`,
permiso `platform.facturacion.gestionar`): además del ciclo automático,
el super admin puede facturarle a un tenant un cargo puntual (ej.
configuración inicial, capacitación) con varios conceptos/montos.
`FacturaPlataformaLinea` es un modelo hijo nuevo (`onDelete: Cascade`)
— retrocompatible a propósito: `FacturaPlataforma.concepto`/`monto`/
`total` siguen siendo el agregado para TODA factura (auto-generada o
manual), `generarDesdeSuscripcion()` (cron + "generar factura ahora")
queda intacto y sigue creando con `lineas: []`. Solo la creación manual
llena `lineas` — `monto`/`total` = suma de las líneas, `concepto` =
el de la primera línea (+"(+N más)" si hay varias). Requiere que el
tenant ya tenga `Suscripcion` (siempre la tiene desde el provisioning);
si no, 400 explícito en vez de una FK violation cruda. Editar líneas de
una factura ya creada queda fuera de alcance a propósito — el camino
para corregir una factura manual mal hecha es anularla y recrearla,
igual criterio que notas de crédito/débito en vez de edición in-place.

## Pasarela de pago (`backend/src/facturacion-plataforma/pasarela/`)

Quién paga: **el admin del tenant**, no la plataforma — llega desde un
link público en el email que ya envía `notificarFactura()`
(`/pagar/:facturaId`, sin autenticación, prefijo backend
`/api/pagos-publicos/**` para no chocar con `/api/facturas` de tenant ni
`/api/platform/facturas`). Diseñada como **adaptador intercambiable**:

```ts
interface PasarelaPagoAdapter {
  readonly clave: string;
  readonly habilitado: boolean;
  crearSesionPago(params: CrearSesionPagoParams): Promise<SesionPagoResultado>;
}
```

`PasarelaPagoService.activa` resuelve cuál usar según
`PASARELA_PAGO_ACTIVA` (default `'stripe'`) — ni el controller público
ni `PagosPlataformaService` conocen la pasarela concreta.

- **`StripeAdapter`**: la única realmente conectada. `fetch` nativo
  directo contra `POST https://api.stripe.com/v1/checkout/sessions`
  (form-urlencoded) — mismo criterio que `IaClientService` con
  Anthropic: es un solo POST, no justifica agregar el SDK oficial
  `stripe` como dependencia. Sin `STRIPE_SECRET_KEY`, `crearSesionPago`
  lanza `ServiceUnavailableException` sin llegar a llamar `fetch` (nunca
  crashea la app). `client_reference_id`/`metadata[facturaId]` llevan el
  id de la factura para que el webhook sepa qué marcar.
- **`AzulAdapter`/`CardNetAdapter`** (de ESTA carpeta,
  `facturacion-plataforma/pasarela/`): siguen siendo stubs
  (`habilitado: false`, lanzan `ServiceUnavailableException`) —
  demuestran que el patrón admite sumar la pasarela real después sin
  tocar `PasarelaPagoService`, el controller ni
  `PagosPlataformaService`. **No confundir** con las clases del mismo
  nombre en `backend/src/pasarela-cobro/adapters/` (ítem C-1, ver
  abajo) — esas SÍ están conectadas de verdad, pero resuelven un
  problema distinto (el cliente de un tenant pagándole al tenant, no el
  tenant pagándole a la plataforma) con un contrato de adapter
  completamente distinto (`PasarelaCobroAdapter`, no
  `PasarelaPagoAdapter`) — se investigó reusar este mismo contrato y no
  encajaba (ver la sección de abajo para el porqué).

**Verificación de firma del webhook** (`stripe-webhook.util.ts`,
`verificarFirmaStripe`): hand-rolled con `crypto` nativo (HMAC-SHA256
sobre `${timestamp}.${body}`, comparación con `timingSafeEqual`, ventana
de tolerancia anti-replay de 300s) — mismo criterio de `crypto` nativo
que ya usa `password-reset-token.ts`, tampoco justifica el SDK. Requiere
el body **crudo** (no el ya parseado a JSON), por eso
`NestFactory.create(AppModule, { rawBody: true })` en `main.ts` — deja
`request.rawBody: Buffer` disponible en toda la app sin desactivar el
parseo JSON normal del resto de las rutas.

`POST /api/pagos-publicos/webhook/stripe` → firma inválida = 400 sin
tocar nada; en `checkout.session.completed`, llama
`PagosPlataformaService.registrarPagoGateway(metadata.facturaId, {
monto, referenciaExterna: session.id })` — **idempotente a propósito**
(no-op si la factura ya está `PAGADA`/`ANULADA`, nunca lanza): Stripe
reintenta el webhook si no recibe 200, así que debe poder llamarse de
nuevo sin duplicar el pago. El pago queda con `metodoPago: 'TARJETA'` y
`registradoPorId: null` (nadie de plataforma lo registró).

**Limitación conocida de esta fase**: Stripe no liquida en DOP
directo — el cobro se hace en `STRIPE_CURRENCY` (default `usd`) con el
mismo monto numérico de la factura, **sin conversión de tasa de
cambio**. Facturar en DOP real requeriría configurar la cuenta de
Stripe para liquidar en DOP o aplicar una tasa de conversión — fuera de
alcance de esta fase.

## Pasarela de cobro de tenant — AZUL/CardNet (`backend/src/pasarela-cobro/`, ítem C-1)

Quién paga: **el cliente de un tenant**, a una `Factura` de ESE
tenant — no confundir con la sección de arriba (esa es el tenant
pagándole a la plataforma). Mecanismo confirmado con el usuario:
**Payment Link** (no terminal física Pin Pad). Namespace público
separado (`/api/cobros-publicos/**`, distinto de `/api/pagos-publicos/**`)
y frontend separado (`/pagar-factura/:facturaId`, distinto de
`/pagar/:facturaId`).

**Por qué no se reusó `PasarelaPagoAdapter`**: ese contrato
(`{url, referenciaExterna}`, redirect GET simple, pensado para una API
JSON simétrica como Stripe) no encaja con ninguno de los dos
proveedores reales de este ítem. Se investigaron los contratos
oficiales (`dev.azul.com.do`, `developers.cardnet.com.do`) y son dos
mecanismos completamente distintos entre sí — se construyó una
interfaz local nueva:

```ts
interface ResultadoCheckoutCobro {
  metodo: 'GET' | 'POST';
  url: string;
  campos?: Record<string, string>; // solo si metodo === 'POST'
  referenciaExterna: string;
  datosVerificacion?: string; // ej. el sk de sesión de CardNet, cifrado
}
interface PasarelaCobroAdapter {
  readonly clave: 'AZUL' | 'CARDNET';
  crearCheckout(params: CrearCheckoutParams): Promise<ResultadoCheckoutCobro>;
  verificarRetorno(query, sesion, config): Promise<{ aprobado: boolean }>;
}
```

El frontend (`CobroFactura.tsx`) resuelve `metodo`: `'GET'` hace
`window.location.href = url`; `'POST'` arma un `<form>` oculto con
`campos` y lo autoenvía — el mismo patrón sirve para ambos proveedores
sin que el frontend necesite saber cuál está activo.

### `PasarelaConfigTenant` — credenciales por tenant

Mismo molde de 4 capas que `WhatsappConfigTenant`
(`obtenerOCrear`/`aplicarCampoSecreto`/`aFormaSegura`). `pasarelaActiva`
(`'AZUL'|'CARDNET'|null`) decide cuál procesa el checkout público; los
campos de ambos proveedores conviven en una sola fila (mismo criterio
que `PlataformaConfiguracion`, que junta SMTP/Twilio/Stripe).

- **AZUL "Página de Pagos"** (`adapters/azul.adapter.ts`): formulario
  HTML POST a una página hospedada por AZUL (`pruebas.azul.com.do/
  PaymentPage/` sandbox, `pagos.azul.com.do/PaymentPage/Default.aspx`
  producción — env `AZUL_PAYMENT_PAGE_URL`), sin sesión de servidor.
  Firma `AuthHash` = HMAC-SHA512 (`adapters/azul-hash.util.ts`, sin SDK
  — AZUL no publica uno para Node.js), clave = `AuthKey` (bytes UTF-8),
  mensaje = concatenación de campos + `AuthKey` otra vez al final,
  codificado UTF-16LE (exactamente como documenta el PDF oficial —
  el `AuthKey` va DOS veces: como clave del HMAC y dentro del propio
  mensaje). Orden de concatenación del requerimiento: `MerchantId +
  MerchantName + MerchantType + CurrencyCode + OrderNumber + Amount +
  ITBIS + ApprovedUrl + DeclinedUrl + CancelUrl + UseCustomFieldX...`.
  El retorno (mismo mecanismo, otro orden de campos) se verifica
  siempre server-side antes de registrar nada — nunca se confía en el
  redirect crudo del navegador. `IsoCode === '00'` es la señal de
  aprobación ("si es satisfactorio, se recibe 00", doc oficial).
  **Corrección de diseño real**: la Página de Pagos usa una sola
  `AuthKey` (no Auth1/Auth2, que pertenecen a su API SOAP de
  Webservices, un producto distinto) — el schema se corrigió con una
  migración de ajuste después de confirmar esto contra el PDF.
- **CardNet "Botón de Pago — Web con Pantalla"**
  (`adapters/cardnet.adapter.ts`): API REST de sesiones, sin firma
  (autentica con TLS 1.2 + `MerchantNumber`/`MerchantTerminal`, sin
  header de autorización ni HMAC — confirmado contra la doc oficial).
  Flujo: `POST {urlbase}/sessions` (sandbox `labservicios.cardnet.
  com.do`, producción `ecommerce.cardnet.com.do` — env
  `CARDNET_API_URL`) devuelve `{ SESSION, "session-key" }`; formulario
  POST a `{urlbase}/authorize` con `SESSION` como único campo; el
  resultado NUNCA llega confiable por el `ReturnUrl` (CardNet no firma
  ni empuja webhook) — hay que re-consultar siempre `GET {urlbase}/
  sessions/{SESSION}?sk={session-key}` para el resultado autoritativo
  (`ResponseCode === '00'` = aprobado), con una ventana de 30 minutos
  antes de que la sesión expire (`404 "Session not found"`). Como el
  `ReturnUrl` no trae ningún identificador confiable, la correlación la
  arma este módulo: una referencia propia (no la `SESSION` real de
  CardNet) viaja como `OrdenId` del requerimiento y como query param
  `?ref=` del propio `ReturnUrl` — es esa referencia la que identifica
  la `SesionCobroFactura` al volver; la `SESSION`/`session-key` reales
  quedan cifradas en `SesionCobroFactura.datosVerificacion` para el
  paso de re-consulta.

### `SesionCobroFactura` — idempotencia real, no el atajo de `PagoPlataforma`

`PagoPlataforma`/`PagosPlataformaService.registrarPagoGateway` es
idempotente apoyándose en "si la factura ya está PAGADA/ANULADA, no
hagas nada" — seguro ahí porque el checkout siempre cubre el 100% del
pendiente. Este ítem permite **pagos parciales** (decisión confirmada
con el usuario), así que ese atajo dejaría de ser seguro — una
`Factura` con saldo puede recibir varios pagos parciales legítimos sin
llegar nunca a `pagada: true`. `SesionCobroFactura` es un ledger
dedicado: `@@unique([pasarela, referenciaExterna])` + una transición de
estado atómica (`intentarResolver`, `updateMany({where:{id,
estado:'PENDIENTE'}})` — compare-and-swap real, Postgres serializa el
`UPDATE` por fila) que garantiza que un reintento del mismo retorno
(doble-click, replay) nunca registre el `Pago` dos veces.

### Reuso de `FacturacionService.registrarPago` desde un controller público

`CobrosPublicosController` es `@Public()` (sin JWT) — pero
`FacturacionService.registrarPago()`/`PagosService`/`FormasPagoRepository`
usan `TenantPrismaService`, que lee `request.user?.tenantId` y lanza
`ForbiddenException` si no hay JWT. En vez de duplicar la lógica de
negocio de `registrarPago` (validación EMITIDA/no-nota-de-crédito/no-
ya-pagada, cálculo de pendiente, marcar pagada) en una versión paralela
con `PrismaService` global — el mismo tipo de duplicación que ya causó
bugs de divergencia en otras partes del proyecto —
`CobrosPublicosService.procesarRetorno()` **"forja"** `request.user`
con el `tenantId` ya resuelto (de la `Factura`, vía `PrismaService`
global) justo antes de llamar a `facturacionService.registrarPago(...)`.
Esto es seguro y no es un hack: el propio comentario de
`tenant-prisma.service.ts` explica que `tenantIdActual()` lee
`request.user?.tenantId` "en el momento real de cada query, no antes"
precisamente para tolerar que se popule tarde — asignarlo desde este
único call site es la extensión que ese diseño ya anticipaba. El
`userId` forjado (`'pasarela-cobro'`) nunca se persiste — se le pasa
`null` explícito como tercer argumento de `registrarPago`, que es lo
que de verdad termina en `Pago.userId`.

**`Pago.userId` ahora es nullable** (antes `String` NOT NULL) — mismo
criterio que `PagoPlataforma.registradoPorId`, que ya era nullable por
esta misma razón (un pago de gateway no tiene operador humano).
Ninguna pantalla mostraba "cobrado por" antes de este cambio (`Pago.user`
no estaba `include`do en ningún listado), así que no hubo que tocar UI.

**Resolución de la forma de pago**: como no hay ningún operador
eligiendo la forma de pago en un checkout público, se usa siempre la
`FormaPago` de `tipo: 'TARJETA'` del tenant (ya sembrada por defecto en
`FORMAS_PAGO_BASE`) — si el tenant la borró/renombró de forma que ya no
exista con ese `tipo`, el checkout falla con un mensaje claro en vez de
adivinar otra.

### Botón "Generar link de pago" y página pública

`FacturasTable.tsx`: mismo criterio de elegibilidad que "Registrar
cobro" (`tipoFactura === 'CREDITO' && estado === 'EMITIDA' && !pagada`,
permiso `facturacion.cobrar`) — el link en sí es solo
`${origin}/pagar-factura/:facturaId`, armado 100% en el frontend (no
hace falta ningún endpoint para "generarlo", la página pública resuelve
todo por su cuenta al visitarse). `CobroFactura.tsx` deja elegir el
monto (prellenado con el pendiente completo, tope el pendiente —
**pago parcial permitido**, decisión confirmada con el usuario) y
llama `POST /api/cobros-publicos/facturas/:facturaId/checkout`.
`CobroFacturaResultado.tsx` lee `?estado=` — que arma el backend
DESPUÉS de verificar, nunca los query params crudos del proveedor, así
que no hay forma de fabricar una URL "?estado=aprobado" desde el
cliente.

## Travel Management (plugin, `backend/src/travel/`)

Búsqueda/reserva real de vuelos (Duffel) y hoteles (Hotelbeds), más
carga manual de reservas hechas fuera del sistema. Gateado por módulo
(`@RequiereModulo('travel')` en cada controller de negocio, igual que
Inmobiliaria/Proyectos) — el tenant lo recibe vía su Plan o un
`TenantModuloOverride` puntual desde `/plataforma/tenants`. Sin
directorio propio en `plugins/` (la implementación vive directo en
`backend/src/travel/` + `backend/src/travel-config/`), a diferencia de
Inmobiliaria/Proyectos que sí tienen manifiesto — nunca se llegó a
sumarle uno.

### Credenciales por tenant, no una cuenta compartida de plataforma

**Decisión revertida**: el diseño original (`docs/Sistema_del_Sol_Travel_Management_Plugin.md`,
"Los Dos Pagos del Vuelo") asumía una única cuenta de Duffel/Hotelbeds
compartida por toda la plataforma — cada tenant era una agencia
operando con el Balance mayorista de Sistema del Sol. Se decidió
después que cada tenant trae su PROPIA cuenta de ambos proveedores.
`TravelConfigTenant` (`backend/src/travel-config/`) sigue el mismo
molde de 4 capas que `WhatsappConfigTenant`/`PasarelaConfigTenant`
(`obtenerOCrear`/`aplicarCampoSecreto`/`aFormaSegura`, secretos
cifrados con `encriptado.util.ts`, nunca devueltos en claro — solo
`xxxConfigurado: boolean`). Pantalla tenant-scoped en `/travel-config`
(`TravelConfigPanel.tsx`), **sin** `@RequiereModulo('travel')` a
propósito (mismo criterio que `WhatsappConfigController`: cargar la
cuenta es un paso de Administración, no debería bloquearse si el módulo
todavía no está activo).

**Sin fallback a ninguna cuenta compartida** (decisión explícita): un
tenant que no configuró su cuenta no puede buscar ni reservar —
`TravelConfigService.obtenerCredencialesDuffel()`/
`obtenerCredencialesHotelbeds()` lanzan `ServiceUnavailableException`
(503) con un mensaje accionable, y `TravelReservas.tsx` lo detecta por
el texto del mensaje para mostrar un link directo a Configuración →
Viajes en vez de un error genérico (`ErrorBusquedaTravel`, ver
`TravelReservas.tsx`).

Esto dejó obsoleta la pantalla vieja de Plataforma → Configuración
("Travel Management (Duffel)"/"(Hotelbeds)"/reconciliación) — se
retiró por completo junto con las 6 columnas `duffel*`/`hotelbeds*` de
`PlataformaConfiguracion` (migración que las dropea; se perdía
cualquier token que hubiera cargado ahí, decisión aceptada
explícitamente) y el permiso de plataforma `platform.travel.reconciliar`.

### `DuffelAdapter`/`HotelbedsAdapter` — sin estado de tenant

Ambos adapters (`providers/duffel.adapter.ts`, `providers/hotelbeds.adapter.ts`)
son singletons **sin ningún campo de credenciales propio** — cada
método de `TravelProvider`/`HotelProvider` recibe las credenciales
(`CredencialesDuffel`/`CredencialesHotelbeds`) como primer parámetro,
ya resueltas por quien llama (`TravelService`, vía
`TravelConfigService`). Esto es deliberado: permite que el mismo
adapter sirva a cualquier tenant en la misma request sin reinyectarlo
ni cachear nada por tenant. `CredencialesHotelbeds` lleva también
`moneda`/`tasaCambio` (antes leídos de `HOTELBEDS_MONEDA`/
`HOTELBEDS_TASA_CAMBIO`), porque la conversión de moneda ya no es un
parámetro global sino parte de la cuenta del tenant.

La caché en Redis del catálogo de destinos de Hotelbeds
(`travel:hotelbeds:destinos`, ~7300 registros) sigue siendo una ÚNICA
clave compartida entre todos los tenants a propósito — es el catálogo
de ciudades/países de Hotelbeds, idéntico para cualquier cuenta real
(no depende de qué credenciales lo pidieron), así que compartirlo
ahorra cuota diaria del sandbox en vez de que cada tenant reconstruya
el mismo catálogo.

`DuffelAdapter.listarOrdenes()` ya no está marcado "solo para
reconciliación de Plataforma" — ahora lo usa
`TravelReconciliacionService` de forma tenant-scoped (ver abajo).

### Webhook de Duffel — resolver el tenant ANTES de verificar la firma

Problema real que trajo el cambio a credenciales por tenant: el webhook
(`POST /api/webhooks/duffel`, `@Public()`) antes validaba la firma
contra un único secreto posible (`DUFFEL_WEBHOOK_SECRET` global). Con
un secreto por tenant, hace falta saber A QUIÉN pertenece el evento
ANTES de poder elegir con qué secreto verificarlo —
`TravelWebhookController.recibir()` resuelve esto en el mismo orden que
ya probó `WhatsappWebhookController` (resuelve por el número `To` antes
de validar la firma de Twilio):

1. Parsear el JSON del body (sin verificar nada todavía).
2. `DuffelWebhookService.resolverTenantPorEvento()` extrae el id de
   orden del evento (`extraerIdOrdenDuffel()` en `duffel-webhook.util.ts`,
   función pura, sin acceso a BD/secretos) y busca qué `TravelReserva`
   tiene ese `proveedorOrdenId` — su `tenantId` es el tenant del evento.
   Sin match → `null` → 200 sin verificar nada (nada que hacer, nada
   que confiar).
3. `obtenerSecretoWebhook(tenantId)` descifra el
   `duffelWebhookSecretCifrado` de ESE tenant (consulta con
   `PrismaService` global + `tenantId` explícito, nunca
   `TenantPrismaService` — el webhook corre sin `request.user`, ver
   `project_tenantprisma_fuera_de_request`).
4. Recién ahí se verifica la firma (`verificarFirmaDuffel`) contra ese
   secreto. Inválida → 400, como siempre.
5. `procesarEvento(evento, tenantId)` aplica la alerta, con el
   `updateMany` scopeado también por `tenantId` además de
   `proveedorOrdenId` (defensa en profundidad — Duffel garantiza que el
   id de orden es único igual).

Resolver el tenant con un dato público del body (el id de orden) **no
es un problema de seguridad**: la firma sigue siendo la única puerta
para que el evento tenga cualquier efecto real — elegir contra qué
secreto comparar no es información privilegiada. Verificado en vivo
simulando los 3 casos (firma válida → aplica la alerta scopeada al
tenant correcto; firma inválida → 400; id de orden desconocido → 200
sin siquiera intentar verificar).

### Reconciliación — de Plataforma a tenant

También era un endpoint de Plataforma (`platform.travel.reconciliar`)
contra la cuenta única compartida. Ahora `TravelReconciliacionController`
(`GET /api/admin/travel/reconciliacion`, permiso `admin.configuracion`,
mismo nivel que configurar la cuenta) vive del lado del tenant:
`TravelReconciliacionService.reconciliar(tenantId)` resuelve las
credenciales de ESE tenant, pagina `listarOrdenes()` (tope 10 páginas
de 50) y cruza cada orden real contra `TravelReserva` **scopeado por
`tenantId`** para detectar órdenes huérfanas (existen en Duffel, sin
reserva interna) y cancelaciones no reflejadas (Duffel la marca
cancelada, la reserva interna sigue sin estarlo — el webhook no la
capturó). Nunca corrige nada solo, es un reporte. UI integrada en la
misma pantalla `/travel-config` (`SeccionReconciliacion`), no en una
pestaña aparte.

### Balance/ledger — ya no es un pool compartido

`TravelLedgerMovimiento` (DEBITO al reservar, CREDITO al reembolsar/
cancelar) sigue siendo tenant-scoped como antes, pero ahora refleja el
Balance de la cuenta PROPIA de cada tenant, no una porción de un pool
compartido entre todos — `TravelService.saldoLedger()` sigue siendo la
misma suma `CREDITO - DEBITO` agrupada por moneda, el cambio es
puramente conceptual (a qué cuenta real corresponde ese saldo).

**Limitación conocida — el lado del costo no llega a Contabilidad**: el
lado del ingreso de Travel SÍ está integrado (`TravelReserva.facturaId`
→ `Factura` real, mismo patrón que `CobroAlquiler.facturaId` en
Inmobiliaria). El lado del costo, no — reservar un vuelo/hotel genera un
`TravelLedgerMovimiento` DEBITO (consumo del balance con Duffel/
Hotelbeds) pero ningún asiento contable, a diferencia de Compras, donde
recibir mercancía sí reconoce el costo de inventario. Resultado: el
Estado de Resultados muestra el ingreso de Travel pero no su costo
asociado, inflando el margen que reporta esa vertical. Evaluado y
dejado así a propósito (auditoría de organización del menú, 2026-11):
Travel es un plugin opt-in, no un dominio central, y el costo de
construir el asiento automático (cuenta contable nueva + listener de
evento) solo beneficia a los tenants que además revisen el margen por
vertical en sus reportes — no se justificó hacerlo ahora. Si un tenant
real necesita el margen de Travel contablemente exacto, el punto de
entrada es `registrarMovimientoLedger` en `TravelService`.

## Configuración de plataforma (`backend/src/plataforma-config/`)

Antes de esta fase, la pasarela de pago, SMTP y Twilio solo se
configuraban editando `.env` a mano y reiniciando el backend — no había
ninguna pantalla para el super admin. `PlataformaConfiguracion` es un
modelo Prisma **fila única** (primer precedente de este patrón en el
schema: `findFirst({ orderBy: { createdAt: 'asc' } })` + crea con
defaults si no existe ninguna — determinístico incluso si una carrera
rarísima llegara a crear dos filas, algo que de hecho ocurrió una vez en
desarrollo). Todos sus campos son `null`-ables a propósito: `null`
significa "sin override, seguir usando `.env`".

**Cifrado**: los campos de secreto (`smtpPasswordCifrado`,
`twilioAuthTokenCifrado`, `stripeSecretKeyCifrado`,
`stripeWebhookSecretCifrado`, `webhookSecretCifrado`) se guardan con
AES-256-GCM vía `crypto` nativo (`backend/src/common/utils/encriptado.util.ts`,
`cifrar`/`descifrar`) — mismo criterio que el resto del proyecto para
todo lo relacionado a un solo secreto (sin SDK/dependencia nueva).
Requiere la env var `ENCRYPTION_KEY` (`openssl rand -hex 32`) **solo al
momento de guardar** un campo cifrado — si falta, `actualizar()`
responde 400 en vez de guardar en texto plano. `GET
/platform/configuracion` **nunca** devuelve un secreto en claro: expone
`{campo}Configurado: boolean` en su lugar. `PATCH` interpreta el valor
recibido con la convención: string no vacío = nuevo valor (se cifra
server-side), `""` = borra el override (vuelve a `.env`), campo
omitido = sin cambios.

**Decisión de diseño clave** (para no tocar código ya estable): en vez
de inyectar este servicio en `EmailChannel`/`WhatsAppChannel`/
`StripeAdapter`/`PasarelaPagoService`, `sincronizarEnv()` escribe los
valores guardados **directo en `process.env`** — una vez en
`onModuleInit()` (arranque) y de nuevo después de cada `actualizar()`
exitoso. Solo pisa `process.env.CLAVE` cuando el campo correspondiente
no es `null` en la fila, así una instalación sin nada guardado en la UI
sigue funcionando 100% igual que antes, solo por `.env`. Tres de los
cuatro canales (`WhatsAppChannel`, `StripeAdapter`,
`PasarelaPagoService.activa`) ya leían `process.env` fresco en cada
llamada — recogen el cambio sin reiniciar el backend sin que se les
toque una sola línea. `EmailChannel` sí se ajustó: el transporter de
Nodemailer pasó de construirse una sola vez (inicializador de campo) a
construirse dentro de `enviar()`, leyendo `process.env` en ese momento.

**Permisos** `platform.configuracion.ver`/`.gestionar`: solo el rol
"Super Admin" los tiene por defecto (igual criterio de sensibilidad que
`platform.admins.gestionar`) — nunca se agregan a Ventas/Soporte,
porque exponen si hay credenciales de SMTP/Twilio/Stripe configuradas.

**Alcance recortado a propósito**: el bloque "webhook de plataforma"
(pensado para n8n u otro sistema externo) solo guarda el dato de
conexión (URL + secreto + activo/inactivo) — todavía no dispara nada.
Conectarlo a eventos reales (factura generada/vencida) queda para una
fase posterior, cuando exista un Event Bus de plataforma equivalente al
de tenants.

## Event Bus

`EventBusService` (`backend/src/event-bus/`) envuelve `EventEmitter2` de
`@nestjs/event-emitter` para desacoplar módulos: Facturación emite
`factura.creada`/`factura.anulada`, Inventario emite
`inventario.stock_bajo`, Compras emite `compras.orden_recibida`. Ningún
módulo de negocio conoce a Notificaciones ni a Webhooks — ambos se
suscriben de forma independiente a los mismos eventos (`@OnEvent(...)` en
sus servicios), lo que permite agregar nuevos "reactores" a eventos de
negocio sin tocar el módulo que los emite.

## Notificaciones

Canales: Email (Nodemailer), WhatsApp (API de Twilio, ver abajo) e In-App
(registro consultable vía `GET /notificaciones`); SMS queda fuera todavía.
Plantillas dinámicas con `{{variables}}` (`notificacion_plantillas`),
administradas por tenant vía `POST /notificaciones/plantillas` — cada
canal tiene su propia plantilla por clave (`tenantId, canal, clave` es la
llave única), así que un tenant puede tener una plantilla de email y otra
de WhatsApp (con distinto texto) para el mismo evento `factura_creada`.
Los listeners de eventos (`NotificacionesService.alFacturarse`,
`.alBajarStock`) corren fuera de un request HTTP, por lo que usan el
`PrismaService` singleton con `tenantId` explícito en cada query en vez
de `TenantPrismaService` (que es request-scoped y no está disponible ahí).

**WhatsApp** (`notificaciones/canales/whatsapp.channel.ts`): pega
directo a la REST API de Twilio (Basic Auth + un POST
form-urlencoded) en vez de usar el SDK oficial — es literalmente un
`fetch`, no justifica una dependencia nueva para algo que está
deshabilitado por defecto. Sin `TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN`/
`TWILIO_WHATSAPP_FROM` configuradas, loguea y no envía — mismo patrón que
`EmailChannel` con `EMAIL_HABILITADO=false`, para que el resto del flujo
(guardar la notificación, marcarla `FALLIDA`) funcione igual en dev sin
cuenta de Twilio.

`alFacturarse` intenta **ambos** canales de forma independiente según qué
datos tenga el cliente: email si tiene `email`, WhatsApp si tiene
`telefono` — ninguno de los dos bloquea al otro, y si no hay plantilla
`WHATSAPP` activa para esa clave, `enviar()` simplemente no hace nada
(no es un error). `alBajarStock` (notifica a admins internos, no a
clientes) sigue siendo solo por email porque `User` no tiene un campo de
teléfono — agregarlo sería la extensión natural si se necesita alertar
por WhatsApp a los admins también.

**Configuración de WhatsApp por tenant** (`backend/src/whatsapp-config/`,
plan de integración Cuadre, ítem H-2a — entrega parcial de H-2):
formulario en Admin → Integraciones → WhatsApp para que cada tenant
guarde SUS PROPIAS credenciales de Twilio + preferencia de proveedor de
IA (Anthropic/OpenAI/Vercel) + modelo + historial de conversación a
pasarle a la IA + prompt de negocio + tope diario de respuestas
automáticas. Mismo patrón de secretos que `PlataformaConfigService`
(`aplicarCampoSecreto`/`aFormaSegura`, reusa `cifrar`/`descifrar` de
`encriptado.util.ts` tal cual) pero tenant-scoped (`WhatsappConfigTenant.
tenantId @unique`, vía `TenantPrismaService` en vez de `PrismaService`
global) en lugar de fila única de plataforma. Sin botón de "Probar
conexión" (decisión explícita del usuario — no se necesita, es solo un
formulario).

**Bot conversacional de WhatsApp** (`backend/src/whatsapp-bot/`, plan de
integración Cuadre, ítem H-2b — cierra H-2): mecanismo resuelto a favor
de **backend directo**, no n8n (self-hosted, expuesto sin auth, sin
acceso a Prisma tenant-scoped — habría sido solo un intermediario que
llama de vuelta al backend para casi todo). Webhook de Twilio (`POST
/webhooks/whatsapp/inbound`, `@Public()`) clona el único precedente real
de webhook entrante firmado del proyecto
(`facturacion-plataforma/pasarela/pago-publico.controller.ts`, Stripe):
Twilio manda `application/x-www-form-urlencoded` (`From`/`To`/`Body`,
no JSON) firmado con `X-Twilio-Signature` (HMAC-SHA1 sobre la URL
completa + parámetros ordenados alfabéticamente, `twilio-signature.util.ts`,
crypto nativo sin SDK — mismo criterio que `azul-hash.util.ts`/
`stripe-webhook.util.ts`). Como todos los tenants apuntan a la MISMA URL
de webhook, el tenant se resuelve primero por el número de destino
(`To`, vía `WhatsappConfigTenant.twilioWhatsappFrom @unique`) y **recién
después** se verifica la firma con el `authToken` de ESE tenant — sigue
siendo seguro porque solo el dueño real de ese `authToken` puede producir
una firma válida. La URL completa para el HMAC sale de
`WHATSAPP_WEBHOOK_URL` (env var explícita), no se reconstruye desde
headers de un posible proxy.

Decisiones de negocio confirmadas con el usuario (`AskUserQuestion`):
(1) **alcance = solo asistente general** — responde con el prompt de
negocio del tenant, **nunca lee Factura/Cliente reales** (evita el
riesgo de exponer datos de otro tenant si el matcheo por teléfono falla
— no hay normalización de formato de número hoy); (2) **escalación a
humano = notificación + bandeja simple**, sin chat en vivo — la IA
responde ÚNICAMENTE en JSON estructurado
(`{"respuesta":"...","requiereHumano":true|false}`, prompt fijo en
`WhatsappBotService`); si el parseo falla o el shape no calza,
**fail-safe a `requiereHumano: true`** con un mensaje genérico — nunca
se arriesga a mandar una respuesta libre sin vetar. `requiereHumano:
true` emite `EVENTOS.WHATSAPP_REQUIERE_ATENCION` (mismo patrón Event
Bus + `NotificacionPlantilla` que `alBajarStock`/`alAgotarseNcf`:
notifica por email a `Admin Total`, degrada solo si el tenant no creó la
plantilla `whatsapp_requiere_atencion`) y aparece en Admin →
Integraciones → "Bandeja WhatsApp" para responder manual/marcar
atendido; (3) **abuso = tope diario configurable por tenant**
(`WhatsappConfigTenant.limiteRespuestasDiarias`) — al llegar al tope,
mensaje fijo sin llamar la IA (y también escala, para no perder el
seguimiento). El bot **nunca cae a la clave de Anthropic de la
plataforma** si el tenant no configuró la suya (`IaClientService.
completarConversacion`, método nuevo de mensajes multi-turno junto al
`completar()` de un solo turno ya existente) — no se le cobra a la
plataforma el uso de IA de un tenant sin IA propia.

`WhatsappMensaje` (historial + `diaRD` denormalizado, `fechaHoyRD()` —
el tope diario es un `count()` simple sin aritmética de fechas/huso
horario) tiene dos repositorios separados A PROPÓSITO:
`WhatsappMensajesRepository` (`PrismaService` global + `tenantId`
explícito, el webhook corre sin JWT — mismo criterio que
`SesionesCobroRepository` de C-1) y `WhatsappMensajesAdminRepository`
(`TenantPrismaService`, solo la bandeja autenticada). **Nunca mezclar
ambos clientes de Prisma en un mismo constructor**: se probó y rompe el
scope-hoisting de Nest — un provider que depende de un singleton global
Y de un provider `Scope.REQUEST` en el mismo constructor puede quedar
resuelto como SINGLETON, y entonces `TenantPrismaService` llega como un
stand-in vacío (sin `.client`, `Object.keys() === []`) porque Nest lo
instancia antes de que exista un request real — bug real, encontrado
en vivo (500 al abrir la bandeja) y corregido separando en dos clases.

**Entrega manual del recibo** (plan de integración Cuadre, ítem F-4):
`alFacturarse` (arriba) es automático y depende de que `Cliente.email`/
`telefono` ya estén guardados — no cubre el caso real de POS con
"Consumidor Final" (sin datos de contacto propios) donde el cliente
pide, en el momento, que le manden el recibo a un correo o número
puntual. `FacturacionService.enviarRecibo()`
(`POST /facturas/:id/enviar-recibo`) es un envío manual e independiente:
`destinatario` se escribe en el momento (no lee `Cliente`), clave de
plantilla propia `factura_recibo` (distinta de `factura_creada`, para
poder personalizar cada mensaje por separado). Integrado en
`ModalImprimir.tsx` (compartido por Facturación/Cotizaciones/
Remisiones/POS) como una sección extra "Enviar recibo", visible solo
cuando `urlBase` apunta a `/facturas/:id` — Cotizaciones/Remisiones ya
tienen su propio flujo de envío (`COTIZACION_ENVIADA`) y no necesitan
esta opción. Por EMAIL adjunta el PDF de la factura (`generarPdfPersonalizado`,
mismo criterio que `alFacturarse`); por WhatsApp solo el link, ese canal
no soporta adjuntos.

**Bug real corregido (auditoría de integración de notificaciones)**: la
clave `factura_recibo` nunca estuvo en `CATALOGO_EVENTOS_NOTIFICACION` ni
en `PLANTILLAS_VENTAS_BASE` — era imposible de configurar desde la UI
para cualquier tenant, así que "Enviar recibo" fallaba siempre con "no
hay plantilla activa". Mismo motivo rompía `factura_vencida` (ver
"Recordatorios automáticos de cobro" abajo) — ningún tenant recibió
nunca un recordatorio de cobro automático. Ambas claves ya están en el
catálogo y sembradas por defecto; tenants existentes necesitan correr
`pnpm --filter ./backend notificaciones:plantillas-ventas:backfill` una
vez. De paso se corrigió que `NotificacionesService.enviar()` devolvía
el registro de `Notificacion` (siempre truthy) sin importar si el envío
real al canal había fallado — `enviarRecibo` quedaba con un falso
positivo ante una falla real de SMTP/Twilio. Ahora `enviar()` devuelve
`{ notificacion, enviada }` y `enviarRecibo` distingue "sin plantilla
activa" (400) de "plantilla activa pero falló el envío" (503, mismo
patrón que `ClientesService.enviarEstadoCuenta`).

**Bug real corregido (emails sin formato)**: el `cuerpo` de una
`NotificacionPlantilla` se mandaba tal cual como `html:` del email — un
fragmento simple (texto + algún `<strong>` suelto, lo que el tenant
escribe en el `<textarea>` de Admin → Notificaciones), sin tipografía,
margen ni marca: se veía como texto plano en Gmail. `NotificacionesService.enviar()`
ahora envuelve el `cuerpo` ya renderizado en un sobre HTML Outlook-safe
(`construirEmailNotificacionHtml`, mismo criterio tablas+estilos en
línea que `construirEmailEstadoCuentaHtml`/`construirEmailIncentivoHtml`)
con el nombre y logo del tenant (`Tenant.nombre`/`Tenant.logo`) — solo
para el canal EMAIL, nunca para WhatsApp (sin HTML ahí). El `cuerpo` que
el admin edita y el que queda guardado en `Notificacion` (historial) NO
cambian — se siguen viendo como texto simple; el sobre se arma recién al
momento de enviar. Si no se puede resolver el tenant (debería ser
imposible en producción), degrada a una marca genérica ("El Sistema del
Sol") en vez de romper el envío.

## Recordatorios automáticos de cobro

`RecordatoriosService` (`backend/src/recordatorios/`) corre un
`@Cron` diario (8am, `ScheduleModule.forRoot()` registrado una vez en
`AppModule`) que busca facturas `tipoFactura: CREDITO`, `estado: EMITIDA`
y `pagada: false` **en todos los tenants** (usa `PrismaService` global,
igual que los listeners de notificaciones — no hay contexto de tenant en
un cron) y filtra en memoria las que ya pasaron `fecha + plazoPagoDias`
(no se hizo con una condición SQL porque `plazoPagoDias` varía por fila;
al volumen esperado, traer las facturas a crédito sin pagar y filtrar en
JS es más simple que la alternativa en SQL crudo). Reusa el mismo
`NotificacionesService.enviar()` con la clave `factura_vencida` — por
email si el cliente tiene correo y no desactivó ese canal
(`Cliente.notificacionesEmailHabilitadas !== false`), por WhatsApp si
tiene teléfono y no desactivó WhatsApp — mismo criterio que
`alFacturarse`/`alEnviarCotizacion` (ver arriba).

`Factura.pagada`/`fechaPago` se marcan vía
`POST /facturas/:id/registrar-pago` (permiso `facturacion.cobrar`) — sin
este endpoint, el campo nunca se pone en `true` y los recordatorios
seguirían disparando para siempre. No hay todavía conciliación con pagos
parciales ni con el módulo de contabilidad (ver abajo) — es un booleano
simple, "pagada del todo o no".

## Contabilidad (partida doble)

`backend/src/contabilidad/` implementa un libro contable de partida
doble: catálogo de cuentas (`CuentaContable`, con `tipo`
ACTIVO/PASIVO/PATRIMONIO/INGRESO/GASTO y `naturaleza`
DEUDORA/ACREEDORA) y asientos (`AsientoContable` + `LineaAsiento`).
`AsientosContablesService.validarBalance()` rechaza cualquier asiento
donde `sum(debito) !== sum(credito)` (tolerancia de 0.005 por
redondeo) — no existe forma de persistir un asiento desbalanceado, ni
manual ni automático.

**Catálogo base** (`cuentas-base.ts`, 11 cuentas: Caja y Bancos,
Cuentas por Cobrar, Inventario, ITBIS Adelantado, Cuentas por Pagar,
ITBIS por Pagar, Capital Social, Utilidades Retenidas, Ingresos por
Ventas, Costo de Ventas, Gastos Operativos) se siembra igual que
`ROLES_BASE`: en `TenantsRepository.crearConProvisioning()` para
tenants nuevos y en `prisma/seed.ts` para el tenant demo.

**Plan de cuentas como árbol expandible** (Fase 6 de adopción de
Cuadre, `frontend/src/components/organisms/CuentasContablesTable/`):
100% frontend — `CuentaContable.cuentaPadreId`/`subcuentas`
(`@relation("JerarquiaCuenta")`) ya existía en el schema sin explotar
(mismo precedente que ya usó `Categoria`, ver arriba), y `GET
/contabilidad/cuentas` ya devolvía el campo (ningún `select` explícito
en el repositorio). `frontend/src/lib/cuentas-arbol.ts` arma el árbol
real (`construirArbolCuentas`, hijos anidados y ordenados por
`codigo` — no por nombre, convención contable) para el expand/collapse
por fila, y una versión aplanada con profundidad
(`aplanarArbolCuentas`) para el `<select>` de "Cuenta padre" del
formulario de alta — sin este selector, no había forma de construir la
jerarquía desde la UI. Todo expandido por defecto (nada queda oculto
sin que el usuario lo pida); `colapsadas` en el componente solo guarda
qué ids el usuario decidió plegar. Deliberadamente sin `PATCH` para
reasignar `cuentaPadreId` de una cuenta ya creada — cuentas nuevas
pueden anidarse desde el alta, pero reorganizar el catálogo base ya
sembrado queda fuera de esta fase.

**Generación automática vía Event Bus**: `ContabilidadEventosService`
se suscribe a `factura.creada`, `factura.anulada` y
`compras.orden_recibida` (los mismos eventos que ya consumen
Notificaciones y Webhooks) y genera el asiento correspondiente sin que
`FacturacionService`/`ComprasService` sepan que Contabilidad existe.
Cada handler está envuelto en try/catch que solo loguea — un fallo
generando el asiento **nunca** revierte ni bloquea la venta/compra que
lo originó, porque el listener corre después (fire-and-forget) de que
la respuesta HTTP ya se envió.

- **Venta CONTADO**: débito Caja, crédito Ingresos + ITBIS por Pagar.
- **Venta CREDITO/NOTA_DEBITO**: débito Cuentas por Cobrar en vez de
  Caja.
- **NOTA_CREDITO**: como `subtotal`/`itbis`/`total` ya llegan en
  **negativo** (ver sección de notas de crédito/débito arriba),
  `lineaSegunSigno()` reutiliza la misma fórmula y automáticamente
  invierte débito/crédito sin una rama de código aparte.
- **Anular una factura**: `generarReversaFactura` genera el asiento
  contrario exacto (mismos montos, negados) — no se edita ni borra el
  asiento original, se contrarresta con uno nuevo, preservando el
  historial completo.
- **Compra recibida**: débito Inventario + ITBIS Adelantado, crédito
  Cuentas por Pagar por el total.

**Anular un asiento MANUAL o GASTO** (`AsientosContablesService.anular`,
`POST /contabilidad/asientos/:id/anular`, permiso `contabilidad.anular`):
mismo principio que anular una factura — genera un asiento reverso
(origen `ANULACION`, débito/crédito invertidos) y marca `anulado: true`
en el original, **nunca lo edita ni lo excluye de los cálculos
financieros**. Esto es deliberado: el original sigue contando en
`lineasHasta`/`lineasEnRango`/etc., pero el reverso lo cancela
matemáticamente (mismo mecanismo, sin filtro especial, que ya usan las
reversas de Factura/Compra) — filtrar por `anulado` ahí sería un bug:
excluiría la mitad de la cancelación y el reverso terminaría restando
dos veces. `anulado` es puramente informativo (badge en el listado).
Solo se puede anular un asiento de origen `MANUAL`/`GASTO` (los que crea
directamente el usuario) — los automáticos ya tienen su propio mecanismo
de reversa atado al documento que los originó, y `CIERRE` nunca se toca
directamente. Respeta el período contable: no se puede anular un
asiento cuya fecha caiga dentro de un `PeriodoContable` ya `CERRADO`
(ver abajo).

**Período Contable** (modelo `PeriodoContable`, un registro por mes
natural de calendario, `estado` `ABIERTO`/`CERRADO`) reemplazó al viejo
`PeriodoContableCerrado` (un simple marcador de "última fecha de
cierre", sin catálogo real de meses). Un tenant nuevo recibe su primer
período en `TenantsRepository.crearConProvisioning`; uno con historial
previo a esta feature lo recibe vía
`pnpm --filter ./backend periodos-contables:backfill` (idempotente,
`fechaInicio` fija en el epoch — arrastra todo lo acumulado desde
siempre, igual semántica que el viejo cierre "desde el inicio").
`PeriodosContablesCronService` (diario, `PrismaService` global sin
contexto de tenant, mismo patrón que `RecordatoriosService`) crea el
período del mes siguiente 5 días antes de que termine el actual, para
que nunca haga falta acordarse a mano — sin esto, facturar/vender en
POS/recibir una compra/pagar nómina se detendría el día 1 del mes
siguiente (ver más abajo por qué esos 4 módulos son especialmente
sensibles a quedarse sin período).

Los límites de cada período (`rangoDelMes`/`rangoDelMesSiguiente`,
`periodos-contables.util.ts`) se calculan en **UTC, a propósito** — todo
el resto del sistema parsea una fecha suelta del DTO (`dto.fecha`) con
`new Date('YYYY-MM-DD')`, que JS interpreta como medianoche UTC; si los
límites del período se calcularan en hora local, una fecha cerca de
medianoche podía caer en el mes equivocado y rechazar un asiento válido
(bug real encontrado en e2e). Mezclar las dos convenciones en este
punto es el error más fácil de reintroducir si se toca este código —
cualquier cálculo de rango de mes nuevo debe usar `Date.UTC(...)`, no
los getters locales.

**`CierrePeriodoService.validarPeriodoAbierto(fecha)`** es el único
punto donde se valida una fecha contra el período contable: busca el
`PeriodoContable` que cubre esa fecha y rechaza si no existe o si está
`CERRADO`. Dos clases de llamadores, con semántica distinta:

- **Fecha manual retroactiva real** — `AsientosContablesService`
  (`crear`/`anular`), `GastosMenoresService.crear`,
  `FacturasProveedorService.crear`, `PagosService` (los 3 puntos donde
  registra un pago): son las únicas rutas de negocio donde el usuario
  puede elegir una fecha pasada (`Pago.fecha`, `GastoMenor.fecha`, etc.
  no tienen default `now()`). Validan contra esa fecha elegida; al
  anular, contra la fecha ORIGINAL del asiento, no contra "ahora".
- **Siempre "ahora", Fase 2** — `FacturacionService` (`crear`/`anular`,
  POS lo hereda gratis al reusar `crear()`), `ComprasService`
  (`recibir`/`devolver`), `PeriodosNominaService.marcarPagado`: ninguno
  de estos tiene fecha manual en su DTO (`Factura.fecha`/
  `RecepcionCompra.fecha` son `DateTime @default(now())`), así que la
  validación ahí solo puede rechazar si se cerró por error el período
  que cubre hoy — nunca por backdating. `anular()`/`devolver()` validan
  contra la fecha ORIGINAL del documento que reversan, salvo
  `ComprasService.devolver()`: crea un registro NUEVO (`DevolucionCompra`,
  no reversa el mismo registro, mismo criterio que una Nota de Crédito),
  así que valida contra "ahora".

Precisamente porque esos 4 módulos de Fase 2 nunca traen fecha manual,
`cerrarPeriodo()` tiene un guardarraíl explícito: **no se puede cerrar
un período cuyo `fechaFin` todavía no pasó** (el mes en curso, o uno
futuro). Sin este guardarraíl, cerrar por error el período que cubre
"hoy" bloquearía instantáneamente Facturación/POS/Compras/Nómina hasta
el día 1 del mes siguiente, sin ningún endpoint de reapertura — un
riesgo mucho más grave que el de los 4 llamadores originales (ajustes
contables que un contador entiende y puede re-fechar al mes siguiente).

**Cierre de período** (`CierrePeriodoService.cerrarPeriodo`,
`POST /contabilidad/cierre-periodo`, permiso `contabilidad.cerrarperiodo`):
cierra el `ABIERTO` más antiguo (nunca uno arbitrario — evita huecos sin
período) y traspasa el saldo neto de INGRESO/GASTO de ESE rango exacto
a Utilidades Retenidas, con un asiento automático (origen `CIERRE`). Si
el período siguiente todavía no existe (se cerró antes de que el cron lo
creara), lo crea en el mismo paso — cerrar nunca deja un hueco que
bloquee la operación del día siguiente.

**Conciliación bancaria manual** (`EstadosFinancierosService.conciliacionBancaria`/
`marcarLineaConciliada`, `GET/PATCH /contabilidad/conciliacion/...`,
permiso `contabilidad.conciliar` para marcar): sin importar extractos ni
auto-match — cada `LineaAsiento` que toca la cuenta contable vinculada a
una `CuentaBancaria` se marca conciliada a mano (`conciliado`/
`conciliadoEn`), comparando visualmente contra el estado de cuenta del
banco. El saldo se separa en conciliado/pendiente reusando `libroMayor`
internamente. `marcarLineaConciliada` valida pertenencia al tenant
resolviendo el `asiento` padre por separado con `buscarPorId` (que sí
está en `TENANT_SCOPED_MODELS`) en vez de un `include: { asiento: true }`
sobre la línea: `LineaAsiento` no tiene RLS propio, y si el `include`
tocara un asiento de otro tenant, la relación requerida volvería `null`
por RLS y Prisma lanzaría `PrismaClientUnknownRequestError` (500) en vez
de un 404 limpio — el mismo tipo de trampa ya documentado para tablas
hijas sin `tenantId` propio.

**Balance de comprobación** (`EstadosFinancierosService.balanceComprobacion`,
`GET /contabilidad/balance-comprobacion`): a diferencia de
`balanceGeneral()`/`estadoResultados()` (que separan por grupo de
cuentas), agrega TODAS las cuentas a la vez con su total débito/crédito
y saldo — el formato clásico de balanza de comprobación, útil para
verificar que todo balancea antes de cerrar un período.

**Patrón de doble repositorio** (igual al ya usado en Webhooks):
`CuentasContablesRepository`/`AsientosContablesRepository` tienen
métodos `TenantPrismaService`-based (`crear`, `listar`,
`buscarPorCodigo`, para el flujo HTTP normal) y métodos "Global"
(`crearGlobal`, `buscarPorCodigoGlobal`, con `PrismaService` inyectado
+ `tenantId` explícito) para uso desde los listeners de eventos, que
corren fuera de un contexto de request y no tienen acceso al
`TenantPrismaService` request-scoped.

**Estados financieros** (`EstadosFinancierosService`): `balanceGeneral()`
agrega saldos de todas las líneas hasta una fecha; `estadoResultados()`
agrega INGRESO/GASTO dentro de un rango (mes actual por defecto).

**"Resultado del Ejercicio" — por qué existe esta línea sintética**
(ítem I-1 del plan de integración Cuadre — **confirmado ya
implementado**, ver más abajo): `CierrePeriodoService.cerrarPeriodo` SÍ
traslada INGRESO/GASTO contra Utilidades Retenidas, pero es un cierre
manual (el usuario decide cuándo correrlo, no corre solo) — entre un
cierre y el siguiente (o desde el inicio, si nunca se cerró ninguno),
cada venta sigue aumentando el Activo (Caja/CxC) con su contrapartida
en una cuenta de INGRESO, que por definición no es Activo/Pasivo/
Patrimonio — así que `Activo = Pasivo + Patrimonio` dejaría de cumplirse
para ese tramo todavía no cerrado. `balanceGeneral()` calcula
`resultadoEjercicio` (ingresos menos gastos acumulados a la fecha,
sobre TODAS las líneas — las de un cierre anterior ya se cancelan solas
entre sí, así que en la práctica esto termina siendo solo el resultado
del tramo abierto) y lo inyecta como una línea sintética `3099 —
Resultado del Ejercicio (no distribuido)` dentro del grupo PATRIMONIO —
el tratamiento contable estándar para un balance *antes* del cierre.
Es la razón por la que el balance general siempre cuadra
(`diferencia ≈ 0`), tanto si el tenant nunca cerró un período como si
ya cerró varios y este es apenas el más reciente sin cerrar.

**Fuera de alcance deliberadamente**: edición in-place de un asiento ya
creado (solo anulación vía reverso, nunca `PATCH`); importar extractos
bancarios o hacer auto-match en la conciliación (100% manual); bloquear
retroactivamente los asientos automáticos de Factura/Compra/Nómina
contra un cierre de período (no lo necesitan — ver arriba); y granularidad
de permisos más allá de `contabilidad.ver/editar/anular/cerrarperiodo/conciliar`
(por ejemplo, un permiso de auditoría separado de `contabilidad.ver`).

## Cuentas por Cobrar como ledger real (Fase 0/1 — ERP, no reporte)

Hasta esta fase, `CuentasPorCobrarService`/`CuentasPorCobrarRepository`
(`backend/src/cuentas-por-cobrar/`) no eran un módulo financiero: eran una
vista calculada en caliente sobre `Factura`+`Pago` en cada request, sin
tabla propia. Eso impedía un bloqueo de crédito confiable (no había un
saldo persistido contra el cual validar de forma atómica) y cualquier
funcionalidad real de cobranza (bitácora, provisión de incobrables,
reparto de un cobro entre varias facturas). `CuentaPorCobrar`
(`schema.prisma`) reemplaza ese cálculo por un ledger real: nace
**síncrono**, dentro de la misma transacción Prisma que la `Factura`
CREDITO que la origina (`FacturacionService.crear()`, justo después de
`facturacionRepository.crearFacturaEnTx`), nunca por evento — un chequeo
de crédito basado en una creación asíncrona tendría una ventana de carrera
entre dos ventas casi simultáneas al mismo cliente. CONTADO/notas nunca
generan fila (se cobran al crear, igual criterio que
`CuentasPorCobrarRepository.WHERE_PENDIENTE` ya usaba).

**Bloqueo síncrono de crédito**: en `FacturacionService.crear()`, justo
después de calcular `totalConRecargos` y antes de abrir la transacción
(fail-fast, sin gastar cómputo de más), y solo para `tipoFactura ===
'CREDITO'`. Dos chequeos independientes, cualquiera de los dos rechaza con
400: (1) el cliente tiene alguna `CuentaPorCobrar` abierta vencida más
allá de `CREDITO_DIAS_MORA_MAXIMO` (configuración por tenant, default
`'0'` = sin tolerancia); (2) `saldoActual + totalConRecargos >
cliente.limiteCredito` (solo si `limiteCredito > 0` — en `0` significa
"sin límite", nunca bloquea por monto). El permiso `facturacion.forzarcredito`
(resuelto en el controller, mismo patrón que `puedeSupervisarCaja` en
`anular()`) salta ambos chequeos sin tocar la configuración del tenant. Al
anular una factura CREDITO, su `CuentaPorCobrar` se cierra (`estado:
'ANULADA'`) dentro de la misma transacción de `anular()`, para no dejar un
saldo por cobrar fantasma.

**Fase 3 completa el ledger**: `Pago` se eliminó por completo —
`PagosRepository.registrarCobroFactura` (`backend/src/pagos/`) descuenta
`CuentaPorCobrar.saldo` directo, en la misma transacción que crea el
`ReciboIngreso`/`AplicacionCobro` (ver la sección "Cuentas por Cobrar como
ledger real — Fase 3" más abajo para el detalle completo).

**Catálogo `TerminoPago`** (`backend/src/terminos-pago/`, nombre elegido a
propósito distinto de `CondicionPago`): ya existía un enum `CondicionPago`
(`CONTADO`/`CREDITO`, usado en `Cliente.condicionPagoPorDefecto` — la
opción de pago por defecto al elegir ese cliente en Facturación/POS).
`TerminoPago` es un catálogo distinto y más rico (nombre, días, descuento
por pronto pago) para plazos reales tipo "30 días", "60 días con 2% pronto
pago" — nombrarlo igual que el enum existente habría sido una colisión de
símbolos en el mismo schema de Prisma. Por ahora es CRUD puro
(`cuentasporcobrar.terminospago.ver/.editar`), sin wiring todavía hacia
`Cliente`/`Factura` (queda para cuando se use desde la UI de clientes).

**Roadmap documentado, no implementado todavía**: bitácora de gestión de
cobro (`GestionCobro`), provisión/castigo de incobrables, y
`FacturaProveedor` (gasto operativo a crédito sin pasar por una orden de
compra).

## Cuentas por Pagar como ledger real (Fase 2 — simétrico a CxC)

`CuentaPorPagar` replica el mismo cambio de fondo que `CuentaPorCobrar`
(ver arriba), con una diferencia de granularidad real: nace **por
`RecepcionCompra`, no por `OrdenCompra` completa** — una orden puede
recibirse en varias partes (`EstadoOrdenCompra.RECIBIDA_PARCIAL`), cada
recepción con su propia fecha y, por lo tanto, su propio vencimiento. Nace
síncrona dentro de la misma transacción que `ComprasService.recibir()`
(justo después de `comprasRepository.crearRecepcion`), usando
`montoEstaRecepcion` (el valor de ESTA recepción, no el total de la orden
— mismo criterio que ya usaba `diferenciaVsFactura` para comparar contra
la factura del proveedor) y `orden.proveedor.plazoPagoDias` para calcular
el vencimiento.

**`OrdenPago` (Fase 3) paga la ORDEN completa**, no una recepción puntual
— una orden puede tener varias `CuentaPorPagar` abiertas (una por
recepción). `CuentasPorPagarRepository.aplicarPagoFifoEnTx` reparte el
monto pagado entre ellas, de la más antigua a la más nueva, dentro de la
misma transacción que crea el `OrdenPago` — un solo pago de orden puede,
de forma transparente, terminar generando varias `AplicacionPago`.
`ComprasService.devolver()` usa el mismo criterio FIFO
(`reducirPorDevolucionEnTx`) pero reduce la deuda **original** (`monto` y
`saldo`, no solo el saldo pendiente) — una devolución significa que nunca
se debió esa plata de entrada.

**Anticipo a proveedor (bug real encontrado en e2e)**:
`ComprasService.registrarPago` siempre permitió pagar una orden **antes**
de recibirla (depósito/anticipo) — con `CuentaPorPagar` naciendo solo por
recepción, una orden sin recibir no tenía ninguna fila y el pago quedaba
sin dónde aplicarse (la API empezó a responder 400 a un flujo que antes
funcionaba). Se resolvió haciendo `CuentaPorPagar.recepcionCompraId`
**nullable**: `PagosRepository.registrarCobroOrdenCompra` crea una fila
"de orden completa" (`recepcionCompraId: null`, `monto: orden.total`) la
primera vez que se paga una orden sin ninguna `CuentaPorPagar` todavía; y
`ComprasService.recibir()` no crea una nueva por recepción si la orden ya
tiene esa fila de anticipo (para no duplicar la deuda ya cargada) — esa
orden en particular sigue llevándose a nivel de orden completa de ahí en
más, en vez de mezclar los dos criterios.

**Listado `/cuentas-por-pagar`**: para no romper el botón "Registrar pago"
del frontend (que sigue apuntando al id de la `OrdenCompra`, no a una
`CuentaPorPagar` puntual), `CuentasPorPagarRepository.listar()` agrupa por
`OrdenCompra` — pagina/busca a ese nivel y el service suma las
`CuentaPorPagar` abiertas de cada orden (vencimiento mostrado = el más
antiguo, el más urgente). El `resumen()`/aging sí lee cada
`CuentaPorPagar` individual (la suma da igual en cualquier orden de
agrupación).

**Catálogo `TerminoPago`** y las columnas de presentación en otra moneda
NO aplican acá: `OrdenCompra` no maneja multi-moneda hoy (a diferencia de
`Factura`), así que `CuentaPorPagar` no tiene columnas `moneda`/
`tasaCambio`/`montoMoneda` — nada que mostrar en otra moneda todavía.

## `Pago` reemplazado por completo (Fase 3)

El ledger `Pago` (un solo modelo para cobros de Factura y pagos de
OrdenCompra, `facturaId`/`ordenCompraId` mutuamente excluyentes) se
eliminó del todo, reemplazado por `ReciboIngreso`/`AplicacionCobro`
(ventas) y `OrdenPago`/`AplicacionPago` (compras) —
`backend/src/pagos/pagos.repository.ts` quedó reescrito: cada cobro/pago
es ahora una transacción Prisma real (antes podía quedar una fila de
`Pago` sin que nada más se actualizara atómicamente con ella).

- **`registrarCobroFactura`**: resuelve (o crea, caso degenerado — una
  factura CONTADO creada sin forma de pago, ver
  `FacturacionService.crear`/`pagadaAlCrear`, queda `pagada:false` sin
  `CuentaPorCobrar` propia) la cuenta de la factura, descuenta su saldo, y
  crea el `ReciboIngreso` con su única `AplicacionCobro` — todo en una
  transacción.
- **`registrarCobroOrdenCompra`**: crea la `CuentaPorPagar` de anticipo si
  hace falta (ver arriba), reparte FIFO vía
  `CuentasPorPagarRepository.aplicarPagoFifoEnTx`, y crea el `OrdenPago`
  con una `AplicacionPago` por cada `CuentaPorPagar` tocada.
- **Primer corte, a propósito**: cada `ReciboIngreso`/`OrdenPago` nace
  100% aplicado (nunca con remanente "a cuenta" sin aplicar — evita
  inventar una cuenta contable de anticipos nueva) y el modal del frontend
  sigue siendo "cobrar/pagar ESTE documento" (mismo flujo visible que el
  `Pago` que reemplaza). Repartir un cobro entre varias facturas desde la
  UI queda como mejora de interfaz futura — el modelo ya lo admite
  (`AplicacionCobro`/`AplicacionPago` son líneas, no 1:1).
- **Contabilidad sin cambios**: `AsientosContablesService`/
  `ContabilidadEventosService` siguen igual — el `pagoId` del payload del
  evento ahora lleva el id del `ReciboIngreso`/`OrdenPago`, pero es solo
  una cadena de correlación para el `concepto`/`origenId` del asiento, no
  una FK real.
- **Otros puntos migrados**: `ClientesRepository`/
  `documentos-publicos.service.ts` (estado de cuenta), `cobros-publicos.service.ts`
  (pasarela pública — `SesionCobroFactura.reciboIngresoId` reemplaza
  `pagoId`), `reportes-fiscales.repository.ts` (retenciones DGII, ahora
  lee `OrdenPago` directo en vez de `Pago.ordenCompraId`).
- **Frontend**: cero cambios de UI — `PagoHistoricoBasico`
  (`backend/src/common/prisma/pago-historico-basico.ts`) reemplaza
  `PagoBasico`/`pago-select-basico.ts` (eliminado) con la MISMA forma
  plana (`id`, `monto`, `fecha`, `referencia`, `formaPago.nombre`),
  construida a mano en el repositorio combinando `AplicacionCobro`/
  `AplicacionPago` con su `ReciboIngreso`/`OrdenPago` — ya no hay un solo
  modelo de Prisma del que derivarla.
- **Backfill histórico** (`backend/scripts/backfill-pagos-historicos.ts`,
  ya corrido y **eliminado** del repo — un script de corte único, no
  idempotente en el sentido de poder repetirse después de dropear `Pago`):
  reconstruyó el historial de `Pago` como `ReciboIngreso`/`OrdenPago` para
  auditoría, sin tocar `CuentaPorCobrar`/`CuentaPorPagar.saldo` (los
  backfills de Fase 1/2 ya los habían dejado correctos). **Importante para
  un deploy con datos históricos reales**: este script (y
  `cuentasporpagar:backfill` de la Fase 2, también eliminado tras correr)
  necesitan que `Pago` exista todavía — en un ambiente que nunca tuvo
  Fase 1/2/3, hay que desplegar hasta la migración que AGREGA
  `ReciboIngreso`/`OrdenPago` primero, correr los backfills contra ESE
  commit, y recién después desplegar la migración de limpieza que dropea
  `pagos` (commit/release separado) — una vez que el modelo `Pago` sale
  de `schema.prisma`, ningún script puede volver a leerlo, sin importar
  qué migraciones estén aplicadas en la base.

## Gestión de cobro y provisión de incobrables (Fase 4, CxC)

`backend/src/gestion-cobro/` agrega dos piezas sobre el ledger de CxC (ver
arriba), ambas operando siempre sobre la `CuentaPorCobrar` de una factura
puntual (resuelta por `facturaId`, mismo criterio que
`/facturas/:id/pagos` — `GestionCobroRepository.buscarCuentaPorFacturaOrThrow`
devuelve 404 si la factura no tiene una, ej. CONTADO):

- **Bitácora de gestión de cobro** (`GestionCobro`): llamadas, emails,
  promesas de pago, con `tipo`/`resultado`/`promesaFecha`/`promesaMonto`.
  `cuentaPorCobrarId` es nullable en el modelo (admite una gestión general
  de cliente sin factura puntual), pero esta entrega solo expone el flujo
  por factura desde la UI (`ModalGestionCobro`, botón "Gestión" en
  `/cuentas-por-cobrar`). Permisos separados de `cuentasporcobrar.ver`:
  `.gestion.ver`/`.gestion.crear`.
- **Provisión y castigo de incobrables** (`ProvisionIncobrable`), método de
  reserva en dos pasos (decisión explícita del usuario, no castigo
  directo):
  - **Provisionar**: debita `5040 Gasto por Cuentas Incobrables`, acredita
    `1025 Provisión para Cuentas Incobrables` (contra-activo, `tipo:
    ACTIVO` pero `naturaleza: ACREEDORA` a propósito — reduce el valor neto
    realizable de Cuentas por Cobrar sin tocarla todavía). La
    `CuentaPorCobrar` sigue `ABIERTA`/`PARCIAL` y aparece en el aging
    normal — solo se registró la pérdida esperada, no se dio de baja nada.
  - **Castigar**: debita la provisión (la cancela), acredita
    `1020 Cuentas por Cobrar` — recién acá `CuentaPorCobrar.estado` pasa a
    `CASTIGADA` (nuevo valor del enum, excluido de `WHERE_PENDIENTE` igual
    que `PAGADA`/`ANULADA`) y la cuenta sale del aging para siempre.
  - Sin flujo de "recuperación" (cliente paga después de castigada) en
    esta entrega — alcance acotado a pedido del usuario; se resolvería a
    mano con un asiento `MANUAL` si llegara a pasar.
  - `GestionCobroService` valida que no se pueda provisionar una cuenta ya
    `PAGADA`/`ANULADA`/`CASTIGADA`, ni dos veces la misma cuenta, ni
    castigar sin una provisión `PROVISIONADA` activa. Permiso único
    `cuentasporcobrar.incobrables.gestionar` para ambos pasos (mismo
    criterio que `contabilidad.cerrarperiodo`: una acción sensible, un
    solo gate).
  - `AsientosContablesService.generarDesdeProvisionIncobrable`/
    `generarDesdeCastigoIncobrable`, origen `INCOBRABLE` (nuevo valor de
    `OrigenAsiento`) — disparados vía Event Bus
    (`CUENTA_POR_COBRAR_PROVISIONADA`/`CASTIGADA`), mismo patrón
    fire-and-forget que el resto de asientos automáticos (un fallo nunca
    bloquea la acción que lo originó).

## Nómina

`backend/src/nomina/` cubre el ciclo de nómina de un empleado: catálogo de
empleados (`Empleado`), períodos (`PeriodoNomina`,
`QUINCENAL`/`MENSUAL`) y un recibo por empleado por período
(`ReciboNomina`), con el mismo flujo de tres estados que un documento
fiscal: `BORRADOR → PROCESADO → PAGADO`.

- **`POST /nomina/periodos` (generar)**: crea el período en `BORRADOR` y
  un `ReciboNomina` por cada empleado **activo**, calculado con
  `calcularRecibo()` (`calculo-nomina.ts`) sobre el `salarioBrutoMensual`
  vigente de cada empleado en ese momento — cambiar el salario de un
  empleado nunca reescribe recibos de períodos ya generados.
- **`.../procesar`**: `BORRADOR → PROCESADO`, congela el período (ya no
  se puede volver a generar).
- **`.../marcar-pagado`**: `PROCESADO → PAGADO`, y es el único paso que
  emite `nomina.periodo_pagado` — el mismo Event Bus que ya usan
  Facturación/Compras, consumido por `ContabilidadEventosService.alPagarNomina`
  para generar el asiento automático (ver abajo). Antes de ese evento, un
  período procesado no tiene ningún efecto contable.

**Cálculo de TSS e ISR** (`nomina-config.ts`, `isr.util.ts`,
`calculo-nomina.ts`): tasas de Ley 87-01 (SFS 3.04%/7.09% empleado/
empleador, AFP 2.87%/7.10%, INFOTEP 1% solo empleador) con sus topes de
salario cotizable, y la escala progresiva de ISR de la Ley 11-92 Art.
296 (4 tramos, congelada desde 2018). **Mismo disclaimer que el layout
DGII 606/607/608**: estos números se investigaron pero no se pudieron
verificar contra la fuente oficial en tiempo real — confirmar contra la
resolución DGII/TSS vigente antes de procesar nómina real, especialmente
los topes de TSS (se recalculan cada vez que sube el salario mínimo).

**Tasas de TSS configurables por tenant, ISR NO** (plan de integración
Cuadre, ítem G-6): las 5 tasas (`SFS_EMPLEADO`/`SFS_EMPLEADOR`/
`AFP_EMPLEADO`/`AFP_EMPLEADOR`/`INFOTEP_EMPLEADOR`) y los 2 topes
(`SFS`/`AFP`) de `TASAS_TSS`/`TOPES_TSS` siguen siendo los defaults,
pero ahora son overrideables por tenant vía `Configuracion`
(`NOMINA_TASA_*`/`NOMINA_TOPE_*`, mismo patrón `CONFIGURACIONES_BASE` +
`ConfiguracionesService.buscarValor` que `ASISTENCIA_UMBRAL_HORAS_EXTRA`
— un tenant sin la fila sembrada cae al default hardcodeado, sin
backfill). `PeriodosNominaService.generarPeriodo()` las lee una vez por
llamada y las pasa a `calcularRecibo()`, que ahora las recibe como
parámetros (`tasasTss`/`topesTss`, default = las constantes) en vez de
importar `TASAS_TSS`/`TOPES_TSS` directo — mantiene la función pura y
testeable sin mockear config. **El ISR (`isr.util.ts`,
`TRAMOS_ISR_ANUAL`) deliberadamente NO se hizo configurable** — decisión
explícita: el cálculo real por tramos en código ya es una ventaja
competitiva documentada frente a Cuadre (su modo "Escalonado" admite en
su propia UI que no es self-service, "se configura en la base de
datos"), y permitir que un tenant edite los tramos del ISR abriría la
puerta a errores de cálculo fiscal sin ningún control. Sin panel
propio — las nuevas claves aparecen automáticamente en el panel
genérico Admin → Parámetros (`ConfiguracionesPanel.tsx`), igual que
cualquier otra `Configuracion`.

Los topes y tasas se evalúan siempre sobre el **salario mensual
completo** del empleado, nunca sobre el monto ya prorrateado — un
período `QUINCENAL` calcula primero los montos mensuales y recién
después los multiplica por `factorPeriodo` (0.5). Aplicar el tope al
salario quincenal directamente daría un resultado distinto (e
incorrecto) al de calcularlo sobre el salario mensual real, que es como
lo hace la TSS.

`TipoPeriodoNomina` tiene 4 valores (`SEMANAL`/`QUINCENAL`/`BIMENSUAL`/
`MENSUAL`, plan de integración Cuadre, ítem G-7) resueltos vía
`FACTOR_PERIODO_NOMINA` (`nomina-config.ts`): `SEMANAL` usa `7 /
DIVISOR_SALARIO_DIARIO` (7 días del divisor legal 23.83), no un
genérico "mes/4" (un mes no tiene exactamente 4 semanas); `BIMENSUAL`
(RAE: "que se repite dos veces al mes") es sinónimo de frecuencia con
`QUINCENAL` — mismo factor 0.5, la diferencia entre ambos es solo de
nomenclatura que prefiera el negocio, nunca "cada dos meses".

**Asiento automático** (`AsientosContablesService.generarDesdeNomina`,
origen `NOMINA`): débito `Gastos de Nómina` (bruto + aportes
patronales — el costo laboral real de la empresa), crédito `Caja y
Bancos` (neto pagado a los empleados) y crédito `TSS e ISR por Pagar`
(retenciones al empleado + aportes patronales, lo que se le debe a
TSS/DGII y aún no se ha remitido). **Simplificación de v1**:
`otrasDeducciones` (descuentos no fiscales, p. ej. un préstamo interno)
se agrupa también en `TSS e ISR por Pagar` en vez de tener su propia
sub-cuenta — si el negocio necesita rastrear eso por separado, es la
extensión natural.

**Horas extra conectadas al recibo** (plan de integración Cuadre, ítem
G-11): `RegistroAsistencia.horasExtra` (calculado en Fase 7/G-4, ver
abajo) se suma al `PeriodoNomina` — `AsistenciaRepository.
sumarHorasExtraEnRango(empleadoId, desde, hasta)` agrega las horas del
rango del período, `PeriodosNominaService.generarPeriodo()` calcula
`valorHoraOrdinaria = salarioBrutoMensual / DIVISOR_SALARIO_DIARIO /
HORAS_JORNADA_DIARIA` y `montoHorasExtra = horasExtraSumadas *
valorHoraOrdinaria * RECARGO_HORAS_EXTRA` (135%, primera categoría —
**mismo disclaimer que TSS/ISR**: sin verificar contra fuente oficial,
confirmar antes de nómina real). Se suma directo al `salarioNeto` del
recibo (`ReciboNomina.montoHorasExtra`), sin tocar la base de TSS/ISR —
mismo criterio conservador que `descuentoAusencias`. El asiento
automático (abajo) también suma `totalHorasExtra` al débito
(`costoLaboral`) para no descuadrar el asiento en un período con horas
extra.

**Fuera de alcance deliberadamente**: pago de comisiones/bonificaciones
fuera de las horas extra (Comisiones de venta ya existe como módulo
aparte, ver A-1 — esto es específicamente sobre el recibo de nómina),
liquidación por despido (preaviso + cesantía del Art. 80), regalía
pascual (salario 13), remesa real a la TSS/DGII (el asiento registra la
obligación, no la transferencia bancaria de pago a esas entidades). El
control de asistencia/horas trabajadas y las vacaciones se están
incorporando en Fase 7 (RRHH, ver abajo) — a la fecha de este
documento, cubre horarios, asistencia y ausencias; solo horas extra
llegó al prorrateo de nómina, el resto (tardanza, ausencias) sigue sin
efecto en el recibo.

### RRHH: Horarios, asistencia y ausencias (Fase 7 de adopción de Cuadre)

`backend/src/nomina/` también aloja RRHH — deliberadamente NO un módulo
NestJS separado, para evitar una dependencia circular (Nómina
necesitará consultar Ausencias al generar un período; un módulo Rrhh
separado necesitaría a su vez Empleado de Nómina) — pero con su PROPIO
namespace de permisos (`rrhh.ver`/`rrhh.editar`/`rrhh.aprobar`,
distinto de `nomina.*`) para poder dárselo a un supervisor de personal
sin exponerle los recibos de sueldo.

**Horarios (7a, implementado)**: `HorarioEmpleado` — una fila por día
de la semana (`DiaSemana`) en que el empleado trabaja; la AUSENCIA de
fila para un día significa que ese día no se trabaja (no hay un
booleano "trabaja" separado). `horaEntrada`/`horaSalida` son `String
"HH:MM"` a propósito, no `DateTime` — ya se encontraron dos bugs de
timezone esta fase con campos de hora/fecha sin zona (Kardex, Lote);
un string zero-padded ordena y compara bien sin ese riesgo.
`PUT /nomina/empleados/:id/horario` reemplaza el horario completo
(borra y recrea las filas, mismo patrón que `ComponenteCombo`) — un
`dias: []` dejaría al empleado sin ningún día configurado. Pensado
para que la próxima sub-fase (Asistencia) calcule `tardanza`
comparando la hora de marcaje contra el horario del día correspondiente
— si el empleado no tiene horario configurado para ese día, no hay
contra qué comparar y no se marca tardanza.

**Plantillas de horario reutilizables** (plan de integración Cuadre,
ítem G-1, diseño confirmado con el usuario vía `AskUserQuestion`):
`PlantillaHorario`+`PlantillaHorarioDia` (`backend/src/plantillas-horario/`,
módulo propio) son un catálogo de horarios definidos UNA vez y
asignados a varios empleados vía `Empleado.plantillaHorarioId` como
**REFERENCIA VIVA** — editar los días de la plantilla cambia
automáticamente el horario efectivo de TODOS los empleados asignados
(no una copia que se independiza al aplicarse). `PlantillasHorarioRepository.
resolverDiasEfectivos(empleadoId)` es el ÚNICO punto que
`AsistenciaService.calcularTardanza`/`calcularHorasExtraYSalidaAnticipada`
(ítem G-4) consultan para el horario del día: si el empleado tiene
`plantillaHorarioId`, gana por sobre cualquier `HorarioEmpleado`
individual que pudiera tener de antes de asignarle la plantilla (que
`GET/PUT /nomina/empleados/:id/horario` siguen leyendo/editando tal
cual, pero deja de ser lo efectivo mientras la plantilla esté asignada
— el frontend, `HorarioEmpleadoPanel.tsx`, oculta el editor individual
y muestra un aviso + botón "usar horario individual" en su lugar).
`predeterminada` (a lo sumo una por tenant, mismo patrón de
`desmarcarDeOtras` que `FormaPago.esEfectivo`) se auto-asigna en
`EmpleadosService.crear()` a un empleado nuevo que no reciba
`plantillaHorarioId` explícito — cierra el "horario predeterminado para
nuevos empleados" de la comparación original con Cuadre.

`Empleado.userId` (nullable, único) vincula opcionalmente un empleado a
su `User` de login — no todo empleado necesita acceso al sistema (ej.
personal de bodega). Es la base para que la sub-fase de Asistencia
resuelva "quién soy" desde el JWT (`req.user.userId`) sin pedirle al
empleado que elija su propio registro de una lista.

**UI del vínculo Empleado↔Usuario** (plan de integración Cuadre, ítem
G-10): análisis confirmado con el usuario antes de tocar código —
Empleado y Usuario se **mantienen separados**, no se fusionan ni se
genera un Empleado automáticamente al crear un Usuario (un Usuario
puede no ser nómina, ej. un contador externo con acceso al sistema pero
sin recibo de sueldo); solo se expuso el vínculo ya existente en el
schema. `GET /nomina/empleados/usuarios-disponibles` (`nomina.editar`)
delega en `UsuariosService.listar` (nunca expone `passwordHash`) para
alimentar un combobox en el formulario de Empleado, ahora compartido
crear/editar (antes solo existía alta). Un conflicto de `userId` ya
tomado por otro empleado devuelve `BadRequestException` con mensaje
claro (mismo `try/catch` de `P2002` que ya usaba `actualizar()`).

**Asistencia (7b, implementado)**: `RegistroAsistencia` — una fila por
empleado por día calendario, completada progresivamente
(`horaEntrada` primero, `horaSalida` después). El usuario pidió
explícitamente que el marcaje sea una acción separada del login/logout
del sistema — `POST /nomina/asistencia/marcar-entrada`/`marcar-salida`
son de autoservicio (sin permiso `rrhh.*`, cualquier usuario logueado
con `Empleado.userId` vinculado puede marcar SU PROPIA asistencia) y
nunca se disparan desde `AuthService`/JWT. `tardanza` se calcula una
sola vez al marcar la entrada, comparando la hora real contra
`HorarioEmpleado` del día de la semana correspondiente — sin horario
configurado ese día, no hay contra qué comparar y no se marca
tardanza. RRHH puede además registrar manualmente
(`POST /nomina/asistencia`, `rrhh.editar`) para empleados sin login o
para corregir un olvido de marcaje.

**Hora real de RD, no la del proceso Node**: `horaActualRD()`/
`fechaHoyRD()` (`backend/src/common/utils/zona-horaria-rd.util.ts`)
calculan la hora/fecha de marcaje con `Intl.DateTimeFormat` fijado a
`America/Santo_Domingo` (UTC-4, sin horario de verano) — el proceso
Node corre en la zona horaria del contenedor Docker (típicamente UTC),
así que usar `new Date()`/`toLocaleTimeString()` sin especificar esa
zona habría registrado la hora equivocada para el empleado.

**Aprobación de asistencia + horas extra/salida anticipada (plan de
integración Cuadre, ítems G-3/G-4)**: `RegistroAsistencia.estado`
(`PENDIENTE → APROBADO/RECHAZADO`, `PATCH /nomina/asistencia/:id/estado`,
`rrhh.aprobar`) es un flujo calcado de `Ausencia.estado` — puramente de
revisión/auditoría: aprobar/rechazar un marcaje no cambia ningún monto
pagado, a diferencia de `Ausencia.estado`. **Matiz desde G-11**:
`PeriodosNominaService` SÍ consulta `RegistroAsistencia` ahora —
`sumarHorasExtraEnRango()` sobre `horasExtra` — pero sin filtrar por
este `estado` de aprobación (suma registros `PENDIENTE` igual que
`APROBADO`); si se necesita que solo las horas extra aprobadas paguen,
es la extensión natural. `salidaAnticipada`/`horasExtra`
se calculan una sola vez al marcar la salida (o en `registrarManual` si
trae `horaSalida`), mismo criterio que `tardanza`: `salidaAnticipada`
compara contra `HorarioEmpleado` del día (sin horario, no hay contra qué
comparar); `horasExtra` es el excedente sobre
`Configuracion.ASISTENCIA_UMBRAL_HORAS_EXTRA` (default 8h/día) sobre las
horas trabajadas ese día — `null` si falta `horaEntrada` (no se puede
calcular), `0` si se calculó y no hubo excedente. Los valores
configurables (`ASISTENCIA_UMBRAL_HORAS_EXTRA`,
`ASISTENCIA_TOLERANCIA_SALIDA_ANTICIPADA_MIN`) siguen el mismo patrón
`CONFIGURACIONES_BASE` + `ConfiguracionesService.buscarValor` que
`POS_TOLERANCIA_ARQUEO` — un tenant ya existente sin la fila sembrada
cae al default hardcodeado, sin necesidad de backfill.

**Ausencias (7c, implementado)**: `Ausencia` — solicitud con flujo de
aprobación `SOLICITADA → APROBADA/RECHAZADA` (mismo patrón que
`EstadoCotizacion`), dos relaciones nombradas a `User`
(`solicitadoPorId`/`aprobadoPorId`, mismo patrón que
`TurnoCaja.cajeroId`/`cerradoPorId`). `POST /nomina/ausencias`
(`rrhh.editar`) crea siempre en `SOLICITADA`; `conGoceDeSueldo` tiene
un default por `tipo` (`INJUSTIFICADA` → `false`, todo el resto →
`true`) que el caller puede sobreescribir explícito.
`PATCH /nomina/ausencias/:id/estado` (`rrhh.aprobar`) exige que la
ausencia siga en `SOLICITADA` — no se puede re-aprobar/re-rechazar una
ya resuelta. Solo una ausencia `APROBADA` afecta algo más allá de este
registro — `conGoceDeSueldo: false` + `APROBADA` es lo que la Fase 7d
usa para prorratear el salario en nómina; `SOLICITADA`/`RECHAZADA`
quedan como historial sin ningún efecto.

**Tipos de ausencia configurables por tenant** (plan de integración
Cuadre, ítem G-2, alcance reducido a propósito): NO se reemplazó el
enum `TipoAusencia` por un catálogo libre — en RD los tipos de ausencia
son categorías fijas del Código de Trabajo, y `VACACIONES` es
legalmente especial (balance por antigüedad, ver más abajo), así que
"agregar tipos nuevos" no es una necesidad real del negocio. Lo que sí
es configurable por tenant es la REGLA de cada uno de los 6 valores del
enum: `TipoAusenciaConfig` (`@@unique([tenantId, tipo])`, sembrado con
las 6 filas al provisionar — `TIPOS_AUSENCIA_CONFIG_BASE`, y por
migración con `INSERT ... CROSS JOIN tenants` para los tenants ya
existentes, mismo patrón que `formas_pago`) guarda `maximoDiasPorAnio`
(nullable = sin tope), `conGoceDeSueldoPorDefecto` (reemplaza el mapa
hardcodeado `CON_GOCE_POR_DEFECTO`, que sigue viviendo en
`ausencias.service.ts` solo como fallback para un tenant sin fila
—no debería pasar nunca tras el backfill, pero es gratis no romper si
pasa—), `requiereAprobacion` y `activo`. `AusenciasService.crear()`
consulta la fila del tipo solicitado: rechaza con 400 si `activo:
false`; para cualquier tipo que NO sea `VACACIONES`, si
`maximoDiasPorAnio` está seteado, suma los días ya usados en el año
calendario de la fecha solicitada (`TiposAusenciaConfigRepository.
sumarDiasAprobadosEnAnio`, cuenta calendario simple, a diferencia de
`contarDiasNoDomingo` que es específico del cálculo legal de
vacaciones) y rechaza si excede el tope; si `requiereAprobacion:
false`, la ausencia se crea directo en `APROBADA` (auto-aprobada,
`aprobadoPorId` = quien la solicitó) en vez de `SOLICITADA`.
`VACACIONES` ignora `maximoDiasPorAnio` siempre — sigue el balance por
antigüedad de `calcularBalanceVacaciones` sin excepción;
`TiposAusenciaConfigService.actualizar()` fuerza ese campo a `null` en
cualquier `PATCH` sobre `VACACIONES`, para que no queden dos fuentes de
verdad compitiendo por el mismo límite. Panel propio en RRHH → "Tipos
de ausencia" (`TiposAusenciaConfigPanel.tsx`) — sin crear/eliminar,
solo edita las 6 filas fijas.

**Integración con Nómina y balance de vacaciones (7d, implementado —
última sub-fase de RRHH)**: `PeriodosNominaService.generarPeriodo()`
calcula, por cada empleado, los días de sus `Ausencia` `APROBADA` +
`conGoceDeSueldo: false` que se solapan con el período (recortados a
los límites del período si la ausencia empieza antes o termina
después), contando solo días que no sean domingo
(`contarDiasNoDomingo`, `vacaciones.util.ts`) — simplificación
consciente: no distingue contra `HorarioEmpleado`, para que el cálculo
de nómina no dependa de si RRHH configuró un horario. El descuento en
RD$ es `días * (salarioBrutoMensual / DIVISOR_SALARIO_DIARIO)`
(`23.83`, `nomina-config.ts`). `calcularRecibo()` resta
`descuentoAusencias` SOLO en el paso final de `salarioNeto` (igual que
`otrasDeducciones`) — la base de TSS/ISR sigue siendo el salario
mensual completo, cero riesgo de regresión al cálculo fiscal.

**Asiento contable — por qué `descuentoAusencias` NO se agrupa con
`otrasDeducciones`**: a diferencia de una deducción no fiscal (que sí
se le debe a alguien, por eso se acredita en `TSS e ISR por Pagar`),
un descuento por ausencia es salario que nunca se generó — el
empleado no trabajó esos días. `AsientosContablesService.generarDesdeNomina`
lo resta directo del débito a `Gastos de Nómina` (el costo laboral
real fue menor), no lo suma al crédito de `TSS e ISR por Pagar` — si
se hiciera así, el asiento quedaría descuadrado (crédito > débito) en
cualquier período con alguna ausencia sin goce. Verificado
manualmente: período real con 2 días de ausencia sin goce sobre un
salario de RD$35,000 generó un asiento con débito = crédito =
RD$37,379.03 exactos.

**Balance de vacaciones** (`vacaciones.util.ts`,
`calcularBalanceVacaciones`): Ley 16-92 Art. 177-184 — 14 días
laborables por año de servicio CUMPLIDO (meses parciales del año en
curso no acumulan), pagados a 14 días de salario si <5 años de
antigüedad o 18 si ≥5 (Art. 178 — el pago sube, no los días de
descanso). `GET /nomina/empleados/:id/balance-vacaciones` (`rrhh.ver`)
lo expone; `AusenciasService.crear()` lo usa para rechazar con 400 una
solicitud `VACACIONES` que exceda el balance disponible. **Límites
conscientes, documentados y no resueltos en esta fase**: (1) el balance
corre de por vida desde `fechaIngreso`, nunca resetea por año
calendario — no se modela vencimiento anual de días no tomados; (2) el
pago monetario especial a 18 días de salario (vs. 14) para empleados
con ≥5 años NO se liquida automáticamente — `diasPagoPorAntiguedad` es
solo informativo, calcularlo/pagarlo queda manual; (3) la incapacidad
por enfermedad (días 1-3 sin subsidio TSS, ver Ley 87-01 Art. 140) no
tiene regla automática — `conGoceDeSueldo` para `ENFERMEDAD` es una
decisión editable por quien registra la ausencia, no una regla legal.

Con esto, Fase 7 (RRHH) de la adopción de Cuadre queda completa:
Horarios (7a) → Asistencia (7b) → Ausencias (7c) → integración con
Nómina + vacaciones (7d).

**Catálogo de Puestos (plan de integración Cuadre, ítem G-8)**: `Puesto`
(`backend/src/puestos/`, módulo propio) es un catálogo plano tenant-
scoped, mismo molde que `ListasPrecioModule`/`CategoriasClienteModule`
(crear/listar/actualizar, sin `eliminar` — se desactiva). `Empleado.
puestoId` es puramente aditivo: `Empleado.cargo` (texto libre) NO se
tocó, sigue siendo lo que `EmpleadosRepository.listarVendedores`
resuelve como "Vendedor" (`contains`, insensitive) para `GET /pos/
vendedores` — reemplazarlo por una FK habría roto esa búsqueda sin
ningún beneficio real. `GET /nomina/empleados?puestoId=...` filtra el
listado; el filtrado de nómina por puesto que mencionaba originalmente
este ítem queda fuera de alcance (no hay ningún caso de uso concreto
todavía que lo pida).

**Calendario de feriados (ítem G-5)**: `Feriado` (`backend/src/
feriados/`) es otro catálogo plano tenant-scoped — `nombre`, `fecha`,
`recurrenteAnual` (si se repite cada año, ignorando el año al comparar,
o es puntual de esa fecha exacta), `activo`. Deliberadamente **sin
ningún efecto automático todavía** en tardanza/horas extra/nómina — es
el catálogo puro que describía la comparación original con Cuadre;
usarlo para, por ejemplo, no contar tardanza en un día feriado, sería
una funcionalidad nueva que amerita su propia decisión de alcance.

## Sucursales

`backend/src/sucursales/` (Fase 8 de adopción de Cuadre — 8a, modelo y
gestión). Antes de esta fase, `Bodega` (`backend/prisma/schema.prisma`)
ya funcionaba de facto como "local físico" (tiene `direccion`, y
`Factura`/`Remision`/`TurnoCaja`/`Stock`/`MovimientoInventario`/`Lote`/
`DevolucionCompra` ya se atan a una bodega) pero sin ningún concepto de
agrupación comercial ni gestión propia (vivía embebida como cards
dentro de `Inventario.tsx`).

**`Sucursal` agrupa 1+ `Bodega`** (decisión explícita del usuario, no
renombrar/fusionar Bodega) — el caso común (1 sucursal = 1 bodega)
sigue siendo igual de simple, pero un local grande puede tener varias
bodegas internas (piso de venta + depósito). `Bodega.sucursalId` es
requerido; la migración (`20260821090000_sucursales`) hizo el backfill
a mano (mismo patrón 3 pasos que `20260819080000_categorias`): creó una
"Sucursal Principal" por tenant que ya tuviera ≥1 bodega y le colgó
todas sus bodegas existentes, preservando el comportamiento de hoy sin
perder ninguna.

**Sin gateo por plan**: `SucursalesController` no lleva
`@RequiereModulo` — Sucursales no es un módulo activable/desactivable
por plan, es plomería de ubicación compartida (mismo criterio que
Contabilidad/Contactos/Reportes). Permisos nuevos `sucursales.ver`/
`sucursales.editar`.

**Campos comerciales separados de `direccion`**: `nombreComercial`/
`telefono`/`ciudad` son campos propios de `Sucursal` (no reutilizados
de `Bodega.direccion`, que sigue siendo un `String?` libre) — a
diferencia de Bodega, que solo permite editar `formatoImpresion` tras
crearla, `Sucursal` tiene edición completa de todos sus campos desde
el día uno.

**Validación IDOR-safe al crear una Bodega**: `InventarioService.crearBodega`
valida que el `sucursalId` recibido pertenezca al tenant actual (vía
`SucursalesRepository.buscarPorId`, que lanza 404 automático — mismo
patrón que `HorariosService`/`AsistenciaService` validando `empleadoId`
en Fase 7) antes de colgarle una bodega — sin esto, cualquier
`sucursalId` de otro tenant adivinado permitía crear una bodega
"huérfana" apuntando a una sucursal ajena.

**Asignación de sucursales a usuarios (8b, implementado)**:
`UsuarioSucursal` (`userId, sucursalId`) es una copia exacta del patrón
`UserRole` — tabla pivote sin `tenantId` propio (no entra en
`TENANT_SCOPED_MODELS`, igual criterio que `UserRole`).
`PUT /admin/usuarios/:id/sucursales` (`admin.usuarios`, mismo permiso
que ya gatea edición de usuarios) reemplaza el set completo (borrar y
recrear, mismo patrón que `PUT /nomina/empleados/:id/horario` de Fase
7a), validando cada `sucursalId` contra el tenant antes de crear las
filas (mismo patrón IDOR-safe que `InventarioService.crearBodega`).
**Sin ninguna sucursal asignada = el usuario puede elegir/ve TODAS las
del tenant** — default permisivo deliberado: esta fase no agrega ningún
guard que restrinja acceso (eso es Fase 9, PIN + permisos por
sucursal), así que un usuario recién creado no queda bloqueado de nada
por no tener asignación explícita todavía.

**Selector de sucursal activa (8c, implementado)**:
`GET /sucursales/mias` (autoservicio, sin permiso — mismo criterio que
`AsistenciaController.miEstadoHoy`) devuelve las sucursales asignadas
al usuario logueado, o TODAS si no tiene ninguna (mismo default
permisivo de 8b). `SucursalActivaContext` (`frontend/src/contexts/`)
es un híbrido entre `AuthContext` (trae la lista real vía `useQuery`) y
`ThemeContext` (persiste la ELECCIÓN en `localStorage`, key
`sol_sucursal_activa`, como efecto secundario del cambio de estado,
igual mecanismo que `sol_tema`) — si la sucursal guardada ya no está en
la lista vigente, cae a la primera disponible. Puramente UX: no
restringe nada por sí solo (Fase 9 le da un enforcement real).

Nuevo molecule `SelectorBodega` (`frontend/src/components/molecules/`)
consolida el `<Select>` de bodega que estaba duplicado casi idéntico en
Facturación y Compras (2 lugares) — cuando hay una sucursal activa,
acota las opciones a sus bodegas. **Excepción deliberada**: el selector
de bodega DESTINO en "Transferir stock" (`Inventario.tsx`) NO usa
`SelectorBodega` — transferir stock entre sucursales distintas es un
caso de uso legítimo (ej. surtir una sucursal nueva desde el depósito
principal), así que acotarlo a la sucursal activa sería contraproducente
ahí. El selector de bodega en `AbrirTurnoForm` (POS) tampoco usa el
molecule nuevo — ya recibe `bodegas` por prop desde sus dos llamadores
(`Pos.tsx`, `TurnosCajaTable.tsx`, que también las usan para mostrar
nombres en tablas), así que solo se le agregó el filtro por sucursal
activa internamente, sin duplicar el fetch.

**Reportes/Dashboard filtrables por sucursal (8d, implementado — última
sub-fase de Sucursales)**: `sucursalId` opcional en `GET
/reportes/dashboard` y `GET /reportes/inventario` (+ su `/exportar`) —
se resuelve a la lista de `bodegaId` de esa sucursal
(`ReportesRepository.bodegaIdsDeSucursal`) y filtra
`ventasHoyTotal`/`facturasHoyCantidad`/`productosStockBajo` en el
dashboard, y el detalle de stock en el reporte de inventario. La clave
de caché de Redis incorpora `sucursalId` (o `'todas'`) para no servir
un resultado filtrado a quien pidió el total o viceversa.

**Fuera de alcance, documentado**: `ordenesCompraPendientes` sigue
siempre tenant-wide — `OrdenCompra` no tiene `bodegaId` propio (solo su
`RecepcionCompra` lo tiene, una vez recibida), así que no hay forma de
filtrarla por sucursal sin un cambio estructural que nadie pidió; el
frontend lo aclara con una nota bajo los KPIs cuando hay un filtro
activo. `/reportes/compras` y los reportes fiscales DGII (606/607/608/
IT-1/retenciones) tampoco ganan filtro — son declaraciones legales
tenant-wide, filtrarlos por ubicación no tiene sentido regulatorio.

Con esto, Fase 8 (Sucursales) de la adopción de Cuadre queda completa:
modelo y gestión (8a) → asignación de usuarios (8b) → selector de
sucursal activa (8c) → reportes filtrables (8d). Fase 9 (PIN + permisos
por sucursal) es la que convierte la asignación de 8b en un límite de
acceso real.

### Fase 9 — PIN de confirmación + enforcement real de permisos por sucursal

Última fase de adopción de Cuadre. Dos piezas independientes que
comparten fase por tocarse en los mismos endpoints:

**Enforcement real de acceso por sucursal**: hasta acá (Fase 8), la
asignación de `UsuarioSucursal` solo alimentaba la UX (selector de
sucursal activa, filtros de reporte) — cualquier usuario podía igual
facturar/ajustar/transferir/recibir/abrir turno contra la bodega de una
sucursal que no tenía asignada. `SucursalesRepository.usuarioPuedeOperar
(userId, sucursalId)` (y su variante `EnTx`) resuelve el mismo default
permisivo de 8b (0 sucursales asignadas = puede operar cualquiera) pero
ahora se usa para BLOQUEAR, no solo para filtrar: `InventarioService`
gana un helper `validarAccesoSucursal` (privado) invocado desde
`validarPertenencia` cuando el llamador pasa `userId` — los llamadores
de ESCRITURA (`verificarYDescontarStock(EnTx)`, `entradaStock(EnTx)`,
`ajustarStock`, `transferirStock`) lo pasan; los de LECTURA (`kardex`,
`listarStockPorBodega`, etc.) no, así que la lectura/reportes se quedan
exactamente como en Fase 8 (filtro UX, sin bloquear — decisión
deliberada, no un olvido). `InventarioService.validarAccesoBodega
(bodegaId, userId)` es la variante pública (resuelve bodega + valida
acceso en un solo paso) para servicios de otros módulos que no pasan por
`validarPertenencia`: `FacturacionService.crear()`/`anular()` (cubre
automáticamente POS, que reusa `crear()`, y la conversión de
Cotizaciones/Remisiones a factura — ninguno de los tres necesita su
propio chequeo), `ComprasService.recibir()`/`devolver()`, y
`PosService.abrirTurno()`. **`transferirStock` exige acceso a las DOS
sucursales tocadas** (origen y destino), no solo una — a diferencia del
selector de UI de Fase 8c (que sí permite elegir cualquier bodega
destino como caso de uso legítimo), el usuario que EJECUTA la
transferencia necesita estar autorizado en ambos extremos; alguien que
mueve stock legítimamente entre locales (ej. un gerente regional)
simplemente tiene las dos sucursales asignadas.

**PIN de confirmación**: `User` gana `pinHash`/`pinIntentosFallidos`/
`pinBloqueadoHasta` (nullable — sin PIN configurado, no-op total, mismo
default permisivo). Autoservicio vía `PUT`/`DELETE /auth/mi-pin`
(requiere la contraseña completa para fijar/eliminar el PIN corto,
mismo criterio que cambiar contraseña en otros sistemas) — sin endpoint
de "cambiar" directo: para reemplazar un PIN ya configurado, primero se
elimina y después se configura uno nuevo. `AuthService.verificarPin
(userId, pin?)` bloquea 15 minutos tras 5 intentos fallidos consecutivos
(un PIN de 4-6 dígitos sin ningún freno de fuerza bruta sería un hueco
real, dado que gatea acciones como anular facturas) — **lanza
`ForbiddenException` (403), nunca `UnauthorizedException` (401)**: el
usuario ya está autenticado con un JWT válido en este punto, y el
interceptor global de axios del frontend trata cualquier 401 como
"sesión vencida" y desloguea sola — un PIN incorrecto con 401 cerraba
la sesión en vez de mostrar el error inline (bug real, encontrado y
corregido durante la verificación manual de esta fase).

Acciones gateadas por PIN (parámetro `pin?` opcional al final de la
firma existente de cada método, sin romper ningún call site):
`FacturacionService.anular()` (siempre, si hay PIN configurado);
`PosService.cerrarTurno()` solo cuando la diferencia de arqueo supera
la tolerancia configurada O se cierra el turno de otro cajero (un
cierre normal del propio turno sin diferencia, el caso más frecuente,
no pide nada); `InventarioService.ajustarStock()` solo cuando
`cantidad < 0` (salida/merma — riesgo real de encubrir faltantes; una
entrada positiva no lo pide). **Fuera de alcance, deliberado**: el
descuento manual por línea de factura (`linea.descuento`) NO se gatea
con PIN — es una operación rutinaria de todos los días en POS/
Facturación, forzar PIN en cualquier venta con descuento sería fricción
constante en vez de una confirmación excepcional.

Frontend: molecule `CampoPin` (`frontend/src/components/molecules/`) se
renderiza solo si `usuario.tienePin` (viaja en el login, igual criterio
que `modulosActivos` — solo UX, la validación real es 100% del backend)
y se reusa en los 3 formularios de arriba; no se marca `required` vía
HTML porque el backend solo lo exige en ciertas condiciones que no
siempre son calculables de antemano en el formulario (ej. si el turno
es ajeno). `ModalMiPin` (`frontend/src/components/organisms/`, acción
"Mi PIN" en el header) es la pantalla de autoservicio.

### D-1 — Segunda capa de autorización (opcional, complementa el PIN)

Plan de integración Cuadre, ítem D-1: el PIN de Fase 9 es 100%
autoservicio — cualquiera que conozca el PIN de un usuario puede
reconfirmar sin que un tercero real se entere. Cuadre resuelve esto con
un código de un solo uso enviado por EMAIL a un SUPERVISOR real (no el
mismo cajero) — decisión confirmada con el usuario: toggle simple por
tenant, sin umbral de monto (a diferencia de un modelo con "solo si la
operación supera RD$X"), y se SUMA al PIN, no lo reemplaza (capa 1 =
PIN autoservicio, capa 2 = este código de un tercero).

**Modelo** (`backend/src/autorizaciones/`, módulo propio):
`CodigoAutorizacion` (tenant-scoped) — `tipo`
(`ANULACION_FACTURA`/`DEVOLUCION_POS`), `referenciaId` (la Factura a
anular, o la Factura original a devolver — sin FK propia porque el
`tipo` decide de qué tabla es el id, mismo criterio que
`referenciaTipo`/`referenciaId` de `MovimientoInventario`), `codigoHash`
(bcrypt, igual que el PIN), `expiraEn` (5 minutos), `intentosFallidos`
(máx. 5, después hay que pedir uno nuevo — a diferencia del PIN, que
bloquea 15 minutos, acá el código en sí queda inválido porque está
atado a una operación puntual, no a una sesión de login).

**Resolución del destinatario**
(`AutorizacionesRepository.resolverDestinatarios`, decisión confirmada
con el usuario): primero los usuarios ASIGNADOS a la sucursal de la
operación (`UsuarioSucursal`, Fase 8) que además tengan `pos.supervisar`
— si ese conjunto está vacío (sucursal sin encargado asignado, u
operación sin sucursal resoluble), cae a TODOS los `Admin Total` del
tenant. El código se manda por email a TODOS los del conjunto elegido
(no solo al primero) — como el sistema no puede detectar si un
encargado físicamente "no está en el lugar", mandarle a todos los
elegibles es el equivalente práctico: cualquiera que esté disponible
puede usar el mismo código.

**Flujo** (mismo patrón en Facturación y POS): `POST .../solicitar-autorizacion`
invalida cualquier código pendiente anterior para esa misma
referencia (`AutorizacionesRepository.invalidarPendientes` — evita que
queden dos códigos "vigentes" a la vez y no quede claro cuál vale),
genera uno nuevo, lo manda por email (`EmailChannel.enviar()`
DIRECTO, no vía `NotificacionesService`/`NotificacionPlantilla` — mismo
criterio que `AuthService.olvidePassword`: un código de seguridad no
puede depender de que el tenant haya configurado una plantilla
personalizable) y responde `{ expiraEn, enviadoA }` con los emails
OFUSCADOS (`he***@ejemplo.com`, nunca el email completo en la
respuesta HTTP — mismo criterio de no filtrar información que
`olvidePassword`). El endpoint de la acción real
(`POST /facturas/:id/anular`, `POST /pos/devoluciones`) gana
`codigoAutorizacion?` opcional; `FacturacionService.anular()`/
`PosService.registrarDevolucion()` llaman a
`AutorizacionesService.verificar()` DESPUÉS del PIN (si el tenant
activó `Configuracion.AUTORIZACION_2FA_ANULAR`/`_DEVOLUCION` —
`ConfiguracionesService.buscarValor(..., 'false')`, sin sembrar en
`CONFIGURACIONES_BASE`, default apagado — no rompe a ningún tenant
existente el día del deploy).

**Frontend**: `usuario.requiereAutorizacionAnular`/
`requiereAutorizacionDevolucion` viajan en el login (mismo criterio que
`tienePin`/`modulosActivos` — solo UX, la validación real es 100% del
backend). Molecule `CampoCodigoAutorizacion`
(`frontend/src/components/molecules/`) encapsula el flujo completo
("Solicitar código" → countdown de expiración → input de 6 dígitos,
mismo patrón que la pantalla real de Cuadre confirmada en la
auditoría) y se reusa en `ModalAnularFactura` (`FacturasTable.tsx`),
`ModalAnularVenta` y `ModalDevolucion` (`TurnoCajaDetalle.tsx`). **Bug
preexistente encontrado y corregido de paso**: `ModalAnularVenta` (POS)
nunca mandaba `pin` al backend — un cajero con PIN configurado no podía
anular ventas desde el POS sin que el backend rechazara con 403 "PIN
incorrecto" (`pin` llegaba siempre `undefined`); se agregó `CampoPin`
ahí también, igual que ya tenía `ModalAnularFactura` (Facturación
general). Panel `AutorizacionesPanel.tsx` (Admin → Facturación →
Autorizaciones) con los 2 toggles, excluidos de la tabla genérica
`ConfiguracionesPanel.tsx` por ser booleanos con checkbox propio (mismo
criterio que `DOCUMENTO_LOGO`/`DOCUMENTO_NOTA_PIE` del ítem H-3).

## POS (punto de venta)

`backend/src/pos/` es una capa delgada sobre Facturación: no duplica
NCF/ITBIS/descuento de stock, solo agrega el concepto de **turno de
caja** (`TurnoCaja`) y llama a `FacturacionService.crear()` igual que
Cotizaciones/Remisiones. **Sin modo offline en v1** — cada acción
(abrir turno, vender, cerrar) es una llamada HTTP normal; no hay cola
local ni sincronización diferida, así que el POS requiere conectividad
para operar (ver "Fuera de alcance" abajo).

**PWA instalable** (plan de integración Cuadre, ítem F-8):
`frontend/public/manifest.webmanifest` + `sw.js` habilitan "instalar
app" en el navegador (ícono en escritorio/pantalla de inicio, ventana
sin barra de URL) — el Service Worker es deliberadamente SIN caché
(`event.respondWith(fetch(event.request))`, siempre red) para no
contradecir el "sin modo offline" de arriba: cachear respuestas
serviría datos viejos al POS sin que el cajero lo note. Los íconos
(`icon.svg`/`icon-maskable.svg`) son SVG, no PNG — un placeholder con
la paleta `sol` del proyecto; reemplazarlos por assets de marca reales
es la extensión natural cuando el tenant tenga un logo propio.

**"Mensaje a cajas"** (plan de integración Cuadre, ítem J-3): broadcast
de texto a todos los terminales POS del tenant — en **Redis, no
Postgres** (`PosService.publicarMensajeCajas`/`obtenerMensajeCajas`/
`borrarMensajeCajas`, clave `pos:mensaje-cajas:{tenantId}`, TTL de 8h)
porque es un aviso efímero (turno a turno), no un dato de negocio que
necesite historial ni aislamiento por sucursal — el TTL evita que quede
"pegado" si un supervisor olvida borrarlo. Sin WebSockets/SSE (no hay
esa infraestructura en el proyecto): `MensajeCajasBanner.tsx` hace
polling cada 30s vía React Query (`refetchInterval`) — con un desfasaje
de hasta 30s entre publicar y que lo vea el cajero, aceptable para un
aviso no crítico. `POST`/`DELETE /pos/mensaje-cajas` piden
`pos.supervisar`; `GET` solo pide `pos.ver` (cualquier cajero con turno
activo debe poder verlo).

- **`POST /pos/turnos` (abrir)**: solo puede haber **un turno `ABIERTO`
  por bodega a la vez** — `PosService.abrirTurno` lo valida en código
  (no hay una constraint de DB para "a lo sumo un ABIERTO", porque eso
  depende del `estado`, no de una combinación fija de columnas).
- **`POST /pos/ventas`**: toma la `bodegaId` **del turno**, no del
  request — evita que una venta se registre contra una bodega distinta
  a la de la caja que la cobra. Como reutiliza
  `FacturacionService.crear()` tal cual, la venta **ya emite
  `factura.creada`** y por lo tanto **ya genera su asiento contable
  automático** (ver la sección de Contabilidad) sin ningún código
  adicional — es el mismo beneficio que ya tenían Cotizaciones/
  Remisiones al convertir. `tipoFactura` (plan de integración Cuadre,
  ítem F-2) default `CONTADO` si se omite — antes de este ítem era
  siempre `CONTADO` sin excepción ("el POS no vende a crédito"); ahora
  el cajero puede elegir `CREDITO` (produce B01/Crédito Fiscal en vez de
  B02/Consumo, vía `NCF_POR_TIPO`) igual que en Facturación — la suma de
  `pagos` sigue teniendo que cubrir el total exacto sin importar cuál
  se elija, así que una venta de POS con `tipoFactura: 'CREDITO'`
  termina igual `PAGADA` de inmediato, la diferencia es solo el tipo de
  NCF emitido, no si se cobra ahora o después (ver B-1 para
  `tipoComprobanteEspecial`, también soportado acá). El selector vive
  junto al de cliente en `TurnoCajaDetalle.tsx`, que también ahora tiene
  un botón "+ Nuevo cliente" inline (alta rápida sin salir de la venta,
  mismo criterio que `NuevoClienteInline` de Facturación).
- **`Caja` — restricción de catálogo por terminal (ítem E-7)**:
  `backend/src/cajas/` (`Caja`, tenant-scoped, pertenece a UNA `Bodega` —
  decisión confirmada con el usuario) modela una terminal física de POS,
  distinta de `Bodega` (el local) y de `TurnoCaja` (una jornada de un
  cajero). `TurnoCaja.cajaId` es **opcional** — sin elegir una Caja al
  abrir el turno, el POS funciona exactamente igual que antes de este
  ítem, sin ninguna restricción (default permisivo, mismo criterio que
  `UsuarioSucursal` sin asignaciones). Con una Caja asignada,
  `PosService.registrarVenta()` llama `CajasService.
  validarLineasPermitidas(cajaId, productoIds)` ANTES de tocar
  `FacturacionService.crear()` — **lista blanca combinada** (decisión
  confirmada con el usuario): `CajaCategoria` OR `CajaProducto`; sin
  ninguna fila en ninguna de las dos tablas, la Caja vende el catálogo
  completo; con al menos una, un producto es vendible si su categoría
  está en `CajaCategoria` O el producto mismo está en `CajaProducto`.
  **La restricción es exclusiva del checkout de POS** (decisión
  confirmada con el usuario) — Facturación directa, Cotizaciones y
  Remisiones nunca pasan por esta validación, porque "Caja" es
  conceptualmente una terminal de venta rápida, no un concepto de
  facturación general. `CajaProductoFavorito` es independiente de la
  restricción — solo alimenta accesos rápidos en la grilla del POS
  (frontend), nunca bloquea nada. `CajaCategoria`/`CajaProducto`/
  `CajaProductoFavorito` son tablas "hija" sin `tenantId` propio (mismo
  patrón que `ComponenteCombo`) — su aislamiento depende de llegar
  siempre vía una `Caja` ya resuelta contra el tenant.
  **Fuera de alcance, a propósito**: el "Print Service" de Cuadre
  (impresión ESC/POS local por Caja) es el ítem F-9, deliberadamente
  separado — contradice la arquitectura "sin agente local" ya
  establecida (ver "Impresión multi-formato" más abajo) y necesita su
  propia conversación antes de siquiera
  evaluarse. Migración `20260830090000_cajas`.
- **`Factura.formaPagoId`/`Factura.turnoCajaId`** son nullable y
  **solo los llena una venta de POS** — el resto de la facturación
  (venta normal desde el módulo de Facturación, conversión de
  cotización/remisión) los deja `null`. `FacturacionService.crear()`
  acepta un tercer parámetro opcional (`{ formaPagoId, referenciaPago,
  turnoCajaId }`) para esto, sin tocar `CrearFacturaDto` (que sigue
  validando solo lo que la ruta HTTP de Facturación necesita).
- **`POST /pos/turnos/:id/movimientos`**: entradas/salidas de efectivo
  que NO son una venta (retiro para gasto menor, ingreso de vuelto
  adicional). Las ventas ya se contabilizan solas vía
  `Factura.turnoCajaId` — no generan una fila en `MovimientoCaja`.
- **`POST /pos/turnos/:id/cerrar`**: `montoEsperado = montoInicial +
  Σ(ventas cuya `FormaPago.esEfectivo` de este turno) + Σ(entradas) -
  Σ(salidas)`; `diferencia = montoFinalContado - montoEsperado`. Ventas
  con una forma de pago que no es efectivo (tarjeta/transferencia/etc.)
  no se cuentan en el efectivo esperado (ese dinero nunca pasó por la
  caja física).
- **Arqueo: quién abre, quién cierra, y la tolerancia.** `TurnoCaja`
  guarda `cajeroId` (quien lo abrió) y `cerradoPorId` (quien lo cerró) —
  dos relaciones distintas a `User` (`cerradoPor` usa el nombre de
  relación explícito `"TurnoCajaCerradoPor"` porque Prisma ya tiene la
  relación por defecto vía `cajeroId`). Por defecto **solo el cajero que
  abrió puede cerrarlo**; alguien con el permiso `pos.supervisar` puede
  cerrar el turno de cualquier cajero (`PosService.cerrarTurno` lo valida
  en código, antes de calcular el arqueo). Si `|diferencia|` supera la
  tolerancia configurada del tenant (`Configuracion.POS_TOLERANCIA_ARQUEO`,
  default RD$50 — ver `CONFIGURACIONES_BASE`), el cierre exige
  `justificacionDiferencia`; es la primera `Configuracion` que el backend
  efectivamente lee para una regla de negocio (el resto, como
  `ITBIS_GENERAL`/`RETENCION_ISR_TASA`, son solo de referencia, nunca
  consumidas programáticamente — `ConfiguracionesService.buscarValor`
  cae a un default si el tenant todavía no tiene la clave sembrada).
  `GET /pos/turnos` admite filtrar por `cajeroId`/`estado`/`desde`/`hasta`,
  y `GET /pos/cajeros` lista los cajeros distintos con turnos — sin
  requerir el permiso `admin.usuarios` que protege `GET /admin/usuarios`.

**Cierres de caja: estado PENDIENTE_REVISION, desglose por forma de
pago, y reporte-dashboard** (plan de integración Cuadre, ítem E-6): 3
gaps reales confirmados contra la app real de Cuadre. (1)
`EstadoTurnoCaja` ganó `PENDIENTE_REVISION` — cuando `|diferencia|`
supera la tolerancia, `PosService.cerrarTurno()` ya NO cierra directo a
`CERRADO` (aunque venga con `justificacionDiferencia`): queda
`PENDIENTE_REVISION` hasta que alguien con `pos.supervisar` lo confirma
vía `PATCH /pos/turnos/:id/revisar` (`PosService.revisarTurno`, guarda
`revisadoPorId`/`revisadoEn`) — un tercer estado de auditoría, no solo
un campo de texto libre. (2) El resumen del cierre (`TurnoCajaDetalle.tsx`)
antes solo mostraba `montoEsperado`/`diferencia` (calculados SOLO sobre
efectivo, ver arriba); `DesglosePorFormaPago` agrupa
`Factura.pagosVenta` de todas las facturas EMITIDA del turno por
`FormaPago` (el `select` de `PosRepository`'s `INCLUDE_TURNO` ganó
`formaPago.id`/`nombre` — antes solo `esEfectivo` — para que el
frontend pueda agrupar sin un endpoint nuevo). (3)
`GET /pos/turnos/reporte-cierres` (`PosRepository.reporteCierres`) es
un reporte-dashboard nuevo — 4 agregados (Total Ventas + cantidad de
sesiones, Sobrantes, Faltantes, Diferencia Total + exactas) sobre
turnos `CERRADO`/`PENDIENTE_REVISION` en un rango — los únicos con
`diferencia` calculada (`ABIERTO` la tiene `null`). "Total Ventas" suma
`Factura.total` (todas las formas de pago) de esos turnos — NO
`montoEsperado`, que es específico de efectivo. Panel
`CierresCajaDashboard.tsx`, visible en `/pos` solo con
`pos.supervisar`. Migración `20260826120000_turno_caja_pendiente_revision`
(`ALTER TYPE ... ADD VALUE` sobre `EstadoTurnoCaja`, mismo patrón que
`OrigenAsiento` en la Fase 5 de cierre de período contable).

**Fuera de alcance deliberadamente**: modo offline/sincronización
diferida (de ahí el nombre de esta sección — es la razón de ser del
"sin offline en v1"), pagos con tarjeta procesados de verdad (elegir la
forma de pago "Tarjeta" solo registra la intención, no integra una
pasarela), y pagos divididos (una venta usa una sola `FormaPago`, no
un mix efectivo+tarjeta en la misma factura). La impresión de tickets sí
está cubierta — ver la sección siguiente.

### Formas de pago (catálogo configurable, reemplaza el enum fijo)

`backend/src/formas-pago/` — antes `Factura.metodoPago`/`Pago.metodoPago`
eran un enum fijo (`EFECTIVO`/`TARJETA`/`TRANSFERENCIA`); ahora son
`FormaPago`, un catálogo **tenant-scoped** (`formas_pago`, sembrado con 6
valores por defecto en `TenantsRepository.crearConProvisioning` —
`FORMAS_PAGO_BASE`) que el admin edita desde `/admin` → Facturación →
"Formas de pago" (`FormasPagoPanel.tsx`). `MetodoPago` (el enum) se
mantiene en el schema **solo para `PagoPlataforma`** (facturación de la
plataforma a sus tenants, concepto no relacionado) — ver la sección de
Suscripción/facturación de plataforma en el `CLAUDE.md` raíz.

- **`esEfectivo`** marca cuál `FormaPago` cuenta como efectivo físico
  para el arqueo de POS — a lo sumo una por tenant. La exclusividad se
  aplica en el service (`FormasPagoService.crear()/actualizar()` llaman
  `FormasPagoRepository.desmarcarEfectivoDeOtras()` antes de escribir
  cuando `esEfectivo: true`), no con una constraint de DB.
- **`requiereReferencia`** es solo informativo para el frontend (mostrar
  un campo de referencia); el backend no lo valida al recibir
  `referencia`/`referenciaPago`.
- **`GET /formas-pago`** no tiene `@Permissions` a propósito — cualquier
  usuario autenticado que registre un cobro/venta (POS, Cobranza,
  Compras) necesita leer el catálogo, no solo quien lo administra.
  `POST`/`PATCH /formas-pago/:id` sí exigen `admin.configuracion`.
- **`formaPagoId` es una FK cliente-suministrada** — `PosService.
  registrarVenta()` y `PagosService.registrarPagoFactura()/
  registrarPagoOrdenCompra()` la validan con `FormasPagoRepository.
  buscarPorId()` (tenant-scoped, 404 si no pertenece al tenant) antes de
  usarla en cualquier `create`, siguiendo el mismo patrón de
  prevención de IDOR ya documentado para tablas hijas.
- **Migración de datos**: `20260819040000_formas_pago` sembró el
  catálogo para tenants ya existentes y migró cada `Factura`/`Pago` con
  `metodoPago` no nulo a la `FormaPago` equivalente por nombre, antes de
  dropear la columna del enum.

### UX del cajero: carrito, cliente por defecto, y anulación en el mismo flujo

`TurnoCajaDetalle.tsx` arma la venta como un carrito local (múltiples
líneas antes de cobrar, cada una pidiendo su precio vigente a
`GET /precios/:productoId`) y llama `POST /pos/ventas` una sola vez con
todo el arreglo — el backend ya soportaba `lineas[]`, así que esto es
puramente frontend. Cliente/Producto usan el nuevo
`ComboboxBusqueda` (`frontend/src/components/molecules/ComboboxBusqueda/`)
en vez del `<select>` nativo truncado a 100 registros, contra los
mismos endpoints paginados que ya existían (`/clientes?busqueda=`,
`/productos?busqueda=`).

**Cliente "Consumidor Final"**: cada tenant tiene un `Cliente` singleton
marcado `esConsumidorFinal: true` (sembrado en
`TenantsRepository.crearConProvisioning`, backfill en
`backend/scripts/backfill-consumidor-final.ts` para tenants previos),
resuelto vía `GET /clientes/consumidor-final` y precargado por defecto
al abrir el carrito de POS — el cajero puede cambiarlo a un cliente
real buscándolo. Se eligió esto en vez de volver `Factura.clienteId`
nullable para no tocar reportes/facturación que asumen un cliente
siempre presente.

**Anulación/devolución desde POS**: reutiliza `POST /facturas/:id/anular`
tal cual (mismo flujo que Facturación) — no hay endpoint ni lógica
nueva. El rol `Vendedor` ahora incluye `facturacion.anular` en
`ROLES_BASE` (antes solo lo tenían roles de supervisión), propagado a
tenants existentes con el `permisos:backfill` genérico. Una venta
anulada dentro de un turno abierto deja de contar en el efectivo
esperado del cierre porque `PosService.cerrarTurno` ya filtraba por
`estado: 'EMITIDA'`.

**Vendedor solo vende por POS — nunca por Facturación directa.** Antes
`Vendedor` también tenía `facturacion.crear/ver/cobrar`, así que veía
"Facturación" en el menú y podía cobrar una venta en efectivo ahí
mismo — una venta que **no queda amarrada a ningún turno** y por lo
tanto nunca entra al arqueo de caja (un hueco real de control de
efectivo, no solo de UX). Es el mismo patrón que separan Odoo/Lightspeed:
el cajero solo opera dentro de una sesión de caja, la app de
facturación/contabilidad de oficina es otra pantalla para otro rol.
Arreglado quitándole a `Vendedor` `facturacion.crear/ver/cobrar` — sin
`facturacion.ver` el ítem "Facturación" del sidebar (gateado en ese
mismo permiso) deja de aparecer solo, sin tocar `Sidebar.tsx`. Como
`GET /facturas/:id/pdf`/`/imprimir` (el botón "Imprimir recibo" dentro
del turno) también estaban gateados en `facturacion.ver`, se separó un
permiso nuevo **`facturacion.imprimir`** solo para esos dos endpoints —
`Vendedor` lo tiene sin `facturacion.ver`, y los roles que ya
imprimían/veían facturas (Admin Total, Gerente, Contador, Auditor)
lo suman para no perder esa capacidad. Migrar tenants ya provisionados
necesitó dos scripts: `permisos:backfill` (genérico, solo agrega lo que
falta) para sumar `facturacion.imprimir` donde corresponde, y un
one-off `ajustar-permisos-vendedor:migrar`
(`backend/scripts/ajustar-permisos-vendedor-pos.ts`) para quitarle a
`Vendedor` los tres permisos que ya no debe tener — el backfill genérico
es deliberadamente aditivo (nunca borra), así que remover un permiso de
`ROLES_BASE` siempre va a necesitar un script puntual como este.

**Aterrizaje directo en POS.** En Lightspeed/Square/Odoo el patrón no es
"recomendable" abrir turno, es un bloqueo duro — "sales can be recorded
only when a session is active" — y el login del cajero termina directo
en esa apertura, no en un dashboard genérico. `AuthContext.
usaPosComoInicio(usuario)` (`pos.editar` sin `facturacion.ver` — hoy la
firma de Cajero Y de Supervisor de Caja, ninguno de los dos tiene
`reportes.ver` así que el Dashboard les quedaría vacío) decide a dónde
manda `Login.tsx` al autenticarse. Dentro de `Pos.tsx`, un criterio más
angosto — `esCajeroPuro` (lo mismo, pero además SIN `pos.supervisar`) —
decide qué vista se muestra: un Cajero puro va a `PosCajero` (sin la
tabla de turnos de otros cajeros, no le sirve de nada); un Supervisor de
Caja o Admin/Gerente ve la `TurnosCajaTable` completa. Un Cajero puro
busca directo si YA tiene un turno `ABIERTO` propio (`GET /pos/turnos?
cajeroId=<yo>&estado=ABIERTO`) y si no, muestra solo el formulario de
apertura (`AbrirTurnoForm`, compartido con el modal de
`TurnosCajaTable` para no duplicar la lógica) — nunca una pantalla
vacía sin acción clara. Apenas hay un turno (recién abierto o ya
existente), tanto `PosCajero` como un supervisor que elige "Entrar a la
caja" navegan a `/pos/caja/:turnoId` (ver subsección siguiente) — ya no
se renderiza `TurnoCajaDetalle` embebido dentro de `AppLayout`.

### Pantalla completa + atajos de teclado (Fase 2a de adopción de Cuadre)

`/pos/caja/:turnoId` (`frontend/src/pages/PosCaja.tsx`) es una ruta
**hermana de `AppLayout`**, no una hija — mismo criterio que
`/pagar/:facturaId` (dentro de `RutaProtegida` para exigir sesión, pero
fuera del árbol que monta `Sidebar`/header general). Es la réplica del
modo dedicado de `pos.cuadre.do`: sin sidebar, header propio (cajero,
badge de estado, atajos visibles), y toda la lógica de carrito/turno
sigue viviendo en el mismo `TurnoCajaDetalle` de siempre — le agregamos
una prop `pantallaCompleta` que le quita su propio `<Card>` (para no
quedar en una caja dentro de otra caja) y activa los atajos de teclado.

**`useAtajosTeclado`** (`frontend/src/hooks/useAtajosTeclado.ts`): hook
genérico, un solo `addEventListener('keydown', ...)` a nivel de
`document` por instancia. Las teclas `F1-F12`/`Escape` no escriben
caracteres, así que se disparan aunque el foco esté en un `<input>` (el
cajero puede estar tipeando una búsqueda); cualquier otra tecla mapeada
se ignora con el foco en un campo de texto libre, para no interferir
con la escritura normal. Esta fase cablea F3 (foco al combobox de
cliente), F5 (refrescar), F6 (vaciar carrito), F7 (abrir Mov. Caja) y F9
(abrir Cerrar Caja) — F2/F4/F8/F10/F11/F12/⇧F12 se suman en las
sub-fases siguientes de esta misma Fase 2, reutilizando el mismo hook.

**Catálogo con categorías y cantidad rápida**: `categoria` de
`Producto` sigue siendo texto libre (no hay tabla `Categoria`) —
`GET /productos/categorias` (`ProductosController`, mismo permiso
`precios.ver` que `/productos/catalogo`) devuelve los valores distintos
no nulos del tenant, pintados como chips en `CatalogoProductosPos.tsx`.
Un input de cantidad junto al buscador permite fijar cuántas unidades
agrega el próximo clic (se resetea a 1 después de cada clic) — evita
tener que editar la cantidad línea por línea en el carrito para
compras de más de una unidad.

**`ComboboxBusqueda` con navegación por teclado**: se agregó
`ArrowUp`/`ArrowDown` para mover el resaltado, `Enter` para confirmar la
opción resaltada y `Escape` para cerrar — antes solo aceptaba clic de
mouse en cada resultado.

### Vendedor de la venta (Fase 2b — comisión, distinto del cajero)

En Cuadre el "Cajero" (quien opera la caja) y el "Vendedor" (a quien se
le acredita la venta para comisión) son personas distintas elegidas por
separado en cada venta. `Factura.vendedorId` ya existía pero apunta a
`User` (quien factura/cobra — el cajero); se agregó
**`Factura.vendedorEmpleadoId`** (nullable, → `Empleado`, `onDelete:
SetNull`) para el segundo concepto, sin tocar `vendedorId`.

**`Empleado.cargo` (texto libre de Nómina) no tiene ninguna relación con
`User`/roles del sistema** — son dos catálogos independientes. "Vendedor
de comisión" se resuelve como `Empleado` con
`cargo: { contains: 'Vendedor', mode: 'insensitive' }` (mismo criterio
laxo que ya usa `EmpleadosRepository.listar` para buscar por cargo). Un
vendedor de comisión **no necesita poder loguearse** — por eso se eligió
`Empleado` y no una segunda referencia a `User`.

**`GET /pos/vendedores`** vive en `PosModule` (que importa `NominaModule`
solo para inyectar `EmpleadosRepository`, sin exponer sus endpoints) y
**no exige `@RequiereModulo('nomina')` ni `nomina.ver`** — mismo criterio
que `GET /pos/cajeros`: un Cajero con solo `pos.ver` necesita elegir
vendedor sin que el tenant tenga el módulo Nómina activo. `PosService.
registrarVenta` valida `vendedorEmpleadoId` tenant-scoped (si viene) con
`EmpleadosRepository.buscarPorId` antes de pasarlo a
`FacturacionService.crear()`, mismo patrón que `formaPagoId`.

Frontend: `TurnoCajaDetalle.tsx` agrega un segundo `ComboboxBusqueda`
("Vendedor (opcional, para comisión)") junto al de Cliente, atado a F2.

### Descuento por línea (Fase 2c — 100% frontend, F8)

`LineaFactura.descuento` (monto flat por línea) ya existía en el schema
desde antes de esta fase — el backend no necesitó ningún cambio.
`ModalDescuento` (dentro de `TurnoCajaDetalle.tsx`) deja elegir
%/monto fijo y a qué líneas del carrito aplica; si es %, el frontend lo
convierte a monto flat (`cantidad * precioUnitario * pct / 100`) antes
de guardarlo en el carrito local — el backend solo recibe montos, nunca
porcentajes. El resumen de venta muestra **Subtotal bruto → Descuento →
ITBIS (sobre el neto) → Total**, replicando exactamente la fórmula de
`FacturacionService.crear()` (`totalLinea = cantidad*precio - descuento`)
para que el monto mostrado antes de cobrar coincida con el que el
backend termina calculando.

### Guardar / Guardadas — aparcar una venta (Fase 2d, F12 / ⇧F12)

Nuevo modelo tenant-scoped `VentaAparcada` + `VentaAparcadaLinea`
(`backend/src/pos/`, endpoints `POST /pos/turnos/:id/guardar`,
`GET /pos/turnos/:id/guardadas`, `DELETE /pos/ventas-aparcadas/:id`, todos
`pos.editar`). Deja "aparcar" el carrito actual (líneas, cliente,
vendedor, nota opcional) para atender otro cliente sin perderlo — el
caso real es un cajero interrumpido a media venta.

**Snapshot, no referencia viva**: `VentaAparcadaLinea` guarda
`precioUnitario`/`porcentajeItbis`/`descuento` en el momento de
guardar (mismas columnas que `LineaFactura`), no los deriva de
`Producto`/`Precio` al recuperar — si el precio del producto cambia
mientras la venta está aparcada, lo que se recupera sigue siendo el
monto original, no el nuevo. Encaja con el caso de uso (aparcar minutos
u horas, no días).

**Vive y muere con el turno**: `turnoCajaId` es `onDelete: Cascade` —
una venta aparcada no está pensada para sobrevivir al cierre del turno
(no hay flujo para recuperarla después de cerrado). El repositorio no
filtra por `cajeroId`: cualquiera con `pos.editar` que conozca el
`turnoCajaId` ve sus guardadas — aceptable porque hoy un turno ya es
1:1 con su cajero (`buscarTurnoAbierto` exige `bodegaId` único
`ABIERTO`), no hay caso real de "varios cajeros comparten turno".

**Recuperar = cargar + borrar, no "en uso"**: al elegir "Recuperar" en
`ModalGuardadas`, el frontend repone el carrito local y llama
`DELETE /pos/ventas-aparcadas/:id` de inmediato — no hay estado
intermedio de "prestada"; si el cajero se arrepiente después de
recuperarla, tendría que volver a guardarla (nueva fila). Elegido así
para no sumar un enum de estado a una entidad que ya es efímera por
diseño.

**Atajos F12/⇧F12**: nota conocida — Chrome reserva F12 para abrir
DevTools; en un teclado físico real el navegador puede interceptarlo
antes de que llegue a `useAtajosTeclado` (los eventos sintéticos vía
CDP sí llegan, que es como se verificó el flujo en esta fase). Se
mantiene por fidelidad al mapeo de teclas de Cuadre — ambos accesos
también tienen botón visible ("Guardar venta (F12)"/"Guardadas
(⇧F12)") para cuando el atajo no dispara.

### Devolución parcial desde POS (Fase 2e, F4)

Reusa el mecanismo de Nota de Crédito existente (`FacturacionService.
crear({ tipoFactura: 'NOTA_CREDITO', facturaOrigenId, lineas })`, que ya
soporta líneas/cantidades parciales) — **no** una tabla `DevolucionVenta`
propia, a diferencia del patrón que usa Compras (`DevolucionCompra`).
Se eligió así porque Facturación ya resuelve todo lo necesario (NCF
propio B04/E34, monto en negativo, reintegro de stock, exclusión al
recalcular lo ya devuelto en una eventual anulación posterior) sin
duplicar lógica.

- **`PosService.registrarDevolucion`** (`POST /pos/devoluciones`,
  permiso `facturacion.anular`): valida el turno abierto y la forma de
  pago (mismo patrón que `registrarVenta`), busca la factura origen vía
  `FacturacionService.buscarPorId` (ya incluye `lineas`,
  `notasRelacionadas` con sus líneas, y `cliente`), rechaza si no está
  `EMITIDA` o si es ella misma una nota. La bodega del reintegro es
  siempre **la del turno actual**, no la de la factura original — el
  reintegro físico ocurre donde está el cajero.
- **`calcularDisponibleParaDevolucion`** (privado, compartido entre
  `registrarDevolucion` y el endpoint de lectura de abajo): cantidad
  original menos lo ya devuelto por notas de crédito previas — mismo
  cálculo que `FacturacionService.anular()` ya usaba para no duplicar
  el reintegro de inventario al anular una factura con devoluciones
  parciales previas.
- **Descuento proporcional**: si la línea original tenía un `descuento`
  (monto flat), la nota de crédito prorratea `descuento original ×
  (cantidad devuelta / cantidad original)` — para que devolver la mitad
  de una línea con descuento no reintegre el monto lleno sin descontar.
- **`GET /pos/facturas/:id/devolucion`** (permiso `facturacion.anular`,
  no `facturacion.ver`): detalle de una factura con lo disponible por
  producto, para que `ModalDevolucion` (frontend) muestre cantidades
  antes de confirmar. Necesario porque Cajero/Vendedor **no tienen**
  `facturacion.ver` (se lo quitaron en una fase anterior, ver "Vendedor
  solo vende por POS" más abajo) — sin este endpoint dedicado, el
  Cajero no podría ver el detalle de la venta a devolver.
- **Alcance de búsqueda**: el modal de devolución solo ofrece elegir
  entre las facturas **del turno actual** (`data.facturas`, ya cargadas
  por `TurnoCajaDetalle`) — no hay buscador contra `/facturas?busqueda=`
  (exigiría `facturacion.ver`). Devolver una venta de un turno anterior
  queda fuera de alcance de esta fase.

### Pagos divididos y cierre por denominación (Fase 2f — la más grande de la adopción de Cuadre)

**Cierre por denominación** (100% frontend): `ModalCerrarTurno` reemplaza
el input único "Efectivo contado" por una fila por denominación (RD$
2000/1000/500/200/100/50/25/10/5/1) con un contador cada una; la suma
calculada se manda igual que siempre como `montoFinalContado` a
`POST /pos/turnos/:id/cerrar` — el backend no se entera del cambio.

**Pagos divididos**: nuevo modelo tenant-scoped-por-relación `PagoVenta`
(sin `tenantId` propio — hija de `Factura`, mismo patrón que
`LineaFactura`) — el ledger real de "con qué se pagó" una venta,
permitiendo varias formas de pago en la misma factura (ej. parte
efectivo + parte tarjeta). `RegistrarVentaPosDto.formaPagoId`/
`referenciaPago` (un solo método) pasaron a ser `pagos:
{formaPagoId, monto, referencia?}[]` (uno o más).

- **`FacturacionService.crear()`** valida `Σ pagos.monto === total`
  (EPSILON 0.005, mismo criterio que `PagosService`) **antes** de abrir
  la transacción — si no cuadra, `BadRequestException`, no se toca la
  base. Si el caller no manda `pagos` (Devolución, Fase 2e — un solo
  reintegro) pero sí `formaPagoId`/`referenciaPago` sueltos, se
  sintetiza un único pago con `monto: total` — **todo termina en el
  mismo ledger `PagoVenta`**, un solo camino de código en vez de dos.
  `Factura.formaPagoId`/`referenciaPago` (de Fase 1) se conservan como
  "forma de pago principal" (la de mayor `|monto|`) para lectura
  rápida/reportes — la fuente de verdad del arqueo es `PagoVenta`.
- **`PosRepository.calcularMovimientoEfectivo`** ya no suma
  `Factura.total` por `formaPago.esEfectivo` — suma `PagoVenta.monto`
  agrupado por `formaPago.esEfectivo`, vía `factura: { turnoCajaId,
  estado: 'EMITIDA' }`. Una venta con pago mixto solo cuenta su
  porción efectivo real; una devolución (Nota de Crédito, con su propio
  `PagoVenta` de monto negativo) resta sola, sin lógica especial.
- **El cambio (vuelto) nunca se persiste**: `ModalCheckout` (F10,
  frontend) deja agregar pagos con montos rápidos (Exacto/100/200/500/
  1000) hasta cubrir el total — si el cajero registra de más (ej. "pagó
  con 1000" en una venta de 700), el sobrante se muestra como cambio
  pero se recorta ANTES de enviar: el último pago se cap­ea a
  `total - Σ(pagos previos)` para que la suma enviada sea exacta,
  nunca el efectivo bruto entregado por el cliente.
- **Migración con backfill**: `20260819070000_pago_venta` crea
  `PagoVenta` y sembró un registro por cada `Factura` de POS ya
  existente (`formaPagoId`+`turnoCajaId` no nulos) con `monto: total` —
  para que el arqueo de turnos que ya estaban abiertos al migrar no
  perdiera el efectivo de ventas anteriores a este cambio.
- **`GET /pos/turnos/:id`** ahora incluye `facturas[].pagosVenta` (monto
  + `formaPago.esEfectivo`) para que el preview del frontend
  (`calcularMontoEsperado`) calcule exactamente lo mismo que el backend
  en vez de asumir 1 factura = 1 forma de pago.

### Roles de POS: Cajero, Vendedor, Supervisor de Caja

Investigando el patrón de sesión de caja más a fondo (Odoo multi-cajero,
X/Z reports de Lightspeed/ConnectPOS) surgieron dos huecos reales en el
modelo de un solo rol "Vendedor" que hacía de todo:

1. **Cajero de mostrador y vendedor de campo/oficina son roles
   distintos en la vida real** — antes estaban fusionados. Ahora:
   - **Vendedor**: `cotizaciones.*`, `remisiones.*`, `clientes.*`,
     `precios.ver` — sin ningún permiso `pos.*` ni `facturacion.*`. No
     toca caja en absoluto.
   - **Cajero**: `pos.ver`, `pos.editar`, `facturacion.anular`,
     `facturacion.imprimir`, `clientes.crear/ver`, `precios.ver` — solo
     POS, sin cotizaciones/remisiones.
2. **No existía forma de dar `pos.supervisar` (cerrar el turno de otro
   cajero, ver todos los turnos) sin también dar nómina/contabilidad/
   admin** — antes solo lo tenían Admin Total/Gerente. Nuevo rol
   **Supervisor de Caja**: igual que Cajero + `pos.supervisar`, nada más.

**`facturacion.anular` ahora tiene alcance acotado por rol.**
`FacturacionService.anular()` recibe un cuarto parámetro
(`puedeSupervisarCaja`, resuelto en el controller desde
`user.permisos.includes('pos.supervisar')`): si la factura vino de POS
(`turnoCaja` no nulo) y quien pide la anulación NO tiene
`pos.supervisar`, debe ser el mismo `cajeroId` del turno Y ese turno debe
seguir `ABIERTO` — si no, `ForbiddenException`. Un Supervisor de
Caja/Admin/Gerente nunca tiene esta restricción. El frontend
(`TurnoCajaDetalle.tsx`) oculta el botón "Anular/Devolver" cuando sabe
de antemano que fallaría (turno ya cerrado y sin `pos.supervisar`), pero
la regla real vive 100% en el backend.

Migrar tenants ya provisionados necesitó `backend/scripts/
migrar-roles-pos.ts` (uso: `pnpm --filter ./backend migrar-roles-pos`):
crea "Cajero"/"Supervisor de Caja" donde falten, suma el rol Cajero a
cada usuario que hoy tiene Vendedor (para no cortarles el acceso a POS
que ya tenían), y le quita a Vendedor los permisos que ya no le
corresponden — mismo patrón que `ajustar-permisos-vendedor-pos.ts`, ya
que `permisos:backfill` es aditivo y no crea roles nuevos ni quita
permisos.

**Apertura/cierre de turno en modal**: el cierre muestra el
`montoEsperado` calculado en el propio frontend (misma fórmula que
`PosService.cerrarTurno`) ANTES de que el cajero escriba el efectivo
contado, y la diferencia en vivo contra la tolerancia de referencia
(RD$50, el default de `POS_TOLERANCIA_ARQUEO`) — es solo una vista
previa; el backend sigue siendo quien valida y exige
`justificacionDiferencia` si corresponde, porque el tenant pudo haber
cambiado esa configuración.

### Modelo C: catálogo con foto + carrito persistente

`TurnoCajaDetalle.tsx` reemplazó el combobox+botón "Agregar" (un
producto a la vez, con un `GET /precios/:id` aparte por cada uno) por
un panel dividido: `CatalogoProductosPos` a la izquierda (grilla de
productos con foto, clic en una tarjeta agrega 1 unidad directo al
carrito) y el carrito persistente a la derecha (cliente, líneas,
totales, método de pago, "Cobrar"). El catálogo llama a
`GET /productos/catalogo`, no a `GET /productos` — ya trae `imagen` y
`precioVenta` (lista `GENERAL` vigente) en la misma fila, así que agregar
un producto ya no dispara una llamada aparte por precio.

**`Producto.imagen`** es una data URI completa, comprimida en el
navegador antes de subir (`lib/comprimir-imagen.ts`, redimensiona a 640px
y comprime a JPEG calidad 0.72 vía `<canvas>`) — mismo criterio que se
pensó para el logo del tenant. Por el tamaño que puede tomar un catálogo
entero de imágenes, `ProductosRepository.listar()` (el que alimenta
`Productos.tsx` y cualquier `ComboboxBusqueda`) tiene un **`select`
explícito que excluye `imagen` a propósito** — no debe cargarse un blob
por fila en cada tecla de búsqueda. Solo `catalogo()` (pensado para esta
grilla del POS) y `buscarPorId()` (detalle de un producto) la incluyen.
`PATCH /productos/:id` con `imagen: null` explícito la quita — un
`imagen` simplemente ausente en el body deja la existente intacta
(comportamiento normal de un `PATCH` parcial).

## Multi-moneda (ítem C-2, plan de integración Cuadre)

Alcance deliberadamente acotado tras verificar el tamaño real de "multi-
moneda de punta a punta" (reclasificado de 🟧 a 🟥 — ver plan de
integración): ninguna tabla de negocio tenía columna de moneda, y
hacerlo "de punta a punta" de verdad (libro mayor multi-moneda, ganancia/
pérdida cambiaria, precios de catálogo en varias monedas) es un proyecto
en sí mismo. Decisiones confirmadas con el usuario para este primer
corte:

1. **`subtotal`/`itbis`/`total` de `Factura` (y todo lo que ya los lee)
   NUNCA cambian de significado — siguen siendo SIEMPRE DOP.** Cero
   riesgo para NCF, `AsientosContablesService` (la contabilidad postea
   en DOP, sin excepción), `ReportesService`/dashboard (que suman
   `Factura.total` de un rango sin conocer moneda), `PagosService`
   (el saldo pendiente se calcula y cobra en DOP). Esto evitó tener que
   auditar y tocar cada uno de esos consumidores.
2. **Nuevos campos, puramente de presentación**: `Factura.moneda`
   (default `"DOP"`), `tasaCambio` (snapshot de la tasa AL MOMENTO de
   la venta — un cambio de tasa después no altera documentos ya
   emitidos), `subtotalMoneda`/`itbisMoneda`/`totalMoneda` (los montos
   DOP de arriba, divididos por `tasaCambio` — solo se llenan si
   `moneda != 'DOP'`). Nada de esto se lee en ningún cálculo interno;
   solo se usan para el documento impreso (`DocumentoPdfParams.
   totalEnMoneda`, línea "Equivalente: USD 123.45" en PDF y ticket
   térmico).
3. **`Producto.precios`/costos no se tocan** — siguen siempre en DOP.
   Elegir una moneda distinta de DOP al facturar NO cambia cómo se
   calculan las líneas (inventario, ITBIS, ofertas, comisiones, puntos
   de lealtad — todo eso sigue exactamente igual, en DOP); solo agrega,
   al final, el equivalente para mostrar.
4. **Contabilidad siempre en DOP, sin ganancia/pérdida cambiaria** —
   `ContabilidadEventosService`/`AsientosContablesService` no cambian ni
   un carácter: reciben `subtotal`/`itbis`/`total` (DOP) exactamente
   como antes de este ítem. Revaluación cambiaria de cuentas por cobrar
   en moneda extranjera queda **fuera de alcance** — sería un libro
   mayor multi-moneda real, un proyecto aparte.

**`TasaCambio`** (`backend/src/tasas-cambio/`, tenant-scoped): catálogo
manual sin feed automático, mismo criterio que la pantalla "Tasas de
Cambio" de Cuadre. `tasa` = cuántos DOP vale 1 unidad de esa moneda (ej.
USD con `tasa: 58.5` — "el dólar está a 58.50"), dirección elegida por
ser la más natural para un negocio dominicano, no necesariamente la de
Cuadre ("1 DOP = X moneda"). Único por `[tenantId, moneda]` — crear de
nuevo la misma moneda da 400 (se edita, no se duplica).

**`FacturacionService.resolverMoneda(moneda?)`**: sin `moneda` (o
`'DOP'`), no hace nada (`tasaCambio: null`). Con otra moneda, busca la
`TasaCambio` (400 si no existe — no hay conversión implícita) y
devuelve la tasa vigente EN ESE MOMENTO. Se llama una sola vez dentro de
`crear()`, después de `calcularLineasYTotales()` (que sigue calculando
subtotal/itbis/total en DOP sin ningún cambio) — `montoMoneda(montoDop)
= montoDop / tasaCambio` calcula los 3 campos `*Moneda` antes de
persistir la factura.

**Fuera de alcance de este primer corte**: `Cotizaciones`/`Remisiones`
(sin selector de moneda — solo Facturación directa y POS, que reusa
`FacturacionService.crear()`, lo heredan); `PosService.cotizar()`
(previsualización antes de pagar, sigue mostrando solo DOP); libro mayor
multi-moneda y ganancia/pérdida cambiaria (ver arriba); precios de
catálogo en múltiples monedas.

Migración: `20260831090000_multi_moneda`. Sin permisos nuevos (reusa
`admin.configuracion` para el catálogo de tasas, `facturacion.crear`
para leerlo).

## Impresión multi-formato (Facturación/Cotizaciones/Remisiones/POS)

Antes, Facturación/Cotizaciones/Remisiones solo generaban PDF a tamaño
carta fijo (`pdfkit`) y el POS no imprimía nada. `GET /:id/imprimir`
(sibling de los `/pdf` existentes, que se dejan intactos por
compatibilidad) resuelve un `FormatoImpresion` (`CARTA`/`A4`/
`TERMICA_80MM`/`TERMICA_58MM`, enum Prisma) y devuelve **PDF** para los
dos primeros o **HTML angosto** (`text/html`) para los térmicos — el
backend decide el `Content-Type` según el formato, el frontend siempre
llama al mismo endpoint, lee el `Content-Type` de la respuesta, y abre
el blob (mismo patrón `abrirBlob` de siempre). El HTML térmico
(`backend/src/common/pdf/documento-ticket.ts`) trae
`window.print()` en un `<script>` — se abre en una pestaña y el
navegador dispara el diálogo de impresión del sistema operativo solo:
**sin ESC/POS crudo, sin WebUSB, sin agente local** — la impresora
térmica solo necesita estar instalada como impresora normal de Windows
(USB o red).

`documento-ticket.ts` y `documento-pdf.ts` consumen la MISMA forma de
datos (`DocumentoPdfParams`) que ya arma cada servicio — cero
duplicación de lógica de negocio entre el PDF y el ticket. Como el
ticket se arma por concatenación de strings HTML (no PDFKit, que nunca
interpreta su texto como markup) y se abre en una pestaña real,
**escapa todo campo interpolado que pueda venir influenciado por el
usuario final** (nombre de producto, nombre de cliente) — sin esto,
sería un XSS almacenado real que no existe en el PDF.

**Resolución del formato** (`backend/src/common/impresion/
resolver-formato-impresion.ts`, función pura — mismo espíritu que
`resolver-modulos-activos.ts`): un `?formato=` explícito en la query
manda siempre (elegido al momento de imprimir, nunca se persiste); si
se omite, gana el override de la `Bodega` de ese documento
(`Bodega.formatoImpresion`, nullable) sobre el default del tenant
(`Configuracion.FORMATO_IMPRESION_DEFAULT`, reutiliza la tabla
clave-valor genérica en vez de una columna nueva); si nada está
configurado, cae al fallback duro `'CARTA'`. `Cotizacion` no tiene
`bodegaId` (no toca stock hasta convertirse en factura) — solo aplica
el default de tenant, sin override posible. El POS no necesita ningún
endpoint propio: una venta de POS ya es una `Factura` real
(`PosService.registrarVenta` delega en `FacturacionService.crear()`),
así que un recibo de POS se imprime contra el mismo
`GET /facturas/:id/imprimir`.

**Personalización de documentos** (plan de integración Cuadre, ítem
H-3, alcance reducido a propósito): `documento-pdf.ts`/`documento-ticket.ts`
siguen siendo generadores fijos en código — NO hay editor visual de
plantillas ni bloques reordenables, eso sería un cambio de arquitectura
mucho más grande y con mucho menos detalle confirmado en la auditoría
(Cuadre solo se vio como un ítem de menú, "Plantillas Docs", sin
explorar qué es editable). Lo que sí se entrega es lo que un negocio
real pide con más frecuencia: `DocumentoPdfParams` gana `logo?` (data
URI) y `notaPie?` (texto libre, ej. términos o "gracias por su
compra"), renderizados en el PDF (logo arriba a la izquierda,
`fit: [100, 60]`; nota de pie centrada al final) y en el ticket térmico
(`<img>`/`<div>`, con el mismo escape HTML que el resto del ticket —
`logo` se valida con `startsWith('data:image/')` antes de interpolarse
como `src`, para no poder inyectar un `javascript:`/URL arbitraria).
`resolverPersonalizacionDocumento()` (`backend/src/common/impresion/`,
función pura, mismo criterio que `resolverFormatoImpresion` —
`PrismaService` global en vez de inyectar `ConfiguracionesService` en
cada servicio de documento) lee dos claves nuevas del store genérico
`Configuracion` (`DOCUMENTO_LOGO`/`DOCUMENTO_NOTA_PIE`) — sin agregarlas
a `CONFIGURACIONES_BASE` porque no tienen un default útil (vacío = sin
personalizar) y `ConfiguracionesService.actualizar()` ya hace upsert.
Un logo corrupto no bloquea la generación del documento (try/catch
alrededor de `doc.image()`). Panel propio `PersonalizacionDocumentosPanel.tsx`
(Admin → Configuración general → Documentos, con `CampoImagen` —
reusado tal cual de `Producto.imagen` — y un textarea) en vez de la
fila de texto plano del `ConfiguracionesPanel.tsx` genérico: pegar un
data URI de varios KB en un `<input>` de una línea sería ilegible y
fácil de corromper sin querer, así que estas 2 claves se excluyen
explícitamente de esa tabla. Se aplica igual a Facturación/
Cotizaciones/Remisiones — las 3 comparten `generarImpreso()` con la
misma forma.

## IA (asistente de negocio, transversal a varios módulos)

`backend/src/ia/` no es un módulo de negocio propio — son tres
capacidades pequeñas que se apoyan en módulos que ya existen
(Reportes, Contabilidad) para dar una capa de lenguaje natural /
sugerencia encima de datos reales del tenant. `IaClientService`
(`ia-client.service.ts`) es el único punto que habla con una API
externa (la Messages API de Anthropic, vía `fetch` directo — mismo
criterio que `WhatsAppChannel` con Twilio: es un solo POST, no
justifica el SDK oficial como dependencia).

**Degradación explícita sin `ANTHROPIC_API_KEY`** (mismo patrón que
`EmailChannel`/`WhatsAppChannel`, pero adaptado a que estos SÍ son
endpoints síncronos que un usuario espera ver responder, no
notificaciones fire-and-forget): en vez de fallar o devolver vacío,
cada método cae a un modo heurístico que sigue siendo útil sin LLM:

- **`POST /ia/asistente`**: arma un resumen del dashboard real del
  tenant (`ReportesService.dashboard`) y se lo pasa como contexto al
  modelo junto con la pregunta del usuario. Sin API key, devuelve el
  resumen numérico crudo tal cual (sigue siendo información real, solo
  sin la redacción en lenguaje natural). La respuesta siempre incluye
  `generadaConIa: boolean` para que el frontend pueda distinguir ambos
  casos.
- **`POST /ia/sugerir-cuenta-contable`**: dado un concepto de gasto en
  texto libre, sugiere una cuenta del catálogo del tenant (filtrado a
  tipo `GASTO`/`ACTIVO` — nunca sugiere una cuenta de `INGRESO` para un
  gasto). Sin IA, usa una heurística de coincidencia de palabras entre
  el concepto y el nombre de cada cuenta (`sugerirPorHeuristica`); si no
  hay ninguna coincidencia, devuelve `null` en vez de inventar una
  cuenta al azar.
- **`POST /ia/generar-descripcion-producto`**: redacta una descripción
  de venta corta a partir de nombre/categoría. Sin IA, devuelve una
  descripción básica no redactada.

**Fuera de alcance deliberadamente**: RAG real sobre los datos del
tenant (el contexto que se le pasa al modelo es un resumen agregado,
no una búsqueda semántica sobre facturas/productos individuales),
conversación con memoria entre turnos (cada pregunta es una llamada
independiente, sin historial), y aplicar automáticamente la cuenta
contable sugerida (el endpoint solo sugiere — asentar el gasto sigue
siendo una acción manual del usuario vía `POST /contabilidad/asientos`).

## Webhooks de tenant

Cada tenant administra sus propios webhooks (`webhooks` table) vía UI
completa (`/admin` → Webhooks). `WebhooksService` se suscribe a los
mismos eventos de negocio que Notificaciones y hace POST firmado
(HMAC-SHA256 sobre el secret del webhook, header `X-Sol-Signature`) a
cada URL activa suscrita a ese evento. Antes de guardar un webhook,
`ssrf-guard.ts` resuelve el hostname y rechaza IPs privadas/loopback/
link-local para evitar SSRF hacia infraestructura interna.

**Reintento con backoff**: el listener corre desacoplado del request HTTP
que originó el evento (fire-and-forget vía el event bus), así que puede
permitirse reintentar sin bloquear a nadie. `WebhooksService.intentarEntrega`
hace hasta 3 intentos (sin espera, luego 2s, luego 8s) antes de registrar
el fallo definitivo en `webhook_deliveries.intentos`; un `respuesta.ok`
en cualquier intento corta el ciclo ahí mismo. No hay cola/reintento
diferido más allá de esos 3 intentos (nada tipo "reintentar en 1 hora") —
si el endpoint del tenant estuvo caído más de ~10 segundos, la entrega
queda marcada `exitoso: false` y no se retoma sola.

## Caché y rate-limiting con Redis

`RedisService` (`backend/src/redis/`, módulo `@Global()`) envuelve un
único cliente `ioredis` compartido por todo el proceso.

- **Caché de reportes**: `ReportesService.dashboard()` y
  `.reporteInventario()` cachean su resultado por tenant
  (`reportes:dashboard:<tenantId>`, `reportes:inventario:<tenantId>`) con
  TTL de 30s. No hay invalidación activa al crear una factura o mover
  stock — el TTL corto es la única garantía de frescura, a cambio de
  simplicidad; una factura recién creada puede no reflejarse en el
  dashboard hasta 30s después.
- **Rate-limiting distribuido**: `RedisThrottlerStorage` implementa la
  interfaz `ThrottlerStorage` de `@nestjs/throttler` con un script Lua
  (`EVAL`, atómico) en vez del `Map` en memoria por defecto — necesario
  porque el contador en memoria no se comparte entre instancias del API;
  con Redis, N réplicas del backend cuentan contra el mismo límite.
  Conectado en `ThrottlerModule.forRootAsync` (`app.module.ts`).

**Nota de desarrollo**: con el stack corriendo vía `docker compose up`
(navegador → proxy de Vite en `web` → `api`), pedidos idénticos y
consecutivos pueden generar claves de throttler *distintas* en Redis —
es una inestabilidad de `req.ip` específica del salto por el proxy de
Vite (probablemente relacionado al mismo comportamiento IPv4/IPv6 que
`NODE_OPTIONS=--no-network-family-autoselection` mitiga para el
`ECONNREFUSED` de ese mismo proxy, ver DEVELOPMENT.md). Pegándole
directo al puerto del backend (`:3000`, sin pasar por Vite) la key es
estable y el conteo incrementa correctamente — verificado a mano. No se
investigó más a fondo porque es un artefacto del proxy de desarrollo, no
del código de rate-limiting en sí.

## n8n

Self-hosted, como contenedor más en `docker-compose.yml`. Los workflows
iniciales sugeridos (alerta de stock bajo, reporte de ventas diario)
consumen los mismos webhooks de tenant — no hay una integración especial
"n8n-only"; n8n es simplemente un cliente más de los webhooks.

## Integración con MSSQL

Opcional por tenant (`tenant_settings.mssqlHabilitado` + credenciales).
Solo lectura: artículos, costos, clientes, histórico de ventas,
proveedores. No incluida en este scaffold como módulo activo — el
paquete `mssql` ya está en las dependencias del backend para cuando se
implemente el conector de sincronización (Fase 3).

## Auditoría

`AuditLogInterceptor` (global, `APP_INTERCEPTOR`) escribe una fila
después de cada `POST/PATCH/PUT/DELETE` autenticado, y decide la tabla
según qué payload trae `request.user`:

- **Tenant** (`request.user.tenantId` presente): fila en `audit_logs`
  (usuario, tenant, acción, entidad, IP, respuesta como snapshot
  "después"). Retención sugerida: 2 años (alineado a lo esperado por DGII).
- **Plataforma** (`request.user.adminId` presente, sin `tenantId`): fila
  en `platform_audit_logs` (admin, acción, entidad, IP, "después") —
  cubre crear/suspender/actualizar tenants desde `/platform/tenants`.
  Consultable vía `GET /platform/audit-log` (paginado, con `busqueda`
  sobre `accion`/`entidad`; protegido con `PlatformAuthGuard`, igual que
  el resto de `/platform/**`).

`platform_audit_logs.adminId` es `onDelete: SetNull` — si se borra un
`PlatformAdmin` (p. ej. en la limpieza de un e2e), sus filas de auditoría
pasada quedan con `adminId: null` en vez de desaparecer.

## Auth de plataforma (super admin) vs. auth de tenant

Son dos sistemas completamente separados, sin puntos de cruce:

- **Tenant**: `JwtAuthGuard` + `PermissionsGuard`, secreto `JWT_SECRET`,
  payload con `tenantId`/`roles`/`permisos`. Protege todo por defecto
  (son `APP_GUARD` globales).
- **Plataforma**: `PlatformAuthGuard` (estrategia Passport `'jwt-platform'`
  separada), secreto `PLATFORM_JWT_SECRET`, payload con
  `adminId`/`email`/`permisos` — sin `tenantId`, porque un super admin no
  pertenece a ningún tenant. Cada controller de plataforma
  (`TenantsController`) lleva `@Public()` (para que el `JwtAuthGuard`
  global de tenants no intente validar el token con SU secreto y lo
  rechace) más `@UseGuards(PlatformAuthGuard, PlatformPermissionsGuard)`
  explícito (ver "RBAC de plataforma" abajo).

No hay alta del **primer** super admin por HTTP a propósito: se crea
desde el servidor con `pnpm --filter ./backend platform:bootstrap-admin`
(ver `backend/scripts/bootstrap-platform-admin.ts`), no vía endpoint —
es una operación de confianza total antes de que exista ningún admin.
Una vez que existe al menos uno con `platform.admins.gestionar`, sí puede
dar de alta admins adicionales por HTTP (`POST /platform/admins`).

## RBAC de plataforma

Mismo patrón conceptual que el RBAC de tenants (arriba), pero como
catálogo **global** (no por tenant, igual que `Modulo`/`Plan`):
`PlatformPermission`/`PlatformRole`/`PlatformRolePermission`
(`backend/prisma/schema.prisma`), sembrado con
`pnpm --filter ./backend platform-roles:seed` (catálogo en
`backend/src/platform-auth/platform-roles-base.ts`: roles **Super
Admin** (todos los permisos), **Ventas** (tenants + planes de solo
lectura/creación), **Soporte** (solo lectura + auditoría)).
`PlatformAdmin.roleId` es nullable — sin rol asignado, el guard deniega
cualquier ruta que pida un permiso puntual (mismo fallback seguro que
`Tenant.planId` nulo en `ModuloActivoGuard`).

`@PlatformPermissions('platform.tenants.crear')`
(`backend/src/common/decorators/platform-permissions.decorator.ts`) +
`PlatformPermissionsGuard`
(`backend/src/common/guards/platform-permissions.guard.ts`) validan por
request, mismas semánticas AND (`.every(...)`) que `PermissionsGuard` de
tenants.

**`PlatformPermissionsGuard` NO se registra globalmente vía `APP_GUARD`**
(a diferencia de `ModuloActivoGuard`/`PermissionsGuard` de tenants) —
esto se intentó primero y se revirtió tras encontrarlo roto en e2e (todas
las rutas de plataforma devolvían 403 incluso para el Super Admin): Nest
ejecuta los guards globales ANTES que los `@UseGuards()` de controller, y
`PlatformAuthGuard` (el que realmente puebla `request.user` con el
payload decodificado) es de controller, no global — un
`PlatformPermissionsGuard` global correría primero y encontraría
`request.user` siempre vacío. La diferencia con el lado tenant es que ahí
`JwtAuthGuard` (el que puebla `request.user`) SÍ es global y corre antes
que `PermissionsGuard` en la misma cadena; en plataforma no hay
equivalente global. Solución: aplicar ambos guards juntos, en ese orden,
en cada controller de plataforma —
`@UseGuards(PlatformAuthGuard, PlatformPermissionsGuard)` — el orden del
arreglo garantiza que `PlatformAuthGuard` corra primero.

`PlatformAdminsRepository`/`PlatformRolesRepository`
(`backend/src/platform-admins/`) exponen la gestión vía
`POST/PATCH /platform/admins` y `POST/PATCH /platform/roles`. Un admin no
puede desactivarse a sí mismo (`PlatformAdminsService.actualizar` rechaza
con 400 si `id === adminAutenticadoId && activo === false`) — único
candado de auto-bloqueo que vale la pena, sin construir un sistema de
"último admin con acceso total".

## Login en dos pasos (identificar la empresa)

`POST /auth/login` (`LoginDto`) sigue exigiendo `tenantSubdominio`
explícito — eso no cambió, sigue siendo la única forma real de resolver
qué tenant usar. Lo que cambió es que el usuario ya no tiene que saber
ese subdominio de memoria: `POST /auth/resolver-empresas` (público,
`AuthService.resolverEmpresas`) recibe solo un `email` y devuelve
`{ empresas: [{ subdominio, nombre }] }` — todos los tenants ACTIVOS
donde ese email tiene un `User` activo. El frontend (`Login.tsx`) llama
primero a este endpoint: si hay una sola empresa, la resuelve
automáticamente y solo pide la contraseña; si hay varias (mismo email en
más de un tenant, posible porque `User` es único por `(tenantId, email)`
y no globalmente), muestra un selector; si no hay ninguna, avisa sin
pasar a pedir contraseña.

A diferencia de `password/olvide` (que responde siempre el mismo mensaje
genérico para no filtrar qué correos existen), acá **sí se revela a
propósito** el nombre de la empresa para un email dado — es el objetivo
mismo del endpoint. Por eso está limitado con `@Throttle` (10
solicitudes/15 min) para no habilitar enumeración masiva, mismo mecanismo
que ya usa `password/olvide`, con un límite más laxo porque es parte del
flujo normal de login (tolera reintentos por typos).

`AuthService.login()` también devuelve ahora `usuario.tenant.{subdominio,
nombre}` (antes solo iba en el login inicial) — así el nombre de la
empresa activa queda visible de forma persistente en el sidebar, no solo
durante el login.

## Recuperación de contraseña

Dos flujos idénticos en forma, completamente separados (tenant vs.
plataforma), en `AuthService`/`PlatformAuthService`
(`backend/src/common/utils/password-reset-token.ts` tiene la parte común):

1. `POST .../password/olvide` genera un token aleatorio de 32 bytes
   (`crypto.randomBytes`), guarda solo su **hash SHA-256**
   (`resetPasswordTokenHash`) + expiración a 1 hora
   (`resetPasswordExpiraEn`), y envía por `EmailChannel` un link con el
   token en claro (`FRONTEND_URL` + `/restablecer-password?token=...`).
   Responde el **mismo mensaje genérico exista o no el email/tenant**,
   para no filtrar qué correos están registrados. Limitado a 5
   solicitudes/hora por IP+ruta (`@Throttle`) para no poder usarse como
   vector de spam de correos.
2. `POST .../password/restablecer` hashea el token recibido y busca un
   usuario/admin con ese hash y `resetPasswordExpiraEn > now()`. Si hay
   match, actualiza `passwordHash` y **limpia** los campos de reset — el
   token es de un solo uso. Si no hay match (vencido, ya usado, o
   inventado), 400.

Se hashea con SHA-256 y no con bcrypt porque el "secreto" acá es la
aleatoriedad del token (256 bits), no una contraseña de baja entropía
elegida por un humano — bcrypt sería solo costo computacional
desperdiciado. El hash en la tabla sirve únicamente para que un dump de
la base no exponga tokens válidos.

En dev, `EMAIL_HABILITADO`/`SMTP_HOST` normalmente no apuntan a un SMTP
real, así que el correo falla silenciosamente (se loguea el error) — el
link también se loguea a nivel `debug` en el propio servicio
(`Enlace de restablecimiento para ...`) para poder probar el flujo sin
un SMTP configurado. **Ese log es solo para desarrollo**: en producción,
con `EMAIL_HABILITADO=true` y SMTP real, es el único lugar donde el
token en claro existe fuera de la memoria del proceso.

## Diferido: ¿convertirse en plataforma genérica estilo Odoo?

Discusión 2026-11 (sin código tocado, solo análisis) a raíz de comparar
la organización del menú ERP con Odoo. Cobertura de dominio de negocio
(NCF/ITBIS/e-CF/606-607-608, nómina TSS/ISR, partida doble automática,
CxC/CxP con subledger real, 5 plugins verticales) ya es más específica
de RD que lo que Odoo trae de fábrica, y el multi-tenant single-DB +
RLS es más eficiente a escala que el "una base por cliente" de Odoo
Online/Odoo.sh. La brecha real está en volverse una **plataforma
genérica extensible**, no en cobertura de negocio:

1. **Herencia de modelos** (`_inherit` de Odoo: un addon extiende
   `res.partner`/`account.move` sin tocar su código). Prisma no tiene
   equivalente — su schema es estático y compilado. Alternativa
   pragmática (no igual de potente): columna JSONB de "campos
   personalizados" + metadatos por entidad central, ~4-6 semanas por
   grupo de entidades. Hacerlo "de verdad" (schema dinámico en vez de
   Prisma) es un rediseño de meses que renuncia al type-safety que hoy
   es una ventaja real del sistema.
2. **Motor de reportes genérico** (pivot/graph sobre cualquier modelo,
   tipo Odoo Studio): query builder seguro multi-tenant (riesgo de
   inyección + tiene que respetar RLS) + metadatos por modelo + UI de
   pivot. ~4-8 semanas para una versión acotada a una whitelist de
   modelos.
3. **Automatización sin código** (Automated Actions: trigger por
   cambio de campo + acción, sin escribir código): DSL o builder de
   condiciones/acciones ejecutado de forma segura. ~6-10 semanas para
   un MVP de combos fijos trigger+acción.
4. **Multi-compañía + consolidación**: el más invasivo. RLS y todo el
   aislamiento hoy están construidos sobre UNA dimensión (`tenantId`);
   meter una segunda ("empresa" dentro de un tenant) + intercompañía +
   consolidado toca casi todas las queries scopeadas del sistema.
   2-3 meses mínimo, alto riesgo de regresión en seguridad ya
   verificada.
5. **Cierre de período real** (hoy `balanceGeneral()` inyecta una
   línea sintética de "Resultado del Ejercicio" porque no hay cierre):
   bloquear escritura en período cerrado desde Facturación/Compras/
   Nómina/Bancos. ~3-4 semanas.
6. **Contabilidad analítica** (centros de costo en `LineaAsiento`):
   el más barato y el único que vale la pena por sí solo, no solo como
   parte de "volverse plataforma". ~2-3 semanas, bajo riesgo porque
   Contabilidad ya es centralizada vía Event Bus.
7. **Costeo configurable** (FIFO/AVCO/Standard, hoy sin método
   explícito): reingeniería de cómo Inventario/Compras/Facturación
   calculan costo y margen + migración de histórico. ~4-6 semanas.

**Decisión**: diferido. Perseguir el combo completo (1-4) son 6-12
meses de trabajo de plataforma que solo se justifican si el plan de
negocio real es vender esto como ERP horizontal genérico — no si sigue
siendo un SaaS vertical de RD con plugins puntuales. Los puntos 5 y 6
sí valen la pena de forma independiente (son huecos reales de
contabilidad) y pueden abordarse sueltos cuando se decida, sin que
implique el resto del combo.

## Auditoría UX: modal → página (regla permanente, no solo esta ronda)

Pedido explícito del usuario (2026-11): **el modal queda reservado
exclusivamente para gestionar notificaciones** — cualquier Crear/Editar/
Ver de una entidad real (factura, cliente, orden de compra, tenant,
tarea, lo que sea) va en una página con ruta propia, nunca en un modal.
Esto **no es una limpieza puntual de esta sesión — es una convención
permanente** que aplica a todo módulo o plugin nuevo de acá en adelante
(ver `GUIA_PLUGINS.md` → sección 7a, que la repite en el contexto de un
plugin nuevo).

### Alcance de la regla — qué SÍ sigue siendo modal

No todo uso de `Modal`/`ConfirmModal` rompe la regla. Quedan exceptuados,
a propósito:

- **Confirmaciones sin formulario real** (`ConfirmModal`: "¿eliminar
  esto?", "¿cancelar la orden?") — es una confirmación de una acción, no
  una pantalla de gestión de la entidad.
- **Alta rápida embebida dentro de OTRO formulario en curso**
  (`ModalCrearProductoRapido`, `ModalCrearClienteRapido`,
  `NuevoProveedorInline`-style) — el usuario no "gestiona" esa entidad
  ahí, solo resuelve una dependencia sin perder el documento que está
  armando.
- **Mensajería** (`ModalEnviarDocumentoWhatsapp`) — es el mismo criterio
  que notificaciones, no gestión de la entidad.
- **Previsualización + confirmar sin campos editables reales**
  (`FacturarHitoModal`/`FacturarConsolidadoModal` en Proyectos,
  `ModalImprimir`) — el usuario no edita nada, solo revisa un cálculo ya
  hecho por el backend antes de confirmar.
- **Asistente que arma un borrador para OTRO formulario**
  (`GenerarTareasIaModal`) — el resultado se aplica al formulario
  anfitrión, el asistente en sí no persiste nada por su cuenta.

Fuera de esas 5 categorías, si hay un formulario con datos propios de
una entidad → es página.

### El patrón de página resultante (usarlo tal cual en código nuevo)

- **Crear**: `PaginaDocumento` (columna principal + panel lateral
  `resumen`/`acciones` sticky, con `useHayCambios` para el guard de
  "¿salir sin guardar?") — ver `OrdenCompraNueva.tsx`, `ProyectoNuevo.tsx`.
- **Ver + Editar de la misma entidad, formulario chico**: una sola
  página con toggle local `editando` (sin ruta aparte) — los datos
  siempre visibles en modo lectura, "Editar" arriba del panel de
  acciones pasa a mostrar el formulario in-place. Ver `HitoVer.tsx`,
  `PropiedadVer.tsx`, `TenantVer.tsx`, `LeadVer.tsx`,
  `OportunidadVer.tsx`, `OrdenCompraVer.tsx`.
- **Acción puntual con formulario grande** (ej. "Recibir"/"Devolver" de
  una Orden de Compra, "Generar cotización" de una Oportunidad): ruta
  propia (`/compras/:id/recibir`), no un toggle inline — demasiado
  formulario para convivir en la misma página que el "ver".
- **Secciones auxiliares de una ficha** (ej. Suscripción/Módulos/
  Dominios de un Tenant, Historial de puntos/Estado de cuenta/Timeline
  de un Cliente): `CardColapsable` dentro de la misma página de "ver",
  no modal ni ruta aparte.

### Bug real recurrente de este patrón — invalidar queries en el mismo
### tick que el toggle `editando`

Si la mutación de "Guardar" de una página con toggle `editando` invalida
una query que la MISMA página observa (típico: `['entidad', id]`), y esa
invalidación corre en el mismo tick que `setEditando(false)` (el cambio
que desmonta el `<form>` y monta la vista de lectura), React puede
fallar el commit con `Failed to execute 'removeChild' on 'Node'` —
**intermitente** (no en el primer guardado, sí en el segundo o tercero
de la misma sesión de edición; confirmado con instrumentación directa
del DOM, descartando herramientas de automatización/caché de Vite como
causa). Encontrado y corregido en las 6 páginas que ya tenían el patrón
(`OrdenCompraVer.tsx`, `PropiedadVer.tsx`, `TenantVer.tsx`,
`HitoVer.tsx`, `LeadVer.tsx`, `OportunidadVer.tsx`): diferir la
invalidación un macrotask, DESPUÉS de los `setState` locales —

```ts
onSuccess: () => {
  confirmarGuardado();
  setEditando(false);
  setTimeout(() => {
    queryClient.invalidateQueries({ queryKey: ['entidad', id] });
  }, 0);
},
```

Verificado con 10+ ciclos seguidos de Editar→Guardar sin error tras el
fix. **Cualquier página nueva con este patrón tiene que diferir así la
invalidación desde el día uno** — no es optativo, el bug es real y
reproducible, no una rareza del entorno de pruebas.

### Variante del mismo bug — el ícono inferido del `<Button>` también cuenta como "swap de subárbol"

Encontrado en `CategoriasPanel.tsx` (2026-11-23, al agregar los campos de
cuenta de ingreso/costo por categoría) — **no hace falta un toggle
`editando`** para disparar este bug, cualquier cambio de subárbol
sincronizado con la invalidación alcanza. `Button` (`components/atoms/
Button/Button.tsx`) infiere un ícono distinto según el TEXTO del botón
(`inferirIconoAccion` — "Crear" → `Plus`, "Guardando…" → `Save`). Un
botón de submit con label `{isPending ? 'Guardando…' : 'Crear'}` monta y
desmonta un `<Icon>` distinto en cada transición de `isPending` — si esa
misma página además invalida una query que ELLA MISMA renderiza (tabla +
`<SelectCategoria>` en este caso, ambos dependientes de `['categorias']`),
el swap de ícono del botón puede chocar con el commit de la
invalidación, mismo síntoma (`removeChild`), confirmado con la misma
instrumentación directa de `Node.prototype.removeChild` (no bastó con
diferir la invalidación vía `setTimeout` sola — el swap de ícono seguía
ocurriendo en el mismo tick que `limpiar()`). Fix puntual: `icon={null}`
en ese botón, para que no infiera ningún ícono y el swap desaparezca.
**No se auditaron todavía los demás botones de la app con label
pendiente/ícono inferido** (patrón usado en casi todos los formularios)
— candidato real a una ronda de auditoría propia si vuelve a aparecer en
otra página.

**2 casos más encontrados, corregidos 2026-11-23** (misma sesión de QA,
mismo síntoma `removeChild`, investigados al retomarlos — ninguno de los
dos tenía realmente un ícono inferido de por medio, cada uno con su
propio disparador):

- **Crear un producto nuevo** (`ProductoFormulario.tsx`) — el `onSuccess`
  de `guardar` invalidaba `['productos']`/`['producto', id]` de forma
  síncrona, en el mismo tick en que `guardar.isPending` pasa a `false` y
  en que el `id` nuevo monta `VariantesProductoPanel` donde antes había
  solo un párrafo (swap de subárbol real). Fix: mover las 2
  invalidaciones dentro del mismo `setTimeout(…, 0)` que ya difería el
  `navigate`.
- **Seleccionar un cliente en Facturación Nueva** (`FacturacionNueva.tsx`)
  — un `useEffect` sobre `cliente?.id` llamaba `setInfoColapsada(true)`
  de forma síncrona, colapsando `CardColapsable` (que retorna un
  `<button>` en vez de la `<section>` completa — swap de subárbol, no
  solo CSS) en el mismo tick en que `ComboboxBusqueda`/el modal
  "Explorar toda la lista" todavía estaban desmontando su propio listado
  al cerrarse tras la selección. Fix: diferir `setInfoColapsada(true)`
  en un `setTimeout(…, 0)` dentro del mismo efecto.

No se pudo forzar el crash de nuevo en varios intentos en vivo (con la
misma instrumentación directa de `removeChild`) ni antes ni después del
fix — consistente con ser intermitente de verdad. El fix se aplicó
igual, preventivamente, por ser el mismo patrón ya probado en
`CategoriasPanel`/`CentrosCostoPanel`: diferir a un macrotask separado
cualquier invalidación o cambio de estado que pueda disparar un swap de
subárbol. Ver `docs/PLAN.md` para el detalle de verificación.

**Caso más, encontrado 2027-01-02** (`ProyectoPlataformaNuevo.tsx`, al
verificar en navegador el módulo nuevo de Proyectos de Plataforma) —
reproducido de forma consistente (no intermitente esta vez): el
`onSuccess` del "Crear" invalidaba `['platform-proyectos']` (la query que
observa el listado) de forma síncrona, y recién después difería el
`navigate()` hacia el detalle en un `setTimeout(…, 0)` separado. La
invalidación disparaba un refetch/re-render del listado en el mismo tick
en que React Router estaba por desmontarlo para montar la página de
detalle — el swap de ruta completo, no solo un subárbol interno. Fix:
meter la invalidación DENTRO del mismo `setTimeout` que ya envolvía el
`navigate`, ambas después de los `setState` locales. Confirmado con 3
ciclos seguidos de Editar→Guardar sin error tras el fix, además del alta
inicial.

### Otro bug real encontrado en el camino — `editando` pegado tras crear

`PropiedadVer.tsx` atiende tanto `/propiedades/nuevo` (crear) como
`/propiedades/:id` (ver/editar) en el mismo componente (`esNuevo = !id`).
Al crear, `navigate()` hacia la nueva URL reutiliza la MISMA instancia de
React (React Router no remonta solo porque cambió el string de ruta
coincidente) — sin resetear `editando` (que arrancó en `true` porque
`esNuevo` era `true` al montar), la página quedaba pegada en modo
edición en vez de pasar a "ver" como cualquier propiedad ya existente.
Fix: un efecto que resetea `editando` a `false` apenas `esNuevo` pasa a
`false` y el registro ya cargó. Cualquier página que comparta un mismo
componente entre su ruta de "crear" y su ruta de "ver/editar" (patrón
`esNuevo = !id`) tiene que tener este mismo guard si además usa un
toggle `editando` separado de `esNuevo`.

### Gotcha de entorno que generó falsas alarmas durante esta auditoría

En Docker Desktop sobre Windows, el watcher de archivos de Vite **no
detecta de forma confiable** los cambios hechos en el bind-mount del
host — sirve código viejo indefinidamente hasta un
`docker restart sistema-del-sol-web-1`, aunque el archivo en disco (y
dentro del propio contenedor, confirmado con
`docker exec ... grep`) ya esté actualizado. Un `docker restart` tampoco
alcanza por sí solo si la pestaña del navegador ya estaba abierta desde
antes — hay que además recargar/renavegar esa pestaña después del
restart para que tome el bundle nuevo. Sin este paso, un fix real
recién aplicado parece "no funcionar" en pruebas en vivo cuando en
realidad el navegador sigue corriendo el bundle de antes del fix — esto
fue la causa de varias falsas conclusiones intermedias durante esta
investigación.

## Diferido: unificar Factura/Cotización/Remisión en un componente compartido

La auditoría de organización (2026-11) marcó como deuda técnica opcional
"unificar `FacturacionNueva.tsx`/`CotizacionNueva.tsx`/`RemisionNueva.tsx`
en un componente compartido" — a primera vista parecían 3
implementaciones paralelas del mismo patrón ("encabezado + líneas
editables"). Al investigar para ejecutarlo, resultó que:

1. **Lo genuinamente compartido ya está extraído**: `PaginaDocumento`,
   `TablaLineasEditable`, `CardColapsable`, `useHayCambios`,
   `estimarLineas` — las 3 páginas ya reusan esta infraestructura común.
2. **Lo que queda es divergencia real de negocio, no duplicación**:
   Factura tiene ITBIS/NCF/comprobante fiscal/forma de pago/cambio en
   efectivo/multi-moneda; Cotización tiene vigencia + estado precargado
   desde CRM, con precios pero sin movimiento de stock; Remisión no
   tiene NINGÚN campo de precio (`FORM_VACIO` sin `precioUnitario` ni
   `aplicaItbis`), solo bodega + cantidades. Forzar un componente único
   configurable para los tres requeriría una capa de flags/condicionales
   (`if (tipoDocumento === 'FACTURA') ...`) que empeora la legibilidad a
   cambio de nada — exactamente el tipo de abstracción prematura que
   este proyecto evita a propósito.

**Decisión**: diferido/descartado como estaba planteado. El único hueco
real y chico que sí vale la pena encontrado en el camino: "+ Nuevo
cliente" inline solo existe en `FacturacionNueva.tsx` — Cotización y
Remisión no lo tienen (usan `ComboboxBusqueda` plano). Es una mejora
puntual de una línea de alcance, no una unificación — queda anotada acá
para cuando se decida hacerla, no se ejecutó en esta ronda.
