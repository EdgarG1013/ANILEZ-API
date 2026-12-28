import { describe, expect, it } from 'vitest';
import { lastValueFrom, of } from 'rxjs';
import { RespuestaInterceptor } from './respuesta.interceptor.js';

const ejecutar = (valor: unknown) =>
  lastValueFrom(new RespuestaInterceptor().intercept({} as never, { handle: () => of(valor) }));

describe('RespuestaInterceptor', () => {
  it('envuelve arrays y objetos sueltos en { ok, data }', async () => {
    expect(await ejecutar([1, 2])).toEqual({ ok: true, data: [1, 2] });
    expect(await ejecutar({ id: 1 })).toEqual({ ok: true, data: { id: 1 } });
  });

  it('deja pasar las respuestas que ya tienen el formato', async () => {
    const r = { ok: true, mensaje: 'Hecho', data: { x: 1 } };
    expect(await ejecutar(r)).toBe(r);
  });

  it('no toca las respuestas manuales (@Res / redirecciones)', async () => {
    expect(await ejecutar(undefined)).toBeUndefined();
  });
});
