# Decisiones SDD (append-only)

Cada entrada: fecha, fase, decisión, opciones consideradas, por qué.

## 2026-12-31 — constitution

**Decisión:** disciplina de tests para las tareas de `implement` = patrón actual del
repo (implementar, luego escribir/correr tests antes de comitear), no TDD estricto
(red→green→refactor por tarea).
**Opciones consideradas:** (a) patrón actual del repo, (b) TDD estricto.
**Por qué:** es como se construyó todo el repo hasta hoy (ej. importador de Clientes en
esta misma sesión); el usuario lo confirmó explícitamente vía `AskUserQuestion` al
ratificar la constitución.

**Decisión:** nit cap de `REVIEW.md` = 3.
**Opciones consideradas:** 3, 5.
**Por qué:** coincide con el volumen real de hallazgos menores observado en revisiones
previas del repo; el usuario lo confirmó explícitamente.

**Decisión:** "no hardcodear el stack" (principio 1.4, nuevo) aplica solo a entidades de
catálogo como el futuro Registro de Aplicaciones (campo stack técnico/motor de BD como
texto libre, nunca enum cerrado) — no al propio Sistema del Sol, que sigue fijo en
NestJS+Prisma+PostgreSQL (principio 1.1).
**Opciones consideradas:** (a) alcance limitado al catálogo de Aplicaciones, (b) alcance
sobre el propio backend de Sistema del Sol (permitiría cambiar de motor de BD, ej. a
SqlServer).
**Por qué:** la opción (b) implicaría rehacer RLS (depende de `SET LOCAL` de Postgres,
sin equivalente directo en SqlServer) — cambio arquitectónico mayúsculo no pedido; el
usuario confirmó explícitamente que el alcance era (a).

## 2026-12-31 — specify (registro-aplicaciones)

**Decisión:** V1 del catálogo es 100% carga manual (sin introspección automática de
esquemas reales), acceso restringido solo al dueño de la plataforma, sin filtros en el
historial de cambios, y las 4 mejoras sugeridas (health check, vínculo app-a-app, alertas
de documentación vencida, exportar/importar) quedan fuera de esta spec.
**Opciones consideradas:** confirmadas vía `AskUserQuestion`, cada una con su alternativa
explícita en el spec.
**Por qué:** reduce la superficie de la primera versión a lo que resuelve el dolor
descrito (perder de vista conexiones/objetos/documentos/cambios), sin construir nada que
todavía no tiene un caso de uso real.

**Decisión:** "entorno" es un atributo de cada conexión (texto libre, no entidad
separada ni enum cerrado); conexiones/objetos de BD/documentos se gestionan siempre
embebidos dentro del detalle de la aplicación (excepción de "alta rápida" del principio
3.3), nunca con página propia — solo Aplicación tiene página propia de alta/edición.
**Opciones consideradas:** N/A — corrección de dos ambigüedades reales encontradas por
una revisión en frío del spec antes de pedir aprobación al usuario.
**Por qué:** sin esto, `plan` no podría decidir si "entorno" es una tabla nueva o un
campo, ni si conexiones/objetos/documentos necesitan ruta propia — ambigüedad real que
detendría la planificación, no un nit cosmético.

**Decisión:** spec aprobada en autopilot para el resto de la cadena (clarify → plan →
tasks → analyze → implement → verify) — el usuario respondió "Si" a un mensaje que
combinaba "¿aprobás el spec?" y "¿autopilot o fase por fase?" en un mismo turno.
**Opciones consideradas:** (a) leer el "Si" como aprobación de ambas preguntas, (b) pedir
desambiguación antes de avanzar.
**Por qué:** se eligió (a) por ser la lectura natural de una respuesta corta a un mensaje
que presentó las dos cosas como un solo paquete secuencial, consistente con el patrón de
respuesta del usuario en toda la sesión. Registrado explícitamente como "aprobado en
autopilot", no como aprobación ítem por ítem — la pregunta de rama de este proyecto
(`main` cerrado) sigue siendo obligatoria antes de que `implement` toque código, sin
excepción por autopilot.

## 2026-12-31 — clarify (registro-aplicaciones)

4 decisiones tomadas en autopilot (sin usuario presente para responder, cada una
registrada como `suposición tomada` con base/riesgo en el spec y como entrada
`review-after` en `progress/registro-aplicaciones.md`): nombre de aplicación único;
versión de un cambio opcional (orden siempre por fecha); borrar un objeto/conexión/
documento preserva su referencia en cambios históricos (borrar una aplicación completa
sí es definitivo); una aplicación se puede marcar inactiva sin borrarla (gap encontrado
por el gap checklist de `clarify`, no estaba en el spec original pese a estar en el
mockup aprobado). Ninguna contradice una decisión previa ni es tier-2 — ninguna quedó
como `blocking`.

## 2026-12-31 — plan (registro-aplicaciones)

**Decisión:** ningún campo de clasificación propio de este módulo (stack, tipo de
conexión, entorno, tipo de objeto de BD, uso, tipo de documento, tipo de cambio) usa un
enum de Prisma/TypeScript — todos son `String` de texto libre; el filtro "por tipo" del
frontend se puebla con los valores distintos ya cargados, no con una lista fija.
**Por qué:** aplica el principio 1.4 de forma uniforme en todo el módulo, en vez de
decidir caso por caso qué campo "sí es lo bastante estable" para un enum — el usuario
fue enfático en que nada quede hardcodeado, y un enum con escape `OTRO` sigue imponiendo
una taxonomía no elegida por él.

**Decisión:** el mecanismo que preserva el nombre de un objeto/conexión borrado dentro
de un cambio histórico es un snapshot de nombre en la propia fila de vínculo
(`AplicacionCambioObjetoBd.nombreObjetoSnapshot` / `AplicacionCambioConexion.
nombreConexionSnapshot`), con la FK nullable (`onDelete: SetNull`), no solo la FK.
**Por qué:** es el mismo patrón ya usado en el dominio del proyecto (una línea de
factura fija el precio del momento aunque el precio de lista cambie después) — más
simple que una papelera de reciclaje por sub-entidad, y resuelve el criterio de
aceptación de clarify sin inventar un mecanismo nuevo.

**Riesgo identificado durante plan (no estaba en spec/clarify):** el historial de
cambios puede crecer sin límite con los años — constitución 3.2 exige paginar listados
que crecen sin límite. Mitigación: paginar el historial desde el inicio con
`ListadoQueryDto`/`PaginaResultado<T>`, sin contradecir la decisión de clarify de "sin
filtro/búsqueda" (paginar no es filtrar).

**Decisión:** rama nueva para `implement` (ej. `feature/registro-aplicaciones`, cortada
desde `main`) — preguntado explícitamente al usuario, no decidido por el agente, por la
regla fija de este proyecto ("Nunca abrir una rama solo"). La rama actual
(`feature/importador-clientes-excel`) ya está mergeada vía PR #8 y no tiene relación con
este módulo.
**Por qué:** confirmado por el usuario entre las 3 opciones presentadas (rama nueva /
rama actual / desbloquear main).

## 2026-12-31 — analyze (registro-aplicaciones)

`analyze` encontró 4 hallazgos reales, los 2 primeros originados en la propia fase
`tasks` (no en el spec/plan ya aprobados), corregidos directamente sin volver a
preguntarle al usuario — son correcciones de coherencia con decisiones ya ratificadas,
no decisiones nuevas:
- **F1 (CRITICAL):** T003/T004 originales imponían TDD estricto (test que falla →
  implementación), que la constitución §2.3 excluye explícitamente por decisión del
  usuario en esta misma sesión. Corregido: fusionadas en una sola tarea T003
  ("implementar y luego escribir/correr tests antes de comitear").
- **F2 (HIGH):** el riesgo de paginar el historial de cambios (constitución §3.2) estaba
  identificado en plan §7 pero nunca trazado a un contrato ni a una tarea. Corregido:
  nuevo contrato `CambiosService.listarHistorial(...)` paginado en §3, reflejado en
  T006/T011.
- **F3 (MEDIUM):** plan §6 todavía decía "6 tablas" tras la corrección a 7 hecha durante
  `tasks`. Corregido.
- **F4 (LOW):** aclarado que los arrays de vínculo de un cambio pueden llegar vacíos.
**Por qué:** ninguno de los 4 requería una decisión nueva del usuario — todos eran
aplicar correctamente decisiones ya tomadas (disciplina de tests, paginar listados que
crecen sin límite). Se re-corre `analyze` tras la corrección antes de pasar a
`implement`.

## 2027-01-01 — stackTecnico: de texto libre a lista buscable/creable (registro-aplicaciones)

**Contexto:** con el módulo ya en producción, el usuario pidió poder cargar varios
valores de "Stack técnico" a la vez, buscables escribiendo, con opción de crear uno
nuevo en el mismo input (no solo texto libre suelto).

**Opciones evaluadas:**
1. Mantener `stackTecnico: String?` y usar el mismo patrón ya existente de
   `AplicacionConexion.variablesEntorno` (texto separado por coma, sin componente
   propio).
2. `stackTecnico: String[]` + componente nuevo reusable (`SelectorMultipleConCrear`)
   con búsqueda local sobre sugerencias + alta inline del valor tipeado.

**Decisión:** opción 2. Rama nueva `feature/aplicaciones-stack-tecnico` (cortada desde
`feature/registro-aplicaciones`, que ya está en producción — confirmado con el usuario,
nunca decidido solo). Nuevo endpoint `GET /platform/aplicaciones/valores-stack-tecnico`
(valores únicos ya usados en el catálogo, para alimentar las sugerencias) registrado
antes de `:id` en el controller para que Nest no lo confunda con un id.

**Por qué:** el patrón de coma-separada ya existente alcanza para "variables de
entorno" (un campo secundario dentro de un modal), pero el usuario pidió
explícitamente una lista buscable con creación inline — suficientemente distinto como
para justificar un componente propio en vez de forzar el patrón viejo.

**Migración de datos:** confirmado con el usuario que ningún registro en producción
tenía `stackTecnico` cargado todavía — la migración (`ALTER COLUMN ... TYPE TEXT[]
USING (...)`) de todas formas preserva cualquier valor existente como único elemento
de la lista nueva (y NULL como lista vacía), por si hubiera datos de prueba locales,
en vez de asumir un delimitador (coma) que nadie confirmó.

## 2027-01-01 — fix: timeout flaky en pagos-publicos.e2e-spec.ts (ajeno a esta feature)

**Contexto:** corriendo el e2e completo tras el cambio de stack técnico, apareció
`pagos-publicos.e2e-spec.ts` fallando con "Exceeded timeout of 5000ms for a hook" en
su `afterAll`. Aislado, el mismo archivo pasaba limpio en ~10s — confirmado que es un
timing flaky bajo carga (9 suites e2e corriendo en paralelo), no un bug real de este
cambio (nunca se tocó pagos-publicos/Stripe/facturación-plataforma).

**Causa real:** ese mismo archivo ya le da a su `beforeAll` un timeout explícito de
30s (línea 75, `}, 30_000)`) — precisamente porque bootstrapear el `AppModule`
completo es lento bajo carga — pero su `afterAll` (que hace el cierre simétrico:
`app.close()` + limpieza + `$disconnect()`) se quedó con el default de Jest (5000ms),
siendo un trabajo igual de costoso.

**Decisión:** agregar el mismo timeout de 30s al `afterAll` de ese archivo. Autorizado
explícitamente por el usuario para arreglarlo en esta misma rama (no es scope creep no
autorizado).

**Por qué:** mínimo y simétrico al patrón ya existente en el propio archivo — no se
tocó ningún otro `afterAll` del repo (ninguno mostró el mismo síntoma) para no arreglar
algo que no está roto.

**Verificado:** e2e completo, 9/9 suites, 292/292 tests, 52s (antes fallaba
intermitentemente en esa misma corrida).

**Evidencia adicional (hallazgo de `review` — tests-as-evidence):** el diagnóstico original
("es timing, no un bug de lógica") no estaba instrumentado. Se corrió
`jest --config ./test/jest-e2e.json pagos-publicos --detectOpenHandles` en aislado: el único
handle abierto reportado es `CustomGC` de `@napi-rs/canvas` (binding nativo cargado
transitivamente por `publicaciones-sociales` al importar `AppModule` completo) — no hay
conexión de Prisma ni cron sin cerrar. Confirma que el costo es el de bootstrapear/cerrar el
`AppModule` completo bajo carga, no una fuga de recursos de este módulo; el mismo handle
aparecería en cualquier otro e2e-spec que importe `AppModule`.

## 2027-01-01 — fix: test de stackTecnico frágil contra la tabla global compartida (ronda 2 de review)

**Contexto:** la ronda 2 del panel (tests-as-evidence) reprodujo en vivo un defecto real en el
test fortalecido de `valores-stack-tecnico` (commit anterior, respuesta a la ronda 1): la
aserción `toEqual(['NestJS', 'Prisma'])` asume que la tabla `Aplicacion` solo tiene las filas
que el propio test insertó. Pero `valoresStackTecnicoUnicos()` lee TODA la tabla sin scoping
(catálogo global de plataforma, sin `tenantId`), y e2e corre contra la misma base de
desarrollo que usa la verificación manual que el propio spec documenta para AC1/AC2 — el
reviewer insertó una fila real (`{ nombre: 'QA manual (no E2E)', stackTecnico: ['Angular'] }`)
y el test falló determinísticamente, reproduciendo exactamente el flujo de uso real que el
spec pide probar a mano.

**Decisión:** valores de stack técnico distintivos (`E2E-Alfa-Prisma`, `E2E-Zulu-NestJS`) en
vez de nombres de tecnología reales, y la aserción del endpoint de sugerencias ya no compara
el array completo — verifica que nuestros propios valores aparezcan en orden alfabético
relativo correcto y sin duplicados, dentro de lo que sea que el endpoint devuelva (que puede
incluir filas de otras aplicaciones, reales o de otro test).

**Por qué:** el endpoint en sí es correcto (devuelve TODO el catálogo a propósito, es su
contrato) — el test original asumía incorrectamente un entorno aislado que no existe en este
proyecto (no hay DB de test separada). Verificado reinsertando la misma fila ajena del
reviewer tras el fix: los 15 tests siguen en verde.

## 2027-01-01 — aplicaciones-healthcheck-conexiones: código HTTP de las rutas de verificación

**Contexto:** el plan documentó 200 para `POST .../verificar` y `.../verificar-manual`, pero
Nest responde 201 por defecto en cualquier `@Post()` sin decorador explícito.

**Decisión:** `@HttpCode(200)` explícito en ambas rutas.

**Por qué:** son acciones sobre un recurso existente (re-evaluar o marcar un estado), no la
creación de uno nuevo — 200 es semánticamente correcto y coincide con lo ya documentado en
el plan (§3 Interfaces & contracts) antes de escribir el controller.

## 2027-01-01 — aplicaciones-healthcheck-conexiones: bloque e2e autocontenido

**Contexto:** el `describe` compartido existente en `plataforma-aplicaciones.e2e-spec.ts`
("camino completo...") borra su propia conexión y aplicación a mitad de su propio flujo
(para probar que el historial conserva el nombre pese al borrado) — reutilizar esos IDs
en los tests nuevos los habría dejado corriendo contra datos ya eliminados según el orden
de ejecución.

**Decisión:** bloque `describe('health check de conexiones', ...)` separado, con su propia
aplicación y su propio servidor HTTP local efímero (`127.0.0.1:0`), sin tocar el flujo
compartido anterior.

**Por qué:** aísla el nuevo caso de cualquier acoplamiento de orden con el describe vecino
y deja clara la intención (6 ACs de esta sola feature) sin forzar al lector a rastrear
cuándo la conexión compartida ya fue borrada.

## 2027-01-01 — aplicaciones-vinculo-app-a-app: cascada transitiva, no un solo salto

**Contexto:** la spec inicial (un solo salto directo) no entregaba el objetivo real del
usuario ("ver impacto en cascada") — A→B→C implica que tocar C debería advertir sobre A
también, no solo sobre B.

**Decisión:** `calcularCascada` (`cascada-vinculos.util.ts`) calcula la cadena completa vía
BFS sobre todos los vínculos del catálogo, con un `visitados` global para seguridad ante
ciclos (A↔B real, permitido) y saltos mínimos garantizados por el orden BFS.

**Opciones consideradas:** (a) un solo salto directo, (b) cadena completa transitiva.

**Por qué:** confirmado explícitamente por el usuario vía `AskUserQuestion` durante
`specify` ("Cadena completa (recomendado)"), tras objetar que un solo salto no cumplía el
objetivo declarado.

## 2027-01-01 — aplicaciones-vinculo-app-a-app: destino siempre del catálogo, nunca texto libre

**Contexto:** un vínculo podría apuntar a un sistema externo que nunca estará catalogado
aquí (ej. "depende de Stripe").

**Decisión:** `destinoId` es siempre una FK a `Aplicacion` ya existente en el catálogo; sin
campo de texto libre para destinos externos.

**Por qué:** confirmado explícitamente por el usuario vía `AskUserQuestion` durante
`specify` ("Solo catálogo (recomendado)"); las dependencias a proveedores externos ya se
documentan en `01-TOOLS/`, no hace falta duplicar ese dato aquí.

## 2027-01-01 — aplicaciones-documentacion-vencida: aritmética de meses en UTC, no en hora local

**Contexto:** `documento-desactualizado.util.spec.ts` falló en el primer `pnpm jest` con
el caso "borde exacto" — `Date.prototype.setMonth()`/`getMonth()` operan en la hora LOCAL
del proceso, no en UTC. Este entorno corre en `America/La_Paz` (UTC-4); un `documentoUpdatedAt`
de Prisma es un instante UTC, así que sumarle/restarle meses con los métodos locales
puede desplazar el resultado un día completo (o más, cerca de un cambio de mes) según la
zona horaria del proceso que ejecuta el backend.

**Decisión:** `documento-desactualizado.util.ts` usa `getUTCMonth()`/`setUTCMonth()` para
calcular el límite de 6 meses, nunca los equivalentes en hora local.

**Por qué:** el backend puede correr en cualquier zona horaria (este entorno ya prueba
que no es UTC) — la aritmética de fechas sobre un instante debe ser determinista sin
importar dónde corra el proceso. Bug real, encontrado por el propio test antes de
comitear, no una corrección cosmética.

## 2027-01-02 — aplicaciones-importar-exportar-excel: diferir invalidateQueries tras importar

**Contexto:** verificación manual en navegador (T009) reprodujo un crash real
("Failed to execute 'removeChild' on 'Node'") al confirmar una importación — el
backend respondía 201 correctamente (confirmado vía el catálogo creado pese al
crash), pero `ImportarAplicacionesModal.onSuccess` invalidaba `['platform-aplicaciones']`
en el mismo tick que `setResumen(data)`, que swapea el subárbol del modal (tabla de
preview → badges de resumen) justo cuando la tabla del listado, fuera del modal, pasa
de vacía a poblada por la misma invalidación — doble swap de subárbol en el mismo tick.

**Decisión:** diferir `onImportado()` en un `setTimeout(..., 0)` separado, después de
`setResumen(data)`.

**Por qué:** mismo patrón ya documentado en `docs/ARCHITECTURE.md` → "Auditoría UX:
modal → página" (bug recurrente de este proyecto: invalidar una query en el mismo
tick que un cambio de subárbol rompe el commit de React). `ImportarClientesModal`/
`ImportarProductosModal`/`ImportarGastosMenoresModal` (precedentes ya en producción)
tienen el mismo `onSuccess` sin diferir — mismo riesgo latente, fuera de alcance de
este ítem arreglarlos, pero vale la pena una auditoría propia si vuelve a aparecer.

## 2027-01-02 — proyectos-plataforma: catálogo de resumen, sin hitos/tareas en v1

**Contexto:** el plugin Proyectos de tenant (`backend/src/proyectos/`) tiene
`Proyecto -> HitoProyecto -> TareaProyecto -> RegistroHoraProyecto`, todo atado a
`Cliente`/`Empleado` del tenant. El usuario pidió un equivalente a nivel de
Plataforma (sin `tenantId`) con una función para copiar puntualmente un proyecto
ya existente de un tenant.

**Decisión:** v1 del catálogo de Plataforma es una sola tabla `Proyecto` de
resumen (nombre, descripción, cliente como texto libre, responsable como texto
libre, presupuesto, estado, fechas, horas/costo acumulados como números
congelados) — sin replicar Hitos/Tareas/Registro de horas propios de Plataforma.
"Cliente" y "responsable" son texto libre, no FK a `Tenant`/`PlatformAdmin`, para
cubrir también proyectos de consultoría externa que no son ni un tenant del SaaS
ni un miembro del equipo de Plataforma.

**Por qué:** replicar el árbol completo Hitos->Tareas->Horas a nivel de
Plataforma duplicaría casi un módulo entero para un caso de uso que el usuario
describió como "llevar mis propios proyectos" — ni siquiera el lado tenant tiene
sus fases futuras completas todavía. Registrado como *suposición tomada* en el
spec, con una Fase 2 explícitamente diferida si hace falta gestión día a día
desde Plataforma más adelante.
