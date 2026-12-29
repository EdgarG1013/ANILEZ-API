import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { verificarBaja } from './firma-baja.js';
import { ResumenCorreoService } from './resumen-correo.service.js';

const MAX_LISTADO = 30;

@Injectable()
export class NotificacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resumen: ResumenCorreoService,
  ) {}

  /** Las más recientes, con el total sin leer (para el globo de la campana) */
  async listar(usuarioId: string) {
    const [items, noLeidas] = await Promise.all([
      this.prisma.notificacion.findMany({
        where: { usuarioId },
        orderBy: [{ noticia: { publicadaEn: 'desc' } }, { creadoEn: 'desc' }],
        take: MAX_LISTADO,
        select: {
          id: true,
          leida: true,
          titulos: true,
          creadoEn: true,
          noticia: { select: { id: true, titulo: true, img: true, publicadaEn: true } },
        },
      }),
      this.prisma.notificacion.count({ where: { usuarioId, leida: false } }),
    ]);
    return { noLeidas, items };
  }

  async marcarLeida(usuarioId: string, id: string) {
    // updateMany con usuarioId: una notificación ajena responde 404 sin revelar que existe
    const { count } = await this.prisma.notificacion.updateMany({ where: { id, usuarioId }, data: { leida: true } });
    if (count === 0) throw new NotFoundException('Notificación no encontrada');
    return { ok: true, mensaje: 'Notificación marcada como leída' };
  }

  async marcarTodasLeidas(usuarioId: string) {
    const { count } = await this.prisma.notificacion.updateMany({
      where: { usuarioId, leida: false },
      data: { leida: true },
    });
    return { ok: true, mensaje: 'Notificaciones marcadas como leídas', data: { actualizadas: count } };
  }

  /** Baja de los correos de noticias desde el enlace firmado del correo. Devuelve si se aplicó. */
  async darDeBaja(usuarioId: string, firma: string): Promise<boolean> {
    if (!verificarBaja(usuarioId, firma, this.resumen.secretoBaja())) return false;
    // updateMany: si el usuario ya no existe no falla (el enlace de un correo viejo)
    await this.prisma.preferencias.updateMany({ where: { usuarioId }, data: { correoNoticias: 'nunca' } });
    return true;
  }
}
