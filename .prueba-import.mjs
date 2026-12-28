import('./dist/app.module.js')
  .then(() => console.log('IMPORT OK'))
  .catch((e) => { console.log('IMPORT FALLA:', e.code, String(e.message).split('\n')[0].slice(0, 220)); process.exit(1); });
