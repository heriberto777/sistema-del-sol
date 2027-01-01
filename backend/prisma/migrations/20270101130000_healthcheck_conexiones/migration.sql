-- Health check de conexiones (aplicaciones-healthcheck-conexiones): estado
-- computado por el propio backend tras un intento de red a pedido (nunca
-- automático en segundo plano, nunca usa un secreto real) — no es un campo
-- de clasificación que el usuario elige, no está sujeto al principio 1.4
-- de la constitución (texto libre para catalogar la variedad real del
-- usuario); es un conjunto cerrado y estable por diseño.

-- CreateEnum
CREATE TYPE "EstadoVerificacionConexion" AS ENUM ('SIN_VERIFICAR', 'OK', 'FALLO', 'MANUAL');

-- AlterTable
ALTER TABLE "aplicacion_conexiones"
  ADD COLUMN "ultimaVerificacionFecha" TIMESTAMP(3),
  ADD COLUMN "ultimaVerificacionEstado" "EstadoVerificacionConexion" NOT NULL DEFAULT 'SIN_VERIFICAR',
  ADD COLUMN "ultimaVerificacionNota" TEXT;
