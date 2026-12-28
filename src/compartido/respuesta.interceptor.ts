import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';

// ─── Formato único de respuesta ──────────────────────────────────────────────
// Toda respuesta exitosa sale como:
//   { ok: true, mensaje?: string, data?: T }
// Los servicios que ya devuelven ese formato pasan tal cual; cualquier otro valor
// (arrays, objetos del catálogo, etc.) se envuelve en `data`.
// Los errores los formatea FiltroExcepciones con { ok: false, statusCode, mensaje, errores? }.

export interface Respuesta<T = unknown> {
  ok: true;
  mensaje?: string;
  data?: T;
}

function yaTieneFormato(valor: unknown): valor is Respuesta {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor) && (valor as { ok?: unknown }).ok === true;
}

@Injectable()
export class RespuestaInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((valor) => {
        // Handlers que responden por su cuenta (@Res, redirecciones) devuelven undefined
        if (valor === undefined) return valor;
        return yaTieneFormato(valor) ? valor : { ok: true, data: valor };
      }),
    );
  }
}
