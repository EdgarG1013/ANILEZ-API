import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Entorno } from '../config/entorno.js';

// ─── Formato único de error ──────────────────────────────────────────────────
//   { ok: false, statusCode, mensaje, errores? }
// - `mensaje` siempre es un string legible para mostrar al usuario.
// - `errores` lista cada problema cuando hay varios (validación de DTOs).
// - Los errores no controlados se registran y responden un 500 genérico (sin detalles internos).

export interface RespuestaError {
  ok: false;
  statusCode: number;
  mensaje: string;
  errores?: string[];
}

// Traducción de los mensajes en inglés que generan las librerías (multer, passport, express).
// Los mensajes propios de la app ya vienen en español y no se tocan.
function traducir(statusCode: number, mensaje: string): string {
  if (statusCode === HttpStatus.TOO_MANY_REQUESTS) {
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  }
  if (mensaje === 'File too large') return 'El archivo es demasiado grande (máximo 4 MB).';
  if (mensaje === 'Unauthorized') return 'Debes iniciar sesión para continuar.';
  if (/^Cannot (GET|POST|PATCH|PUT|DELETE) /.test(mensaje)) return 'Ruta no encontrada.';
  return mensaje;
}

// En objetos anidados, ValidationPipe antepone la ruta del campo al mensaje ("datos.personajes.0.Falta…").
// Si el mensaje es uno propio (empieza en mayúscula), se quita la ruta para mostrarlo tal cual.
export const sinRutaDeCampo = (mensaje: string) => mensaje.replace(/^(?:[\w$]+\.)+(?=[A-ZÁÉÍÓÚÑ¿¡])/u, '');

const RUTAS_CALLBACK_OAUTH = /\/auth\/(google|discord)\/callback/;

@Catch()
export class FiltroExcepciones implements ExceptionFilter {
  private readonly logger = new Logger(FiltroExcepciones.name);

  constructor(private readonly config: ConfigService<Entorno, true>) {}

  catch(excepcion: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const cuerpo = this.construir(excepcion, req);

    // Si el usuario cancela o falla el login en Google/Discord, Passport lanza aquí.
    // En vez de mostrarle JSON en el dominio de la API, se le devuelve al frontend.
    if (RUTAS_CALLBACK_OAUTH.test(req.originalUrl ?? req.url)) {
      const frontend = this.config.get('FRONTEND_URL', { infer: true });
      return res.redirect(
        `${frontend}/auth/callback#error=${encodeURIComponent('No se pudo completar el inicio de sesión con el proveedor.')}`,
      );
    }

    res.status(cuerpo.statusCode).json(cuerpo);
  }

  private construir(excepcion: unknown, req: Request): RespuestaError {
    if (!(excepcion instanceof HttpException)) {
      this.logger.error(
        `Error no controlado en ${req.method} ${req.originalUrl ?? req.url}`,
        excepcion instanceof Error ? excepcion.stack : String(excepcion),
      );
      return {
        ok: false,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        mensaje: 'Ocurrió un error inesperado. Inténtalo de nuevo más tarde.',
      };
    }

    const statusCode = excepcion.getStatus();
    const respuesta = excepcion.getResponse();
    const mensajeOriginal =
      typeof respuesta === 'string'
        ? respuesta
        : (respuesta as { message?: string | string[] }).message ?? excepcion.message;

    if (Array.isArray(mensajeOriginal)) {
      const errores = mensajeOriginal.map(sinRutaDeCampo);
      return {
        ok: false,
        statusCode,
        mensaje: errores[0] ?? 'Datos inválidos',
        errores,
      };
    }

    return {
      ok: false,
      statusCode,
      mensaje: traducir(statusCode, mensajeOriginal),
    };
  }
}
