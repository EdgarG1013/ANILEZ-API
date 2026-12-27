import * as crypto from 'crypto';

// ─── Tokens firmados para enlaces de correo ──────────────────────────────────
// Formato (base64url): `${proposito}:${email}:${timestamp}:${firmaHmac}`
//
// - El propósito evita que un token de verificación sirva para confirmar un
//   cambio de correo (y viceversa).
// - La firma se compara en tiempo constante.
// - No existe un secreto por defecto: si falta la variable, falla en voz alta.

export type PropositoToken = 'verificar-email' | 'cambio-correo';

const VIGENCIA_MS = 24 * 60 * 60 * 1000; // 24 horas

function obtenerSecreto(): string {
  const secreto = process.env.EMAIL_TOKEN_SECRET || process.env.JWT_SECRET;
  if (!secreto) {
    throw new Error('Falta EMAIL_TOKEN_SECRET (o JWT_SECRET) en las variables de entorno');
  }
  return secreto;
}

function firmar(payload: string): string {
  return crypto.createHmac('sha256', obtenerSecreto()).update(payload).digest('hex');
}

export function hashToken(email: string, proposito: PropositoToken): string {
  const payload = `${proposito}:${email}:${Date.now()}`;
  return Buffer.from(`${payload}:${firmar(payload)}`).toString('base64url');
}

export function unhashToken(token: string, proposito: PropositoToken): string {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf-8');
    const parts = decoded.split(':');
    if (parts.length < 4) throw new Error('Token inválido');

    const firma = parts.pop()!;
    const timestamp = Number(parts.pop()!);
    const propositoToken = parts.shift()!;
    const email = parts.join(':');

    if (propositoToken !== proposito) throw new Error('Propósito inválido');
    if (!Number.isFinite(timestamp)) throw new Error('Timestamp inválido');

    const esperada = Buffer.from(firmar(`${propositoToken}:${email}:${timestamp}`), 'hex');
    const recibida = Buffer.from(firma, 'hex');
    if (recibida.length !== esperada.length || !crypto.timingSafeEqual(recibida, esperada)) {
      throw new Error('Firma inválida');
    }

    const edad = Date.now() - timestamp;
    if (edad < 0 || edad > VIGENCIA_MS) throw new Error('Token expirado');

    return email;
  } catch {
    throw new Error('Token de verificación inválido o expirado');
  }
}
