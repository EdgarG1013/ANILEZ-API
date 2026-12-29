import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppModule } from './app.module.js';
import type { Entorno } from './config/entorno.js';

const logger = new Logger('Bootstrap');

process.on('unhandledRejection', (reason) => {
  logger.error(`Promesa rechazada sin manejar: ${String(reason)}`);
});
process.on('uncaughtException', (err) => {
  logger.error(`Excepción no capturada: ${err.message}`, err.stack);
});

// La validación, el formato de respuesta, el filtro de errores y el Cache-Control
// por defecto se registran en AppModule. Aquí solo va lo propio del servidor HTTP.
async function crearApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get<ConfigService<Entorno, true>>(ConfigService);

  const origenesPermitidos = [
    config.get('FRONTEND_URL', { infer: true }), // dominio propio (anilez.site)
    'https://anilez.site',
    'https://www.anilez.site',
    'https://anilez.vercel.app',
    'http://localhost:5173', // Vite dev
    'http://localhost:3000',
  ];

  app.enableCors({
    origin: (origin, callback) => {
      // Permitir requests sin origin (Postman, server-to-server)
      callback(null, !origin || origenesPermitidos.includes(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['X-Total-Count'],
    maxAge: 86400,
  });

  // Vercel pone la IP real del cliente en X-Forwarded-For: necesario para el rate limit por IP
  app.set('trust proxy', 1);

  // Con barra inicial: con 'api' a secas, Express 5 no monta el manejador 404 de Nest bajo el
  // prefijo y las rutas inexistentes devolvían el HTML por defecto de Express en vez de JSON.
  app.setGlobalPrefix('/api');

  // Las fichas de títulos propios pueden traer cientos de episodios: 1 MB en vez de los 100 KB
  // por defecto (sigue muy por debajo del límite de ~4,5 MB del cuerpo en Vercel)
  app.useBodyParser('json', { limit: '1mb' });

  await app.init();
  return app;
}

// Se memoriza la promesa (no la app ya creada) para que dos peticiones simultáneas
// durante el arranque en frío no levanten dos instancias.
let appPromesa: Promise<NestExpressApplication> | undefined;
const obtenerApp = () => (appPromesa ??= crearApp());

// ─── Handler para Vercel Serverless ──────────────────────────────────────────
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await obtenerApp();
  const express = app.getHttpAdapter().getInstance();

  return new Promise<void>((resolve, reject) => {
    res.on('finish', () => resolve());
    res.on('close', () => resolve());
    res.on('error', (err) => reject(err));
    express(req, res);
  });
}

// ─── Desarrollo local ───────────────────────────────────────────────────────
// En Vercel no se escucha en un puerto: la plataforma invoca `handler`.
obtenerApp()
  .then(async (app) => {
    const config = app.get<ConfigService<Entorno, true>>(ConfigService);
    if (config.get('VERCEL', { infer: true })) return;
    const puerto = config.get('PORT', { infer: true });
    await app.listen(puerto);
    logger.log(`API escuchando en http://localhost:${puerto}/api`);
  })
  .catch((err: Error) => {
    logger.error(err.message);
    process.exitCode = 1;
  });
