import { describe, expect, it } from 'vitest';
import { validarImagen, TAMANO_MAXIMO_IMAGEN } from './imagen.util.js';

const archivo = (bytes: number[] | Buffer, nombre = 'foto.png') => {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  return { buffer, size: buffer.length, mimetype: 'image/png', originalname: nombre };
};

describe('validarImagen', () => {
  it('detecta PNG y JPG por su contenido', () => {
    expect(validarImagen(archivo([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])).extension).toBe('png');
    expect(validarImagen(archivo([0xff, 0xd8, 0xff, 0xe0, 0])).extension).toBe('jpg');
  });

  it('ignora la extensión del nombre que manda el cliente', () => {
    const r = validarImagen(archivo([0xff, 0xd8, 0xff, 0xe0, 0], 'malicioso.html'));
    expect(r.extension).toBe('jpg');
    expect(r.contentType).toBe('image/jpeg');
  });

  it('rechaza contenido que no es imagen aunque se llame .png', () => {
    expect(() => validarImagen(archivo(Buffer.from('<script>alert(1)</script>'), 'x.png'))).toThrow(/Formato/);
  });

  it('rechaza la petición sin archivo', () => {
    expect(() => validarImagen(undefined)).toThrow(/adjuntar/);
  });

  it('rechaza archivos de más de 4 MB', () => {
    const grande = Buffer.alloc(TAMANO_MAXIMO_IMAGEN + 1);
    grande.set([0xff, 0xd8, 0xff]);
    expect(() => validarImagen(archivo(grande))).toThrow(/4 MB/);
  });
});
