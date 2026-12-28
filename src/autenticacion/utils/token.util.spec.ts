import { afterEach, describe, expect, it, vi } from 'vitest';
import { hashToken, unhashToken } from './token.util.js';

const SECRETO = 'secreto-de-prueba';

describe('token.util (enlaces de correo)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('devuelve el correo de un token válido', () => {
    const token = hashToken('ana@correo.com', 'verificar-email', SECRETO);
    expect(unhashToken(token, 'verificar-email', SECRETO)).toBe('ana@correo.com');
  });

  it('rechaza un token usado para otro propósito', () => {
    const token = hashToken('ana@correo.com', 'verificar-email', SECRETO);
    expect(() => unhashToken(token, 'cambio-correo', SECRETO)).toThrow();
  });

  it('rechaza un token con la firma alterada', () => {
    const decoded = Buffer.from(hashToken('ana@correo.com', 'verificar-email', SECRETO), 'base64url').toString();
    const alterado = decoded.replace('ana@correo.com', 'otra@correo.com');
    expect(() => unhashToken(Buffer.from(alterado).toString('base64url'), 'verificar-email', SECRETO)).toThrow();
  });

  it('rechaza un token firmado con otro secreto', () => {
    const token = hashToken('ana@correo.com', 'verificar-email', SECRETO);
    expect(() => unhashToken(token, 'verificar-email', 'otro-secreto')).toThrow();
  });

  it('rechaza un token de más de 24 horas', () => {
    vi.useFakeTimers();
    const token = hashToken('ana@correo.com', 'verificar-email', SECRETO);
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);
    expect(() => unhashToken(token, 'verificar-email', SECRETO)).toThrow();
  });

  it('no firma sin secreto (no hay valor por defecto)', () => {
    expect(() => hashToken('ana@correo.com', 'verificar-email', '')).toThrow(/secreto/);
  });
});
