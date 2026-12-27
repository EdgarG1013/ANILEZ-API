// Configuración de la CLI de Prisma.
// Las URLs de conexión viven en prisma/schema.prisma (url y directUrl); aquí solo se cargan
// las variables de .env, porque con prisma.config.ts la CLI ya no las carga sola.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
});
