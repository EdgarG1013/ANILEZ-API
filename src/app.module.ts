import { MiddlewareConsumer, Module, NestModule, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import { validarEntorno } from './config/entorno.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SupabaseModule } from './supabase/supabase.module.js';
import { AutenticacionModule } from './autenticacion/autenticacion.module.js';
import { ListaModule } from './lista/lista.module.js';
import { GrupoModule } from './grupo/grupo.module.js';
import { ListaPersonalizadaModule } from './lista-personalizada/lista-personalizada.module.js';
import { CatalogoModule } from './catalogo/catalogo.module.js';
import { NoticiasModule } from './noticias/noticias.module.js';
import { TituloPropioModule } from './titulo-propio/titulo-propio.module.js';
import { RespuestaInterceptor } from './compartido/respuesta.interceptor.js';
import { FiltroExcepciones } from './compartido/excepciones.filter.js';

@Module({
  imports: [
    // Valida las variables de entorno al arrancar (ver config/entorno.ts)
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validarEntorno }),
    PrismaModule,
    SupabaseModule,
    AutenticacionModule,
    ListaModule,
    GrupoModule,
    ListaPersonalizadaModule,
    CatalogoModule,
    NoticiasModule,
    TituloPropioModule,
  ],
  providers: [
    // Registrados aquí (y no en main.ts) para que también apliquen en los tests e2e
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    },
    { provide: APP_INTERCEPTOR, useClass: RespuestaInterceptor },
    { provide: APP_FILTER, useClass: FiltroExcepciones },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Por defecto NADA se cachea: las respuestas de /lista, /grupo y /auth son privadas.
    // Los endpoints públicos del catálogo sobrescriben esto con @Header('Cache-Control', ...).
    consumer
      .apply((_req: Request, res: Response, next: NextFunction) => {
        res.setHeader('Cache-Control', 'private, no-store');
        next();
      })
      .forRoutes('*');
  }
}
