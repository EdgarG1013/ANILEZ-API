process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
});


import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module.js';

let app: NestExpressApplication;

async function createApp(): Promise<NestExpressApplication> {
  if (!app) {
    app = await NestFactory.create<NestExpressApplication>(AppModule);

    // CORS — orígenes permitidos
    const allowedOrigins = [
      process.env.FRONTEND_URL,       // dominio propio (anilez.site)
      'https://anilez.site',          // fallback explícito
      'http://localhost:5173',        // Vite dev
      'http://localhost:3000',
      'https://anilez.vercel.app',       // alternativo
    ].filter(Boolean) as string[];

    app.enableCors({
      origin: (origin, callback) => {
        // Permitir requests sin origin (Postman, server-to-server)
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['X-Total-Count'],
      maxAge: 86400,
    });

    // Validación global
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    // Vercel pone la IP real del cliente en X-Forwarded-For: necesario para el rate limit por IP
    app.set('trust proxy', 1);

    // Por defecto NADA se cachea: las respuestas de /lista, /grupo y /auth son privadas.
    // Los endpoints públicos del catálogo sobrescriben esto con @Header('Cache-Control', ...).
    app.use((_req: unknown, res: { setHeader: (k: string, v: string) => void }, next: () => void) => {
      res.setHeader('Cache-Control', 'private, no-store');
      next();
    });

    // Prefijo global
    app.setGlobalPrefix('api');

    await app.init(); // ← AGREGAR ESTO, antes de return
    
  }
  return app;
}

// ─── Handler para Vercel Serverless ──────────────────────────────────────────
export default async function handler(req: any, res: any) {
  const nestApp = await createApp();
  const expressApp = nestApp.getHttpAdapter().getInstance();

  return new Promise<void>((resolve, reject) => {
    res.on('finish', () => resolve());
    res.on('close', () => resolve());
    res.on('error', (err: any) => {
      console.error('[HANDLER] response error', err);
      reject(err);
    });
    expressApp(req, res);
  });
}

// ─── Desarrollo local ───────────────────────────────────────────────────────
if (!process.env.VERCEL) {
  createApp().then((nestApp) =>
    nestApp.listen(process.env.PORT ?? 8000),
  );
}
