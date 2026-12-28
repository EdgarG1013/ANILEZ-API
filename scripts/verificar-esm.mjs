// Importa el módulo raíz compilado con require(esm) desactivado, como en el runtime de Vercel.
// Si alguna dependencia CommonJS hace require() de un paquete solo-ESM (p. ej. @nestjs/common 12),
// falla aquí, durante el build, en lugar de tumbar la función en producción (ERR_REQUIRE_ESM).
// Solo evalúa los módulos: no arranca la app ni se conecta a la base de datos.
//
// Uso: node --no-experimental-require-module scripts/verificar-esm.mjs

try {
  await import('../dist/app.module.js');
  console.log('✔ Dependencias compatibles con el runtime de Vercel (sin require de módulos ESM)');
} catch (err) {
  console.error('✘ El build no arrancaría en Vercel:');
  console.error(err);
  process.exit(1);
}
