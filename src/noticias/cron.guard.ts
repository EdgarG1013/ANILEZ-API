import { CanActivate, ExecutionContext, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import type { Request } from 'express';
import type { Entorno } from '../config/entorno.js';

/**
 * Protege las tareas programadas: solo pasa quien manda "Authorization: Bearer <CRON_SECRET>"
 * (el workflow de GitHub Actions). Sin CRON_SECRET configurado, las tareas quedan deshabilitadas.
 */
@Injectable()
export class CronGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Entorno, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const secreto = this.config.get('CRON_SECRET', { infer: true });
    if (!secreto) throw new ServiceUnavailableException('Las tareas programadas no están configuradas');

    const cabecera = context.switchToHttp().getRequest<Request>().headers.authorization ?? '';
    const recibido = crypto.createHash('sha256').update(cabecera).digest();
    const esperado = crypto.createHash('sha256').update(`Bearer ${secreto}`).digest();
    // Se comparan los hashes (mismo largo) en tiempo constante
    if (!crypto.timingSafeEqual(recibido, esperado)) throw new UnauthorizedException('No autorizado');
    return true;
  }
}
