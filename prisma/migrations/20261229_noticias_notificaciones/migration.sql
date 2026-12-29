-- Noticias de Tenrai guardadas localmente, sus relaciones con anime/manga, notificaciones por usuario
-- y preferencias de notificación (en la app y resumen por correo).

-- AlterTable
ALTER TABLE "preferencias" ADD COLUMN     "correo_noticias" VARCHAR(10) NOT NULL DEFAULT 'diario',
ADD COLUMN     "notif_noticias" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ultimo_correo_noticias" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "noticias" (
    "id" INTEGER NOT NULL,
    "titulo" VARCHAR(300) NOT NULL,
    "extracto" TEXT NOT NULL DEFAULT '',
    "img" TEXT,
    "autor" VARCHAR(60),
    "url" TEXT NOT NULL,
    "publicada_en" TIMESTAMP(3) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "noticias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "noticias_relaciones" (
    "noticia_id" INTEGER NOT NULL,
    "medio" VARCHAR(10) NOT NULL,
    "tenrai_id" VARCHAR(50) NOT NULL,
    "nombre" VARCHAR(300) NOT NULL,

    CONSTRAINT "noticias_relaciones_pkey" PRIMARY KEY ("noticia_id","medio","tenrai_id")
);

-- CreateTable
CREATE TABLE "notificaciones" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "noticia_id" INTEGER NOT NULL,
    "titulos" TEXT[],
    "leida" BOOLEAN NOT NULL DEFAULT false,
    "enviada_por_correo" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "noticias_publicada_en_idx" ON "noticias"("publicada_en");

-- CreateIndex
CREATE INDEX "noticias_relaciones_tenrai_id_medio_idx" ON "noticias_relaciones"("tenrai_id", "medio");

-- CreateIndex
CREATE INDEX "notificaciones_usuario_id_creado_en_idx" ON "notificaciones"("usuario_id", "creado_en");

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_usuario_id_noticia_id_key" ON "notificaciones"("usuario_id", "noticia_id");

-- CreateIndex
CREATE INDEX "listas_tenrai_id_medio_idx" ON "listas"("tenrai_id", "medio");

-- AddForeignKey
ALTER TABLE "noticias_relaciones" ADD CONSTRAINT "noticias_relaciones_noticia_id_fkey" FOREIGN KEY ("noticia_id") REFERENCES "noticias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_noticia_id_fkey" FOREIGN KEY ("noticia_id") REFERENCES "noticias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

