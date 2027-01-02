-- CreateEnum
CREATE TYPE "EstadoProyectoPlataforma" AS ENUM ('PLANIFICADO', 'EN_CURSO', 'PAUSADO', 'TERMINADO', 'CANCELADO');

-- CreateTable
CREATE TABLE "proyectos_plataforma" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "cliente" TEXT,
    "responsable" TEXT,
    "presupuesto" DECIMAL(14,2),
    "estado" "EstadoProyectoPlataforma" NOT NULL DEFAULT 'PLANIFICADO',
    "fechaInicio" TIMESTAMP(3),
    "fechaFinEstimada" TIMESTAMP(3),
    "horasAcumuladas" DECIMAL(10,2),
    "costoAcumulado" DECIMAL(14,2),
    "origenTenantId" TEXT,
    "origenTenantNombre" TEXT,
    "origenProyectoId" TEXT,
    "origenProyectoNombre" TEXT,
    "fechaCopia" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proyectos_plataforma_pkey" PRIMARY KEY ("id")
);

