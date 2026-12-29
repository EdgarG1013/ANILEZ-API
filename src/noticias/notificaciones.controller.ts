import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Request, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtGuard } from '../autenticacion/guards/jwt-auth.guard.js';
import { NotificacionesService } from './notificaciones.service.js';
import { BajaCorreoDto } from './dto/baja-correo.dto.js';
import { escaparHtml } from './plantilla-resumen.js';

type Req = { user: { id: string } };

@Controller('notificaciones')
export class NotificacionesController {
  constructor(private readonly servicio: NotificacionesService) {}

  // GET /notificaciones → las más recientes y cuántas hay sin leer
  @Get()
  @UseGuards(JwtGuard)
  listar(@Request() req: Req) {
    return this.servicio.listar(req.user.id);
  }

  // PATCH /notificaciones/leidas → marcar todas como leídas
  @Patch('leidas')
  @UseGuards(JwtGuard)
  marcarTodas(@Request() req: Req) {
    return this.servicio.marcarTodasLeidas(req.user.id);
  }

  // PATCH /notificaciones/:id/leida
  @Patch(':id/leida')
  @UseGuards(JwtGuard)
  marcarLeida(@Request() req: Req, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.servicio.marcarLeida(req.user.id, id);
  }

  // ─── Baja de los correos de noticias (enlace firmado, sin sesión) ────────
  // GET muestra una confirmación con un botón: los antivirus de correo abren los enlaces
  // por su cuenta y un GET que diera de baja desactivaría correos sin que el usuario quiera.
  // POST aplica la baja: lo envía ese botón y también el "Darse de baja" del cliente de
  // correo (List-Unsubscribe-Post, RFC 8058).

  @Get('baja')
  confirmarBaja(@Query() dto: BajaCorreoDto, @Res() res: Response) {
    const accion = `?u=${encodeURIComponent(dto.u)}&f=${encodeURIComponent(dto.f)}`;
    res.type('html').send(
      paginaBaja(
        'Dejar de recibir noticias',
        'Ya no te enviaremos el resumen de noticias de tu biblioteca. Las notificaciones dentro de ANILEZ siguen igual.',
        `<form method="post" action="${escaparHtml(accion)}"><button type="submit">Confirmar baja</button></form>`,
      ),
    );
  }

  @Post('baja')
  @HttpCode(200)
  async aplicarBaja(@Query() dto: BajaCorreoDto, @Res() res: Response) {
    const ok = await this.servicio.darDeBaja(dto.u, dto.f);
    res
      .status(ok ? 200 : 400)
      .type('html')
      .send(
        ok
          ? paginaBaja('Listo, te diste de baja', 'Ya no recibirás el resumen de noticias por correo. Puedes volver a activarlo cuando quieras en Configuración.')
          : paginaBaja('Enlace inválido', 'Este enlace para darse de baja no es válido. Puedes desactivar los correos desde Configuración en ANILEZ.'),
      );
  }
}

function paginaBaja(titulo: string, texto: string, extra = ''): string {
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex"><title>${escaparHtml(titulo)} · ANILEZ</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;
    background:#0a0912;color:#b9b3cc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif}
  main{max-width:440px;width:100%;background:#110f1a;border:1px solid #2a2140;border-radius:12px;padding:32px;text-align:center}
  img{width:160px;margin-bottom:24px} h1{margin:0 0 12px;color:#f4f2fa;font-size:20px}
  p{margin:0 0 24px;line-height:1.6;font-size:15px}
  button{background:#946ed9;color:#fff;border:0;border-radius:8px;padding:14px 32px;font-size:15px;font-weight:700;cursor:pointer}
  a{color:#946ed9}
</style></head>
<body><main>
  <img src="https://res.cloudinary.com/dkggojses/image/upload/v1788755301/logo_fwuv5m.svg" alt="ANILEZ">
  <h1>${escaparHtml(titulo)}</h1><p>${escaparHtml(texto)}</p>${extra}
</main></body></html>`;
}
