import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';

// Variables mínimas para que los módulos arranquen sin servicios reales
Object.assign(process.env, {
  JWT_SECRET: 'jwt-e2e',
  GOOGLE_CLIENT_ID: 'x',
  GOOGLE_CLIENT_SECRET: 'x',
  DISCORD_CLIENT_ID: 'x',
  DISCORD_CLIENT_SECRET: 'x',
  SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'x',
});

const { AppModule } = await import('../src/app.module.js');
const { PrismaService } = await import('../src/prisma/prisma.service.js');

describe('API (e2e, base de datos simulada)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prismaFalso = {
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      usuarios: { findUnique: vi.fn().mockResolvedValue(null) },
    };

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaFalso)
      .compile();

    app = moduleRef.createNestApplication();
    // Mismo pipeline que src/main.ts
    app.use((_req: unknown, res: { setHeader: (k: string, v: string) => void }, next: () => void) => {
      res.setHeader('Cache-Control', 'private, no-store');
      next();
    });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('las rutas protegidas exigen token', async () => {
    await request(app.getHttpServer()).get('/api/auth/perfil').expect(401);
    await request(app.getHttpServer()).get('/api/lista').expect(401);
  });

  it('las respuestas privadas no se cachean', async () => {
    const res = await request(app.getHttpServer()).get('/api/lista');
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('valida el body de iniciar sesión', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/iniciar-sesion')
      .send({ correo: 'no-es-correo' })
      .expect(400);
  });

  it('aplica rate limit al login', async () => {
    const intentos = Array.from({ length: 12 }, () =>
      request(app.getHttpServer())
        .post('/api/auth/iniciar-sesion')
        .send({ correo: 'ana@correo.com', password: 'x' }),
    );
    const estados = (await Promise.all(intentos)).map(r => r.status);
    expect(estados).toContain(429);
  });
});
