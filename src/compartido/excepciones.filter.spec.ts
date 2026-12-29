import { describe, expect, it } from 'vitest';
import { sinRutaDeCampo } from './excepciones.filter.js';

describe('sinRutaDeCampo', () => {
  it('quita la ruta de los campos anidados cuando el mensaje es propio', () => {
    expect(sinRutaDeCampo('datos.Las imágenes deben ser direcciones http(s) válidas')).toBe(
      'Las imágenes deben ser direcciones http(s) válidas',
    );
    expect(sinRutaDeCampo('datos.personajes.0.Cada personaje necesita un nombre')).toBe('Cada personaje necesita un nombre');
  });

  it('deja intactos los mensajes por defecto (en minúscula) y los de primer nivel', () => {
    expect(sinRutaDeCampo('datos.personajes.0.property extra should not exist')).toBe(
      'datos.personajes.0.property extra should not exist',
    );
    expect(sinRutaDeCampo('El nombre de la lista es obligatorio')).toBe('El nombre de la lista es obligatorio');
  });
});
