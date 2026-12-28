// Importa el módulo raíz compilado con require(esm) desactivado, como en el runtime de Vercel.
// Si alguna dependencia CommonJS hace require() de un paquete solo-ESM (p. ej. @nestjs/common 12),
// falla aquí, durante el build o en el CI, en lugar de tumbar la función en producción (ERR_REQUIRE_ESM).
// Solo evalúa los módulos: no arranca la app ni se conecta a la base de datos.
//
// Uso: node --no-experimental-require-module scripts/verificar-esm.mjs

// Importar AppModule ejecuta ConfigModule.forRoot, que valida las variables de entorno.
// En el CI no hay .env: se completan con valores ficticios SOLO las que falten, porque aquí
// se verifica la carga de módulos, no la configuración (eso lo valida la app al arrancar).
const FICTICIAS = {
  DATABASE_URL: 'postgresql://verificacion:verificacion@localhost:5432/verificacion',
  SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'verificacion',
  JWT_SECRET: 'verificacion',
  GOOGLE_CLIENT_ID: 'verificacion',
  GOOGLE_CLIENT_SECRET: 'verificacion',
  DISCORD_CLIENT_ID: 'verificacion',
  DISCORD_CLIENT_SECRET: 'verificacion',
  MAIL_HOST: 'localhost',
  MAIL_USERNAME: 'verificacion',
  MAIL_PASSWORD: 'verificacion',
};
for (const [clave, valor] of Object.entries(FICTICIAS)) {
  if (!process.env[clave]) process.env[clave] = valor;
}

const fallar = (err) => {
  console.error('✘ El build no arrancaría en Vercel:');
  console.error(err);
  process.exit(1);
};
// Algunos errores de carga llegan como promesas rechazadas después del import
process.on('unhandledRejection', fallar);
process.on('uncaughtException', fallar);

try {
  await import('../dist/app.module.js');
  // Dar margen a que se resuelvan los efectos asíncronos de la carga antes de dar el OK
  await new Promise((r) => setTimeout(r, 300));
  console.log('✔ Dependencias compatibles con el runtime de Vercel (sin require de módulos ESM)');
} catch (err) {
  fallar(err);
}
