import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Entorno } from '../config/entorno.js';
import { firmarBaja } from './firma-baja.js';
import { asuntoResumen, htmlResumen, textoPlanoResumen } from './plantilla-resumen.js';

// ─── Resumen de noticias por correo ──────────────────────────────────────────
// Cada usuario elige la frecuencia en Configuración (diario, semanal o nunca). La tarea
// periódica envía el resumen a quienes ya les toca y tienen notificaciones sin enviar.
// Sale desde MAIL_NOTICIAS_FROM (info@anilez.site) por el mismo SMTP que el resto de correos.

const HORA = 60 * 60 * 1000;
/** Margen de una hora para que la tarea horaria no corra el envío un día por llegar tarde */
const INTERVALO_MS = { diario: 24 * HORA - HORA, semanal: 7 * 24 * HORA - HORA } as const;
/** Lo más viejo que entra en un resumen (un semanal cubre 7 días + margen) */
const VENTANA_MS = 8 * 24 * HORA;
const MAX_NOTICIAS_POR_CORREO = 10;
const USUARIOS_POR_EJECUCION = 25;

export type FrecuenciaCorreo = 'nunca' | 'diario' | 'semanal';

export interface ResultadoResumen {
  enviados: number;
  fallidos: number;
  /** Quedaron usuarios por atender (se siguen en la próxima ejecución) */
  pendientes: boolean;
}

@Injectable()
export class ResumenCorreoService {
  private readonly logger = new Logger(ResumenCorreoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Entorno, true>,
  ) {}

  /** URL para darse de baja sin iniciar sesión (la usan el pie del correo y List-Unsubscribe) */
  urlBaja(usuarioId: string): string {
    const backend = this.config.get('BACKEND_URL', { infer: true }).replace(/\/$/, '');
    return `${backend}/notificaciones/baja?u=${usuarioId}&f=${firmarBaja(usuarioId, this.secretoBaja())}`;
  }

  secretoBaja(): string {
    return this.config.get('EMAIL_TOKEN_SECRET', { infer: true }) ?? this.config.get('JWT_SECRET', { infer: true });
  }

  async enviarResumenes(presupuestoMs = 9000): Promise<ResultadoResumen> {
    const inicio = Date.now();
    const ahora = new Date(inicio);
    const leTocaDesde = (f: 'diario' | 'semanal') => ({
      correoNoticias: f,
      OR: [{ ultimoCorreoNoticias: null }, { ultimoCorreoNoticias: { lt: new Date(inicio - INTERVALO_MS[f]) } }],
    });

    const usuarios = await this.prisma.usuarios.findMany({
      where: {
        email_verificado_en: { not: null },
        notificaciones: { some: { enviadaPorCorreo: false } },
        preferencias: { is: { OR: [leTocaDesde('diario'), leTocaDesde('semanal')] } },
      },
      select: { id: true, nombre: true, correo: true, preferencias: { select: { correoNoticias: true } } },
      orderBy: { id: 'asc' },
      take: USUARIOS_POR_EJECUCION + 1,
    });
    let pendientes = usuarios.length > USUARIOS_POR_EJECUCION;
    if (usuarios.length === 0) return { enviados: 0, fallidos: 0, pendientes: false };

    const transporte = this.crearTransporte();
    const remitente = `"ANILEZ" <${this.config.get('MAIL_NOTICIAS_FROM', { infer: true })}>`;
    const frontendUrl = this.config.get('FRONTEND_URL', { infer: true }).replace(/\/$/, '');
    let enviados = 0;
    let fallidos = 0;

    try {
      for (const u of usuarios.slice(0, USUARIOS_POR_EJECUCION)) {
        if (Date.now() - inicio > presupuestoMs) {
          pendientes = true;
          break;
        }
        const frecuencia = u.preferencias?.correoNoticias === 'semanal' ? 'semanal' : 'diario';
        const sinEnviar = { usuarioId: u.id, enviadaPorCorreo: false };
        const recientes = { ...sinEnviar, creadoEn: { gte: new Date(inicio - VENTANA_MS) } };

        const [notificaciones, total] = await Promise.all([
          this.prisma.notificacion.findMany({
            where: recientes,
            orderBy: { noticia: { publicadaEn: 'desc' } },
            take: MAX_NOTICIAS_POR_CORREO,
            select: {
              titulos: true,
              noticia: { select: { id: true, titulo: true, extracto: true, img: true, publicadaEn: true } },
            },
          }),
          this.prisma.notificacion.count({ where: recientes }),
        ]);

        const marcarEnviadas = this.prisma.notificacion.updateMany({ where: sinEnviar, data: { enviadaPorCorreo: true } });

        // Solo había notificaciones viejas (p. ej. de cuando tenía los correos desactivados):
        // se dan por enviadas para no mandarlas tarde
        if (notificaciones.length === 0) {
          await marcarEnviadas;
          continue;
        }

        try {
          const datos = {
            nombre: u.nombre,
            frecuencia,
            noticias: notificaciones.map((n) => ({ ...n.noticia, titulos: n.titulos })),
            restantes: total - notificaciones.length,
            frontendUrl,
            bajaUrl: this.urlBaja(u.id),
          } as const;

          await transporte.sendMail({
            from: remitente,
            to: u.correo,
            subject: asuntoResumen(datos),
            html: htmlResumen(datos),
            text: textoPlanoResumen(datos),
            headers: {
              // Baja con un clic desde el cliente de correo (RFC 8058; Gmail y Yahoo lo exigen)
              'List-Unsubscribe': `<${datos.bajaUrl}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            },
          });

          await this.prisma.$transaction([
            marcarEnviadas,
            this.prisma.preferencias.update({ where: { usuarioId: u.id }, data: { ultimoCorreoNoticias: ahora } }),
          ]);
          enviados++;
        } catch (err) {
          // Sin marcar nada: se reintenta en la próxima ejecución
          fallidos++;
          this.logger.error(`No se pudo enviar el resumen de noticias al usuario ${u.id}`, err as Error);
        }
      }
    } finally {
      transporte.close();
    }

    this.logger.log(`Resúmenes de noticias: ${enviados} enviados, ${fallidos} fallidos${pendientes ? ' (quedan pendientes)' : ''}`);
    return { enviados, fallidos, pendientes };
  }

  private crearTransporte() {
    return nodemailer.createTransport({
      // Una sola conexión SMTP reutilizada para todo el lote
      pool: true,
      maxConnections: 1,
      host: this.config.get('MAIL_HOST', { infer: true }),
      port: this.config.get('MAIL_PORT', { infer: true }),
      secure: false,
      auth: {
        user: this.config.get('MAIL_USERNAME', { infer: true }),
        pass: this.config.get('MAIL_PASSWORD', { infer: true }),
      },
    });
  }
}
