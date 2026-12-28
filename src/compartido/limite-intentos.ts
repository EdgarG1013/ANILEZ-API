import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

// ─── Límite de intentos por IP ───────────────────────────────────────────────
// Reemplaza a @nestjs/throttler: esa librería está publicada en CommonJS y hace
// require('@nestjs/common'), que en Nest 12 es solo ESM. Vercel no permite require()
// de módulos ESM y la función moría al arrancar (ERR_REQUIRE_ESM).
//
// Ventana fija por IP + ruta, en memoria: en Vercel cada instancia lleva su propia
// cuenta, igual que pasaba con throttler. Para un límite global haría falta Redis/KV.

export interface OpcionesLimite {
  /** Peticiones permitidas dentro de la ventana */
  limite: number;
  /** Duración de la ventana en milisegundos */
  ventanaMs: number;
}

const CLAVE_METADATA = 'anilez:limite-intentos';
const POR_DEFECTO: OpcionesLimite = { limite: 60, ventanaMs: 60_000 };
const MAX_REGISTROS = 10_000;

/** Ajusta el límite de un endpoint o de todo un controlador */
export const LimiteIntentos = (opciones: OpcionesLimite) => SetMetadata(CLAVE_METADATA, opciones);

interface Registro {
  conteo: number;
  reinicio: number;
}

@Injectable()
export class LimiteIntentosGuard implements CanActivate {
  private readonly registros = new Map<string, Registro>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const { limite, ventanaMs } =
      this.reflector.getAllAndOverride<OpcionesLimite | undefined>(CLAVE_METADATA, [
        context.getHandler(),
        context.getClass(),
      ]) ?? POR_DEFECTO;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const ahora = Date.now();
    const ip = req.ip ?? req.socket?.remoteAddress ?? 'desconocida';
    const clave = `${ip}|${context.getClass().name}.${context.getHandler().name}`;

    this.limpiarSiHaceFalta(ahora);

    let registro = this.registros.get(clave);
    if (!registro || registro.reinicio <= ahora) {
      registro = { conteo: 0, reinicio: ahora + ventanaMs };
      this.registros.set(clave, registro);
    }
    registro.conteo++;

    if (registro.conteo > limite) {
      res.setHeader('Retry-After', String(Math.ceil((registro.reinicio - ahora) / 1000)));
      throw new HttpException(
        'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  /** Evita que el mapa crezca sin límite en una instancia de larga vida */
  private limpiarSiHaceFalta(ahora: number) {
    if (this.registros.size < MAX_REGISTROS) return;
    for (const [clave, registro] of this.registros) {
      if (registro.reinicio <= ahora) this.registros.delete(clave);
    }
  }
}
