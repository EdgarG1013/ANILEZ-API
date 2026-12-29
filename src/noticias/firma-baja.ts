import * as crypto from 'crypto';

// ─── Firma del enlace "darse de baja" de los correos de noticias ─────────────
// El enlace tiene que funcionar sin iniciar sesión y sin vencer (un correo de hace meses
// también debe poder darse de baja), así que lleva el id del usuario y una firma HMAC.
// Solo permite una cosa: desactivar los correos de noticias de ese usuario.

const PROPOSITO = 'baja-correo-noticias';

export function firmarBaja(usuarioId: string, secreto: string): string {
  return crypto.createHmac('sha256', secreto).update(`${PROPOSITO}:${usuarioId}`).digest('hex');
}

export function verificarBaja(usuarioId: string, firma: string, secreto: string): boolean {
  const esperada = Buffer.from(firmarBaja(usuarioId, secreto), 'hex');
  const recibida = Buffer.from(/^[0-9a-f]+$/i.test(firma) ? firma : '', 'hex');
  return recibida.length === esperada.length && crypto.timingSafeEqual(recibida, esperada);
}
