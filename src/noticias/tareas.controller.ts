import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CronGuard } from './cron.guard.js';
import { SincronizacionNoticiasService } from './sincronizacion.service.js';
import { ResumenCorreoService } from './resumen-correo.service.js';

// Tareas periódicas de noticias. Las llama .github/workflows/noticias.yml cada hora.
// Son dos llamadas separadas para que cada una tenga su propio límite de duración de la
// función serverless; cada tarea corta a los ~9 s y continúa en la siguiente ejecución.
@Controller('tareas/noticias')
@UseGuards(CronGuard)
export class TareasController {
  constructor(
    private readonly sincronizacion: SincronizacionNoticiasService,
    private readonly resumen: ResumenCorreoService,
  ) {}

  // POST /tareas/noticias/sincronizar → guarda noticias nuevas y crea las notificaciones
  @Post('sincronizar')
  @HttpCode(200)
  sincronizar() {
    return this.sincronizacion.sincronizar();
  }

  // POST /tareas/noticias/correos → envía los resúmenes que ya tocan
  @Post('correos')
  @HttpCode(200)
  correos() {
    return this.resumen.enviarResumenes();
  }
}
