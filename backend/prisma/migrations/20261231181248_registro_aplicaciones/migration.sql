CREATE TABLE "aplicaciones" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "repositorioUrl" TEXT,
    "stackTecnico" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aplicaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aplicacion_conexiones" (
    "id" TEXT NOT NULL,
    "aplicacionId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "entorno" TEXT NOT NULL,
    "host" TEXT,
    "variablesEntorno" TEXT[],
    "notas" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aplicacion_conexiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aplicacion_objetos_bd" (
    "id" TEXT NOT NULL,
    "aplicacionId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "uso" TEXT NOT NULL,
    "esquema" TEXT,
    "descripcion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aplicacion_objetos_bd_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aplicacion_documentos" (
    "id" TEXT NOT NULL,
    "aplicacionId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aplicacion_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aplicacion_cambios" (
    "id" TEXT NOT NULL,
    "aplicacionId" TEXT NOT NULL,
    "version" TEXT,
    "tipo" TEXT NOT NULL,
    "resumen" TEXT NOT NULL,
    "detalle" TEXT,
    "notasRollback" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aplicacion_cambios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aplicacion_cambio_objetos_bd" (
    "id" TEXT NOT NULL,
    "cambioId" TEXT NOT NULL,
    "objetoBdId" TEXT,
    "nombreObjetoSnapshot" TEXT NOT NULL,

    CONSTRAINT "aplicacion_cambio_objetos_bd_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aplicacion_cambio_conexiones" (
    "id" TEXT NOT NULL,
    "cambioId" TEXT NOT NULL,
    "conexionId" TEXT,
    "nombreConexionSnapshot" TEXT NOT NULL,

    CONSTRAINT "aplicacion_cambio_conexiones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "aplicaciones_nombre_key" ON "aplicaciones"("nombre");

-- AddForeignKey

-- AddForeignKey
ALTER TABLE "aplicacion_conexiones" ADD CONSTRAINT "aplicacion_conexiones_aplicacionId_fkey" FOREIGN KEY ("aplicacionId") REFERENCES "aplicaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_objetos_bd" ADD CONSTRAINT "aplicacion_objetos_bd_aplicacionId_fkey" FOREIGN KEY ("aplicacionId") REFERENCES "aplicaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_documentos" ADD CONSTRAINT "aplicacion_documentos_aplicacionId_fkey" FOREIGN KEY ("aplicacionId") REFERENCES "aplicaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_cambios" ADD CONSTRAINT "aplicacion_cambios_aplicacionId_fkey" FOREIGN KEY ("aplicacionId") REFERENCES "aplicaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_cambio_objetos_bd" ADD CONSTRAINT "aplicacion_cambio_objetos_bd_cambioId_fkey" FOREIGN KEY ("cambioId") REFERENCES "aplicacion_cambios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_cambio_objetos_bd" ADD CONSTRAINT "aplicacion_cambio_objetos_bd_objetoBdId_fkey" FOREIGN KEY ("objetoBdId") REFERENCES "aplicacion_objetos_bd"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_cambio_conexiones" ADD CONSTRAINT "aplicacion_cambio_conexiones_cambioId_fkey" FOREIGN KEY ("cambioId") REFERENCES "aplicacion_cambios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicacion_cambio_conexiones" ADD CONSTRAINT "aplicacion_cambio_conexiones_conexionId_fkey" FOREIGN KEY ("conexionId") REFERENCES "aplicacion_conexiones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

