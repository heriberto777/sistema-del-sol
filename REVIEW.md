# REVIEW.md — qué lee el revisor antes que nada

Resumen siempre inicia con el conteo: *"N hallazgos: X bloqueantes, Y nits"*, antes de
cualquier otra cosa.

## Qué falla de verdad en este proyecto (las clases de defecto que realmente duelen)

1. **Fuga de datos entre tenants.** Una query (incluso a una tabla "hija" sin
   `tenantId` propio: `stock`, `precios`, `linea_factura`, `linea_asiento`) que llega a
   datos de otro tenant porque se saltó `TenantPrismaService` o resolvió un id de tabla
   hija sin validar antes al padre. Ver `docs/ARCHITECTURE.md` → IDOR real ya encontrado
   y corregido una vez; cualquier repetición es bloqueante.
2. **Transacción con el cliente equivocado.** Un helper (ej. `validarPertenencia`)
   invocado desde dentro de un `$transaction` que usa el cliente top-level en vez del
   `tx` recibido — con RLS activo, cae en otra conexión sin el `SET LOCAL` y falla en
   silencio o devuelve 0 filas. Bloqueante.
3. **Permiso decidido en el frontend.** Cualquier control de autorización que viva solo
   en el filtrado de sidebar/botones del frontend, sin el guard equivalente
   (`@Permissions`/`@PlatformPermissions`) en el backend. Bloqueante.
4. **Secreto expuesto.** Un valor de credencial (no solo su nombre de variable) guardado
   en texto plano, devuelto por un `GET`, o commiteado. Bloqueante.
5. **Migración de Prisma sin aviso.** Un cambio que toca `schema.prisma` o genera una
   migración sin que el agente lo haya señalado explícitamente al usuario, con los
   comandos de backfill/seed de producción necesarios. Bloqueante.
6. **Listado sin paginar.** Un `findMany()` nuevo sobre una tabla que puede crecer sin
   límite, sin seguir el contrato `ListadoQueryDto`/`PaginaResultado<T>`.
7. **CRUD de entidad metido en un modal.** Viola la regla de "modal solo para
   notificaciones" (ver constitución, principio 3.3) — crear/editar/ver de una entidad va
   en página propia salvo las excepciones ya listadas ahí.
8. **Mensaje de error adivinado.** Un `onError` de mutation con texto fijo en vez de
   `mensajeErrorApi` — no bloqueante por sí solo, pero repetido es nit.

## Paths a saltar

- `**/*.generated.*`, `prisma/migrations/**/migration.sql` (generado, no se revisa a
  mano — se revisa el *modelo* en `schema.prisma`, no el SQL emitido).
- `node_modules/`, `dist/`, `.next/` (no aplica a este stack pero por si acaso),
  `coverage/`.
- Fixtures y datos de seed (`prisma/seed.ts` se revisa por lógica, no por los valores de
  ejemplo que carga).

## Nit cap

Máximo **3 nits** por review. El resto se descarta — no se reporta una lista larga de
hallazgos menores.

## Rutas siempre-humano (nunca se mergean solas)

- Cualquier cambio en `backend/prisma/schema.prisma` o una migración nueva.
- Cualquier cambio en autenticación/autorización (`JwtAuthGuard`, `PlatformAuthGuard`,
  `PermissionsGuard`, `PlatformPermissionsGuard`, `*-roles-base.ts`).
- Cualquier cambio en facturación de plataforma, pasarela de pago o webhooks públicos
  (`facturacion-plataforma/`, `pasarela/`).
- Cualquier cambio en `.env.example`, secretos, o `ENCRYPTION_KEY`/cifrado.
- Cualquier cambio en CI/workflows o en el propio harness (`.claude/`, `CLAUDE.md`).

Estas rutas quedan listadas aquí a título informativo; para que `rsc risk` las fuerce a
tier 2 automáticamente hace falta reflejarlas en `.rsc/sello-config.json` → `risk.raise`
(pendiente — no configurado todavía en este repo).
