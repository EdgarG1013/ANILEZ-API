import { Module } from '@nestjs/common';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';
import { NoticiasController } from './noticias.controller.js';
import { NotificacionesController } from './notificaciones.controller.js';
import { TareasController } from './tareas.controller.js';
import { NoticiasService } from './noticias.service.js';
import { NotificacionesService } from './notificaciones.service.js';
import { SincronizacionNoticiasService } from './sincronizacion.service.js';
import { ResumenCorreoService } from './resumen-correo.service.js';
import { CronGuard } from './cron.guard.js';

@Module({
  imports: [AutenticacionModule],
  controllers: [NoticiasController, NotificacionesController, TareasController],
  providers: [NoticiasService, NotificacionesService, SincronizacionNoticiasService, ResumenCorreoService, CronGuard],
})
export class NoticiasModule {}
