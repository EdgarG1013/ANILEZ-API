import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { AutenticacionService } from './autenticacion.service.js';
import { TokenCorreoService } from './token-correo.service.js';

process.env.JWT_SECRET = 'jwt-de-prueba';

function crearServicio() {
  const prisma = {
    usuarios: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    password_reset_tokens: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  };
  const correo = {
    enviarCorreoVerificacion: vi.fn(),
    enviarCorreoRestablecerContrasena: vi.fn(),
    enviarCorreoCambioCorreo: vi.fn(),
  };
  const jwt = new JwtService({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '7d' } });
  const config = { get: (k: string) => (k === 'JWT_SECRET' ? 'jwt-de-prueba' : undefined) };
  const tokenCorreo = new TokenCorreoService(config as never);
  const supabase = { buckets: { avatars: 'avatars' }, eliminarPorUrl: vi.fn() };
  const servicio = new AutenticacionService(prisma as never, jwt, correo as never, tokenCorreo, supabase as never);
  return { servicio, prisma, correo, jwt };
}

const usuarioBase = {
  id: 'u1',
  nombre: 'ana',
  correo: 'ana@correo.com',
  avatar: null,
  sesion_version: 0,
  email_verificado_en: new Date(),
};

describe('AutenticacionService — correcciones de seguridad', () => {
  let ctx: ReturnType<typeof crearServicio>;
  beforeEach(() => {
    ctx = crearServicio();
  });

  it('registrar no entrega un token de sesión (hay que verificar el correo primero)', async () => {
    ctx.prisma.usuarios.findUnique.mockResolvedValue(null);
    ctx.prisma.usuarios.create.mockResolvedValue({ ...usuarioBase, email_verificado_en: null });
    const res = await ctx.servicio.registrar({ nombre: 'ana', correo: 'ana@correo.com', password: 'Abcdefg1' });
    expect(res.data).not.toHaveProperty('token');
  });

  it('olvidarContrasena nunca devuelve el token, aunque falle el envío del correo', async () => {
    ctx.prisma.usuarios.findUnique.mockResolvedValue(usuarioBase);
    ctx.correo.enviarCorreoRestablecerContrasena.mockRejectedValue(new Error('SMTP caído'));
    const res = await ctx.servicio.olvidarContrasena({ correo: 'ana@correo.com' });
    expect(res).not.toHaveProperty('data');
    expect(JSON.stringify(res)).not.toMatch(/[0-9a-f]{64}/);
  });

  it('olvidarContrasena reinicia creado_en para que la expiración cuente desde el último correo', async () => {
    ctx.prisma.usuarios.findUnique.mockResolvedValue(usuarioBase);
    await ctx.servicio.olvidarContrasena({ correo: 'ana@correo.com' });
    expect(ctx.prisma.password_reset_tokens.upsert.mock.calls[0][0].update.creado_en).toBeInstanceOf(Date);
  });

  it('restablecer rechaza un enlace de más de 1 hora', async () => {
    ctx.prisma.password_reset_tokens.findUnique.mockResolvedValue({
      email: 'ana@correo.com',
      token: await bcrypt.hash('t', 4),
      usado: false,
      creado_en: new Date(Date.now() - 61 * 60 * 1000),
    });
    await expect(
      ctx.servicio.restablecerContrasena({ correo: 'ana@correo.com', token: 't', password: 'Abcdefg1' }),
    ).rejects.toThrow(/expiró/);
  });

  it('un token incorrecto no invalida el enlace legítimo', async () => {
    ctx.prisma.password_reset_tokens.findUnique.mockResolvedValue({
      email: 'ana@correo.com',
      token: await bcrypt.hash('correcto', 4),
      usado: false,
      creado_en: new Date(),
    });
    await expect(
      ctx.servicio.restablecerContrasena({ correo: 'ana@correo.com', token: 'malo', password: 'Abcdefg1' }),
    ).rejects.toThrow();
    expect(ctx.prisma.password_reset_tokens.update).not.toHaveBeenCalled();
    expect(ctx.prisma.password_reset_tokens.delete).not.toHaveBeenCalled();
  });

  it('restablecer con éxito incrementa sesion_version (cierra las otras sesiones)', async () => {
    ctx.prisma.password_reset_tokens.findUnique.mockResolvedValue({
      email: 'ana@correo.com',
      token: await bcrypt.hash('correcto', 4),
      usado: false,
      creado_en: new Date(),
    });
    await ctx.servicio.restablecerContrasena({ correo: 'ana@correo.com', token: 'correcto', password: 'Abcdefg1' });
    expect(ctx.prisma.usuarios.update.mock.calls[0][0].data.sesion_version).toEqual({ increment: 1 });
  });

  it('OAuth con correo no verificado no se vincula a una cuenta existente', async () => {
    ctx.prisma.usuarios.findFirst.mockResolvedValue(null);
    await expect(
      ctx.servicio.loginConProveedor({
        provider: 'discord',
        providerId: 'd1',
        email: 'ana@correo.com',
        emailVerificado: false,
        nombre: 'atacante',
        avatar: null,
      }),
    ).rejects.toThrow(/no está verificado/);
    expect(ctx.prisma.usuarios.update).not.toHaveBeenCalled();
  });

  it('OAuth verificado sobre una cuenta local sin verificar descarta la contraseña de quien la registró', async () => {
    ctx.prisma.usuarios.findFirst.mockResolvedValue(null);
    ctx.prisma.usuarios.findUnique.mockResolvedValue({ ...usuarioBase, password: 'hash', email_verificado_en: null });
    ctx.prisma.usuarios.update.mockResolvedValue(usuarioBase);
    await ctx.servicio.loginConProveedor({
      provider: 'google',
      providerId: 'g1',
      email: 'ana@correo.com',
      emailVerificado: true,
      nombre: 'ana',
      avatar: null,
    });
    const data = ctx.prisma.usuarios.update.mock.calls[0][0].data;
    expect(data.password).toBeNull();
    expect(data.sesion_version).toEqual({ increment: 1 });
  });

  it('el código OAuth se canjea por un token, pero un token de acceso no sirve como código', async () => {
    ctx.prisma.usuarios.findUnique.mockResolvedValue(usuarioBase);
    const codigo = ctx.servicio.generarCodigoOAuth(usuarioBase);
    const res = await ctx.servicio.intercambiarCodigoOAuth(codigo);
    expect(res.data.token).toBeTruthy();

    await expect(ctx.servicio.intercambiarCodigoOAuth(res.data.token)).rejects.toThrow();
  });

  it('eliminarCuenta exige la contraseña en cuentas con contraseña', async () => {
    ctx.prisma.usuarios.findUnique.mockResolvedValue({ ...usuarioBase, password: await bcrypt.hash('Abcdefg1', 4) });
    const sesion = { id: 'u1', nombre: 'ana', correo: 'ana@correo.com', iat: Math.floor(Date.now() / 1000), recordar: true };
    await expect(ctx.servicio.eliminarCuenta(sesion, { nombre: 'ana' })).rejects.toThrow(/contraseña/);
    await expect(ctx.servicio.eliminarCuenta(sesion, { nombre: 'ana', password: 'otra' })).rejects.toThrow();
    expect(ctx.prisma.usuarios.delete).not.toHaveBeenCalled();

    await ctx.servicio.eliminarCuenta(sesion, { nombre: 'ana', password: 'Abcdefg1' });
    expect(ctx.prisma.usuarios.delete).toHaveBeenCalled();
  });

  it('eliminarCuenta en cuentas solo-OAuth exige un inicio de sesión reciente', async () => {
    ctx.prisma.usuarios.findUnique.mockResolvedValue({ ...usuarioBase, password: null });
    const viejo = { id: 'u1', nombre: 'ana', correo: 'ana@correo.com', iat: Math.floor(Date.now() / 1000) - 3600, recordar: true };
    await expect(ctx.servicio.eliminarCuenta(viejo, { nombre: 'ana' })).rejects.toThrow(/vuelve a entrar/);
  });

  it('verificarEmail con un token roto responde 400, no 500', async () => {
    await expect(ctx.servicio.verificarEmail('basura')).rejects.toMatchObject({ status: 400 });
  });
  describe('"Recuérdame"', () => {
    const DIA = 24 * 60 * 60;
    const duracion = (jwt: JwtService, token: string) => {
      const p = jwt.decode<{ iat: number; exp: number; rec: boolean }>(token);
      return { dias: Math.round((p.exp - p.iat) / DIA), rec: p.rec };
    };
    const conPassword = async () => ({ ...usuarioBase, password: await bcrypt.hash('Abcdefg1', 4) });

    it('sin marcar: sesión de 1 día', async () => {
      ctx.prisma.usuarios.findUnique.mockResolvedValue(await conPassword());
      const res = await ctx.servicio.iniciarSesion({ correo: 'ana@correo.com', password: 'Abcdefg1' });
      expect(duracion(ctx.jwt, res.data.token)).toEqual({ dias: 1, rec: false });
    });

    it('marcada: sesión de 30 días', async () => {
      ctx.prisma.usuarios.findUnique.mockResolvedValue(await conPassword());
      const res = await ctx.servicio.iniciarSesion({ correo: 'ana@correo.com', password: 'Abcdefg1', recordar: true });
      expect(duracion(ctx.jwt, res.data.token)).toEqual({ dias: 30, rec: true });
    });

    it('cambiar la contraseña conserva la duración de la sesión actual', async () => {
      ctx.prisma.usuarios.findUnique.mockResolvedValue(await conPassword());
      ctx.prisma.usuarios.update.mockResolvedValue({ ...usuarioBase, sesion_version: 1 });
      const sesionCorta = { id: 'u1', nombre: 'ana', correo: 'ana@correo.com', iat: 0, recordar: false };
      const res = await ctx.servicio.cambiarContrasena(sesionCorta, { contrasenaActual: 'Abcdefg1', nuevaContrasena: 'Nuevo1234' });
      expect(duracion(ctx.jwt, res.data.token)).toEqual({ dias: 1, rec: false });
    });
  });
});
