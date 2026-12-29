-- Títulos propios: anime y manga que cada usuario crea a mano, fuera del catálogo de Tenrai
-- CreateTable
CREATE TABLE "titulos_propios" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "medio" VARCHAR(10) NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "datos" JSONB NOT NULL,
    "estado" VARCHAR(20) NOT NULL,
    "progreso" INTEGER NOT NULL DEFAULT 0,
    "puntuacion" INTEGER NOT NULL DEFAULT 0,
    "favorito" BOOLEAN NOT NULL DEFAULT false,
    "notas" TEXT NOT NULL DEFAULT '',
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "titulos_propios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "titulos_propios_usuario_id_idx" ON "titulos_propios"("usuario_id");

-- AddForeignKey
ALTER TABLE "titulos_propios" ADD CONSTRAINT "titulos_propios_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

