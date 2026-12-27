import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Entorno } from '../config/entorno.js';
import { hashToken, unhashToken, type PropositoToken } from './utils/token.util.js';

/** Firma y verifica los tokens de los enlaces de correo con el secreto de la configuración */
@Injectable()
export class TokenCorreoService {
  private readonly secreto: string;

  constructor(config: ConfigService<Entorno, true>) {
    this.secreto =
      config.get('EMAIL_TOKEN_SECRET', { infer: true }) ?? config.get('JWT_SECRET', { infer: true });
  }

  generar(email: string, proposito: PropositoToken): string {
    return hashToken(email, proposito, this.secreto);
  }

  /** Devuelve el correo del token o lanza si es inválido, ajeno al propósito o expiró */
  leer(token: string, proposito: PropositoToken): string {
    return unhashToken(token, proposito, this.secreto);
  }
}
