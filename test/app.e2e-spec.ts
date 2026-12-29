import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';

// Configuración completa y ficticia: el test no depende del .env local (process.env tiene prioridad)
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://usuario:clave@localhost:5432/anilez',
  SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'x',
  JWT_SECRET: 'jwt-e2e',
  GOOGLE_CLIENT_ID: 'x',
  GOOGLE_CLIENT_SECRET: 'x',
  DISCORD_CLIENT_ID: 'x',
  DISCORD_CLIENT_SECRET: 'x',
  MAIL_HOST: 'localhost',
  MAIL_USERNAME: 'x',
  MAIL_PASSWORD: 'x',
  FRONTEND_URL: 'http://localhost:3000',
  CRON_SECRET: 'secreto-cron-e2e-0123456789',
});

const { AppModule } = await import('../src/app.module.js');
const { PrismaService } = await import('../src/prisma/prisma.service.js');
const { validarEntorno } = await import('../src/config/entorno.js');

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

    // Pipe, interceptor, filtro y Cache-Control vienen de AppModule; aquí solo el prefijo, como en main.ts
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('/api');
    // Escuchar una sola vez en un puerto efímero: así supertest reutiliza esta dirección en vez
    // de abrir el servidor en cada petición (lo que en Linux puede cortar conexiones)
    await app.listen(0);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('las rutas protegidas exigen token y responden con el formato de error', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/perfil').expect(401);
    expect(res.body).toEqual({ ok: false, statusCode: 401, mensaje: 'Debes iniciar sesión para continuar.' });
    await request(app.getHttpServer()).get('/api/lista').expect(401);
    await request(app.getHttpServer()).get('/api/listas-personalizadas').expect(401);
    await request(app.getHttpServer()).get('/api/notificaciones').expect(401);
    await request(app.getHttpServer()).get('/api/noticias/biblioteca').expect(401);
    await request(app.getHttpServer()).get('/api/titulos-propios').expect(401);
    await request(app.getHttpServer()).post('/api/titulos-propios/imagenes').expect(401);
  });

  it('las tareas programadas exigen el CRON_SECRET', async () => {
    const servidor = app.getHttpServer();
    await request(servidor).post('/api/tareas/noticias/sincronizar').expect(401);
    await request(servidor).post('/api/tareas/noticias/correos').set('Authorization', 'Bearer otro').expect(401);
  });

  it('la baja de correos valida el enlace y pide confirmar antes de aplicarla', async () => {
    const servidor = app.getHttpServer();
    await request(servidor).get('/api/notificaciones/baja?u=no-es-uuid&f=abc').expect(400);
    const res = await request(servidor)
      .get('/api/notificaciones/baja')
      .query({ u: '11111111-1111-4111-8111-111111111111', f: 'a'.repeat(64) })
      .expect(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('<form method="post"');
  });

  it('las respuestas privadas no se cachean', async () => {
    const res = await request(app.getHttpServer()).get('/api/lista');
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('los errores de validación traen el mensaje y la lista de errores', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/iniciar-sesion')
      .send({ correo: 'no-es-correo' })
      .expect(400);
    expect(res.body.ok).toBe(false);
    expect(typeof res.body.mensaje).toBe('string');
    expect(res.body.errores.length).toBeGreaterThan(0);
  });

  it('una ruta inexistente responde 404 en español', async () => {
    const res = await request(app.getHttpServer()).get('/api/no-existe').expect(404);
    expect(res.body).toMatchObject({ ok: false, mensaje: 'Ruta no encontrada.' });
  });

  it('aplica rate limit al login con mensaje en español', async () => {
    // En secuencia, no en paralelo: con el servidor sin escuchar, supertest hace listen() en
    // cada petición y varias simultáneas sobre el mismo servidor dan ECONNRESET en Linux (CI).
    // El login permite 10 intentos por minuto; la petición 11 (o antes, si otros tests ya
    // sumaron intentos) debe responder 429.
    let limitada: request.Response | undefined;
    for (let i = 0; i < 12 && !limitada; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/iniciar-sesion')
        .send({ correo: 'ana@correo.com', password: 'Abcdefg1' });
      if (res.status === 429) limitada = res;
      else expect(res.status).toBe(401); // usuario inexistente en la base simulada
    }
    expect(limitada?.body).toMatchObject({ ok: false, statusCode: 429, mensaje: expect.stringMatching(/Demasiados intentos/) });
    expect(limitada?.headers['retry-after']).toBeDefined();
  });
});

describe('validarEntorno', () => {
  it('falla al arrancar si falta una variable obligatoria y dice cuál', () => {
    expect(() => validarEntorno({ ...process.env, JWT_SECRET: '' })).toThrow(/JWT_SECRET/);
  });

  it('aplica valores por defecto y convierte números', () => {
    const entorno = validarEntorno({ ...process.env, PORT: '9000', MAIL_PORT: undefined });
    expect(entorno.PORT).toBe(9000);
    expect(entorno.MAIL_PORT).toBe(587);
    expect(entorno.SUPABASE_STORAGE_BUCKET_AVATAR).toBe('avatars');
  });
});
