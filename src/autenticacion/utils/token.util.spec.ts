import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashToken, unhashToken } from './token.util.js';

describe('token.util (enlaces de correo)', () => {
  beforeEach(() => {
    process.env.EMAIL_TOKEN_SECRET = 'secreto-de-prueba';
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('devuelve el correo de un token válido', () => {
    const token = hashToken('ana@correo.com', 'verificar-email');
    expect(unhashToken(token, 'verificar-email')).toBe('ana@correo.com');
  });

  it('rechaza un token usado para otro propósito', () => {
    const token = hashToken('ana@correo.com', 'verificar-email');
    expect(() => unhashToken(token, 'cambio-correo')).toThrow();
  });

  it('rechaza un token con la firma alterada', () => {
    const decoded = Buffer.from(hashToken('ana@correo.com', 'verificar-email'), 'base64url').toString();
    const alterado = decoded.replace('ana@correo.com', 'otra@correo.com');
    expect(() => unhashToken(Buffer.from(alterado).toString('base64url'), 'verificar-email')).toThrow();
  });

  it('rechaza un token firmado con otro secreto', () => {
    const token = hashToken('ana@correo.com', 'verificar-email');
    process.env.EMAIL_TOKEN_SECRET = 'otro-secreto';
    expect(() => unhashToken(token, 'verificar-email')).toThrow();
  });

  it('rechaza un token de más de 24 horas', () => {
    vi.useFakeTimers();
    const token = hashToken('ana@correo.com', 'verificar-email');
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);
    expect(() => unhashToken(token, 'verificar-email')).toThrow();
  });

  it('falla si no hay secreto configurado (sin valor por defecto)', () => {
    delete process.env.EMAIL_TOKEN_SECRET;
    const jwt = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    try {
      expect(() => hashToken('ana@correo.com', 'verificar-email')).toThrow(/EMAIL_TOKEN_SECRET/);
    } finally {
      if (jwt !== undefined) process.env.JWT_SECRET = jwt;
    }
  });
});
