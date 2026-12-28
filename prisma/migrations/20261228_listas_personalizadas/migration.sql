-- CreateTable
CREATE TABLE "listas_personalizadas" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "descripcion" VARCHAR(200) NOT NULL DEFAULT '',
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "listas_personalizadas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listas_personalizadas_items" (
    "id" UUID NOT NULL,
    "lista_personalizada_id" UUID NOT NULL,
    "entrada_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "agregado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listas_personalizadas_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "listas_personalizadas_usuario_id_idx" ON "listas_personalizadas"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "listas_personalizadas_usuario_id_nombre_key" ON "listas_personalizadas"("usuario_id", "nombre");

-- CreateIndex
CREATE INDEX "listas_personalizadas_items_lista_personalizada_id_idx" ON "listas_personalizadas_items"("lista_personalizada_id");

-- CreateIndex
CREATE INDEX "listas_personalizadas_items_entrada_id_idx" ON "listas_personalizadas_items"("entrada_id");

-- CreateIndex
CREATE UNIQUE INDEX "listas_personalizadas_items_lista_personalizada_id_entrada__key" ON "listas_personalizadas_items"("lista_personalizada_id", "entrada_id");

-- AddForeignKey
ALTER TABLE "listas_personalizadas" ADD CONSTRAINT "listas_personalizadas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listas_personalizadas_items" ADD CONSTRAINT "listas_personalizadas_items_lista_personalizada_id_fkey" FOREIGN KEY ("lista_personalizada_id") REFERENCES "listas_personalizadas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listas_personalizadas_items" ADD CONSTRAINT "listas_personalizadas_items_entrada_id_fkey" FOREIGN KEY ("entrada_id") REFERENCES "listas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
