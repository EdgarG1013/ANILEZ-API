import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Entorno } from '../../config/entorno.js';

export interface JwtPayload {
  sub: string;
  correo: string;
  /** Versión de sesión del usuario al emitir el token (ausente en tokens antiguos = 0) */
  ver?: number;
  /** Solo presente en tokens que NO son de acceso (p. ej. el código de intercambio OAuth) */
  tipo?: string;
  /** "Recuérdame": define la duración de los tokens que se vuelvan a emitir en esta sesión */
  rec?: boolean;
  iat?: number;
}

export interface UsuarioAutenticado {
  id: string;
  nombre: string;
  correo: string;
  /** Momento (epoch en segundos) en que se emitió el token de esta petición */
  iat: number;
  /** Si la sesión se inició con "Recuérdame" (los tokens anteriores a esto cuentan como sí) */
  recordar: boolean;
}

@Injectable()
export class JwtEstrategia extends PassportStrategy(Strategy) {
  constructor(
    private prisma: PrismaService,
    config: ConfigService<Entorno, true>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_SECRET', { infer: true }),
    });
  }

  async validate(payload: JwtPayload): Promise<UsuarioAutenticado> {
    // Un código de intercambio OAuth (u otro token de propósito especial) no sirve como token de acceso
    if (payload.tipo) {
      throw new UnauthorizedException('Token inválido');
    }

    const usuario = await this.prisma.usuarios.findUnique({
      where: { id: payload.sub },
      select: { id: true, nombre: true, correo: true, sesion_version: true },
    });

    if (!usuario || (payload.ver ?? 0) !== usuario.sesion_version) {
      throw new UnauthorizedException('Tu sesión expiró. Inicia sesión de nuevo.');
    }

    return {
      id: usuario.id,
      nombre: usuario.nombre,
      correo: usuario.correo,
      iat: payload.iat ?? 0,
      recordar: payload.rec ?? true,
    };
  }
}
