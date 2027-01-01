-- CreateTable
CREATE TABLE "aplicacion_vinculos" (
    "id" TEXT NOT NULL,
    "origenId" TEXT NOT NULL,
    "destinoId" TEXT NOT NULL,
    "nota" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aplicacion_vinculos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "aplicacion_vinculos_origenId_destinoId_key" ON "aplicacion_vinculos"("origenId", "destinoId");

-- AddForeignKey
ALTER TABLE "aplicacion_vinculos" ADD CONSTRAINT "aplicacion_vinculos_origenId_fkey" FOREIGN KEY ("origenId") REFERENCES "aplicaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_vinculos" ADD CONSTRAINT "aplicacion_vinculos_destinoId_fkey" FOREIGN KEY ("destinoId") REFERENCES "aplicaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
