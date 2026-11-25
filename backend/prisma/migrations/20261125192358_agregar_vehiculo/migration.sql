-- CreateEnum
CREATE TYPE "TipoVehiculo" AS ENUM ('AUTOMOVIL', 'SUV', 'PICKUP', 'VAN', 'MOTOCICLETA', 'CAMION', 'BUS');

-- CreateEnum
CREATE TYPE "CondicionVehiculo" AS ENUM ('NUEVO', 'USADO');

-- CreateEnum
CREATE TYPE "TransmisionVehiculo" AS ENUM ('MANUAL', 'AUTOMATICA');

-- CreateEnum
CREATE TYPE "CombustibleVehiculo" AS ENUM ('GASOLINA', 'DIESEL', 'HIBRIDO', 'ELECTRICO', 'GAS');

-- CreateEnum
CREATE TYPE "EstadoVehiculo" AS ENUM ('ACTIVO', 'PAUSADO', 'RESERVADO', 'VENDIDO');

-- CreateTable
CREATE TABLE "vehiculos" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "tipo" "TipoVehiculo" NOT NULL,
    "condicion" "CondicionVehiculo" NOT NULL,
    "transmision" "TransmisionVehiculo" NOT NULL,
    "combustible" "CombustibleVehiculo" NOT NULL,
    "kilometraje" INTEGER,
    "color" TEXT,
    "placa" TEXT,
    "chasis" TEXT,
    "estado" "EstadoVehiculo" NOT NULL DEFAULT 'ACTIVO',
    "precio" DECIMAL(14,2) NOT NULL,
    "moneda" TEXT NOT NULL DEFAULT 'USD',
    "ubicacion" TEXT NOT NULL,
    "descripcion" TEXT,
    "caracteristicas" TEXT[],
    "agenteId" TEXT,
    "destacado" BOOLEAN NOT NULL DEFAULT false,
    "visibleEnPortal" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehiculos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imagenes_vehiculo" (
    "id" TEXT NOT NULL,
    "vehiculoId" TEXT NOT NULL,
    "imagen" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imagenes_vehiculo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vehiculos_tenantId_codigo_key" ON "vehiculos"("tenantId", "codigo");

-- AddForeignKey
ALTER TABLE "vehiculos" ADD CONSTRAINT "vehiculos_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehiculos" ADD CONSTRAINT "vehiculos_agenteId_fkey" FOREIGN KEY ("agenteId") REFERENCES "empleados"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imagenes_vehiculo" ADD CONSTRAINT "imagenes_vehiculo_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "vehiculos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

