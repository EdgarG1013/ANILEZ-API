import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as nodemailer from 'nodemailer';
import { ResumenCorreoService } from './resumen-correo.service.js';
import { verificarBaja } from './firma-baja.js';
import { NotificacionesService } from './notificaciones.service.js';

const sendMail = vi.fn();
const close = vi.fn();
vi.mock('nodemailer', () => ({ createTransport: vi.fn(() => ({ sendMail, close })) }));

const CONFIG: Record<string, string | undefined> = {
  BACKEND_URL: 'https://api.anilez.site/api',
  FRONTEND_URL: 'https://anilez.site',
  MAIL_NOTICIAS_FROM: 'info@anilez.site',
  JWT_SECRET: 'secreto-de-prueba',
  EMAIL_TOKEN_SECRET: undefined,
  MAIL_HOST: 'smtp.ejemplo.com',
  MAIL_PORT: '587',
  MAIL_USERNAME: 'usuario',
  MAIL_PASSWORD: 'clave',
};

function crear() {
  const prisma = {
    usuarios: { findMany: vi.fn().mockResolvedValue([]) },
    notificacion: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn(() => 'marcar-enviadas'),
    },
    preferencias: { update: vi.fn(() => 'actualizar-ultimo'), updateMany: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  };
  const config = { get: (k: string) => CONFIG[k] };
  const servicio = new ResumenCorreoService(prisma as never, config as never);
  return { prisma, servicio };
}

const usuario = { id: '11111111-1111-4111-8111-111111111111', nombre: 'Ana', correo: 'ana@ejemplo.com', preferencias: { correoNoticias: 'diario' } };
const notificacion = (id: number, titulo: string) => ({
  titulos: ['Psyren'],
  noticia: { id, titulo, extracto: 'Texto', img: 'https://cdn.myanimelist.net/a.jpg', publicadaEn: new Date('2026-12-28T10:00:00Z') },
});

describe('ResumenCorreoService', () => {
  let ctx: ReturnType<typeof crear>;
  beforeEach(() => {
    sendMail.mockReset();
    close.mockReset();
    ctx = crear();
  });

  it('solo busca usuarios verificados, con notificaciones sin enviar y a los que ya les toca', async () => {
    await ctx.servicio.enviarResumenes();
    const { where } = ctx.prisma.usuarios.findMany.mock.calls[0][0];
    expect(where.email_verificado_en).toEqual({ not: null });
    expect(where.notificaciones).toEqual({ some: { enviadaPorCorreo: false } });
    expect(where.preferencias.is.OR.map((o: { correoNoticias: string }) => o.correoNoticias)).toEqual(['diario', 'semanal']);
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  it('envía el resumen desde info@anilez.site con baja de un clic y lo marca como enviado', async () => {
    ctx.prisma.usuarios.findMany.mockResolvedValue([usuario]);
    ctx.prisma.notificacion.findMany.mockResolvedValue([notificacion(1, '<script>alert(1)</script> Psyren')]);
    ctx.prisma.notificacion.count.mockResolvedValue(3);

    const r = await ctx.servicio.enviarResumenes();

    expect(r).toEqual({ enviados: 1, fallidos: 0, pendientes: false });
    const correo = sendMail.mock.calls[0][0];
    expect(correo.from).toBe('"ANILEZ" <info@anilez.site>');
    expect(correo.to).toBe('ana@ejemplo.com');
    expect(correo.subject).toBe('3 noticias nuevas de tu biblioteca - ANILEZ');
    expect(correo.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');

    // El enlace de baja lleva una firma válida para ese usuario
    const baja = new URL(correo.headers['List-Unsubscribe'].slice(1, -1));
    expect(baja.origin + baja.pathname).toBe('https://api.anilez.site/api/notificaciones/baja');
    expect(verificarBaja(baja.searchParams.get('u')!, baja.searchParams.get('f')!, 'secreto-de-prueba')).toBe(true);

    // El título de la noticia se escapa y se avisa de las que no entraron
    expect(correo.html).not.toContain('<script>');
    expect(correo.html).toContain('&lt;script&gt;');
    expect(correo.html).toContain('Y 2 noticias más');
    expect(correo.html).toContain('https://anilez.site/panel/noticias/1');

    expect(ctx.prisma.$transaction).toHaveBeenCalledWith(['marcar-enviadas', 'actualizar-ultimo']);
    expect(ctx.prisma.preferencias.update).toHaveBeenCalledWith({
      where: { usuarioId: usuario.id },
      data: { ultimoCorreoNoticias: expect.any(Date) },
    });
    expect(close).toHaveBeenCalled();
  });

  it('si el envío falla no marca nada, para reintentar en la próxima ejecución', async () => {
    ctx.prisma.usuarios.findMany.mockResolvedValue([usuario]);
    ctx.prisma.notificacion.findMany.mockResolvedValue([notificacion(1, 'Psyren')]);
    ctx.prisma.notificacion.count.mockResolvedValue(1);
    sendMail.mockRejectedValue(new Error('SMTP caído'));

    const r = await ctx.servicio.enviarResumenes();

    expect(r).toEqual({ enviados: 0, fallidos: 1, pendientes: false });
    expect(ctx.prisma.$transaction).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });
});

describe('NotificacionesService', () => {
  function crearNotificaciones() {
    const { prisma, servicio: resumen } = crear();
    (prisma.notificacion as Record<string, unknown>).updateMany = vi.fn().mockResolvedValue({ count: 0 });
    return { prisma, resumen, servicio: new NotificacionesService(prisma as never, resumen) };
  }

  it('marcar como leída una notificación ajena responde 404', async () => {
    const { prisma, servicio } = crearNotificaciones();
    await expect(servicio.marcarLeida('u1', 'n-ajena')).rejects.toMatchObject({ status: 404 });
    expect(prisma.notificacion.updateMany).toHaveBeenCalledWith({ where: { id: 'n-ajena', usuarioId: 'u1' }, data: { leida: true } });
  });

  it('la baja solo se aplica con la firma correcta del mismo usuario', async () => {
    const { prisma, resumen, servicio } = crearNotificaciones();
    const firma = new URL(resumen.urlBaja(usuario.id)).searchParams.get('f')!;
    const otro = '22222222-2222-4222-8222-222222222222';

    expect(await servicio.darDeBaja(otro, firma)).toBe(false);
    expect(await servicio.darDeBaja(usuario.id, firma.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')))).toBe(false);
    expect(prisma.preferencias.updateMany).not.toHaveBeenCalled();

    expect(await servicio.darDeBaja(usuario.id, firma)).toBe(true);
    expect(prisma.preferencias.updateMany).toHaveBeenCalledWith({ where: { usuarioId: usuario.id }, data: { correoNoticias: 'nunca' } });
  });
});
