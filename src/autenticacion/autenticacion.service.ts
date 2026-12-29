import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CorreoService } from './correo.service.js';
import { TokenCorreoService } from './token-correo.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { RegistrarDto } from './dto/registrar.dto.js';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto.js';
import { OlvidarContrasenaDto } from './dto/olvidar-contrasena.dto.js';
import { RestablecerContrasenaDto } from './dto/restablecer-contrasena.dto.js';
import { ActualizarPerfilDto } from './dto/actualizar-perfil.dto.js';
import { SolicitarCambioCorreoDto } from './dto/solicitar-cambio-correo.dto.js';
import { ConfirmarCambioCorreoDto } from './dto/confirmar-cambio-correo.dto.js';
import { CambiarContrasenaDto } from './dto/cambiar-contrasena.dto.js';
import { EstablecerContrasenaDto } from './dto/establecer-contrasena.dto.js';
import { EliminarCuentaDto } from './dto/eliminar-cuenta.dto.js';
import type { ActualizarPreferenciasDto } from './dto/actualizar-preferencias.dto.js';
import type { JwtPayload, UsuarioAutenticado } from './estrategias/jwt.strategy.js';
import type { PropositoToken } from './utils/token.util.js';
import type { ImagenValidada } from '../compartido/imagen.util.js';

// Vigencia del enlace de restablecimiento (el correo dice "1 hora")
const VIGENCIA_RESET_MS = 60 * 60 * 1000;
// Vigencia del código que viaja en la URL tras el login con Google/Discord
const VIGENCIA_CODIGO_OAUTH = '60s';
// Las cuentas solo-OAuth deben haber iniciado sesión hace menos de esto para eliminar la cuenta
const VENTANA_REAUTENTICACION_S = 15 * 60;
// Duración de la sesión según "Recuérdame" (el frontend además usa sessionStorage si no se marca)
const DURACION_SESION = { recordada: '30d', normal: '1d' } as const;

const MENSAJE_OLVIDO =
  'Si existe una cuenta con ese correo, recibirás un enlace de restablecimiento';

type UsuarioParaToken = { id: string; correo: string; sesion_version: number };

@Injectable()
export class AutenticacionService {
  private readonly logger = new Logger(AutenticacionService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private correoService: CorreoService,
    private tokenCorreo: TokenCorreoService,
    private supabase: SupabaseService,
  ) {}

  // ─── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Firma un JWT de acceso atado a la versión de sesión actual del usuario.
   * `recordar` define la duración y viaja en el token (`rec`) para que los tokens que se
   * emitan después en la misma sesión (cambio de contraseña o de correo) duren lo mismo.
   */
  private firmarSesion(usuario: UsuarioParaToken, recordar: boolean): string {
    const payload: JwtPayload = {
      sub: usuario.id,
      correo: usuario.correo,
      ver: usuario.sesion_version,
      rec: recordar,
    };
    return this.jwtService.sign(payload, {
      expiresIn: recordar ? DURACION_SESION.recordada : DURACION_SESION.normal,
    });
  }

  /** Traduce el error genérico del token de correo a un 400 (antes se convertía en 500) */
  private leerTokenCorreo(token: string, proposito: PropositoToken): string {
    try {
      return this.tokenCorreo.leer(token, proposito);
    } catch {
      throw new BadRequestException('El enlace es inválido o ya expiró. Solicita uno nuevo.');
    }
  }

  private async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, await bcrypt.genSalt(10));
  }

  private respuestaSesion(
    usuario: UsuarioParaToken & { nombre: string; avatar: string | null },
    mensaje: string,
    recordar: boolean,
  ) {
    return {
      ok: true,
      mensaje,
      data: {
        usuario: {
          id: usuario.id,
          nombre: usuario.nombre,
          correo: usuario.correo,
          avatar: usuario.avatar,
        },
        token: this.firmarSesion(usuario, recordar),
      },
    };
  }

  // ============================================================
  // REGISTRO (con envío de correo de verificación)
  // ============================================================
  async registrar(dto: RegistrarDto) {
    const existe = await this.prisma.usuarios.findUnique({
      where: { correo: dto.correo },
    });

    if (existe) {
      throw new ConflictException('Ya existe una cuenta con ese correo electrónico');
    }

    const usuario = await this.prisma.usuarios.create({
      data: {
        nombre: dto.nombre,
        correo: dto.correo,
        password: await this.hashPassword(dto.password),
        preferencias: { create: {} },
      },
    });

    try {
      await this.correoService.enviarCorreoVerificacion(
        usuario.correo,
        usuario.nombre,
        this.tokenCorreo.generar(usuario.correo, 'verificar-email'),
      );
    } catch (err) {
      // El usuario queda registrado; puede pedir el reenvío más tarde
      this.logger.error(`No se pudo enviar el correo de verificación: ${(err as Error).message}`);
    }

    // Sin token: la sesión solo se obtiene al iniciar sesión con el correo ya verificado
    return {
      ok: true,
      mensaje: 'Usuario registrado exitosamente. Por favor, verifica tu correo electrónico.',
      data: {
        usuario: {
          id: usuario.id,
          nombre: usuario.nombre,
          correo: usuario.correo,
        },
      },
    };
  }

  // ============================================================
  // VERIFICAR EMAIL
  // ============================================================
  async verificarEmail(token: string) {
    const email = this.leerTokenCorreo(token, 'verificar-email');

    const usuario = await this.prisma.usuarios.findUnique({
      where: { correo: email },
    });

    if (!usuario) {
      throw new BadRequestException('Token de verificación inválido');
    }

    if (usuario.email_verificado_en) {
      return {
        ok: true,
        mensaje: 'El correo ya fue verificado anteriormente',
      };
    }

    await this.prisma.usuarios.update({
      where: { id: usuario.id },
      data: { email_verificado_en: new Date() },
    });

    return {
      ok: true,
      mensaje: 'Correo electrónico verificado exitosamente',
    };
  }

  // ============================================================
  // INICIAR SESIÓN (requiere email verificado)
  // ============================================================
  async iniciarSesion(dto: IniciarSesionDto) {
    const usuario = await this.prisma.usuarios.findUnique({
      where: { correo: dto.correo },
    });

    if (!usuario) {
      throw new UnauthorizedException('El correo electrónico o la contraseña son incorrectos');
    }

    if (!usuario.password) {
      throw new UnauthorizedException('Esta cuenta fue creada con un proveedor externo. Usa Google o Discord para iniciar sesión.');
    }

    const passwordValido = await bcrypt.compare(dto.password, usuario.password);

    if (!passwordValido) {
      throw new UnauthorizedException('El correo electrónico o la contraseña son incorrectos');
    }

    if (!usuario.email_verificado_en) {
      throw new UnauthorizedException('Debes verificar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada.');
    }

    return this.respuestaSesion(usuario, 'Inicio de sesión exitoso', dto.recordar ?? false);
  }

  // ============================================================
  // PERFIL (usuario autenticado)
  // ============================================================
  async obtenerPerfil(usuarioId: string) {
    const usuario = await this.prisma.usuarios.findUnique({
      where: { id: usuarioId },
      select: {
        id: true,
        nombre: true,
        correo: true,
        avatar: true,
        email_verificado_en: true,
        creado_en: true,
        password: true,
        preferencias: true,
      },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const { password, ...perfil } = usuario;

    return {
      ok: true,
      data: {
        ...perfil,
        hasPassword: !!password,
      },
    };
  }

  // ============================================================
  // OLVIDÓ CONTRASEÑA (genera token y envía correo)
  // ============================================================
  async olvidarContrasena(dto: OlvidarContrasenaDto) {
    const usuario = await this.prisma.usuarios.findUnique({
      where: { correo: dto.correo },
    });

    // Misma respuesta exista o no la cuenta (no revelar qué correos están registrados)
    if (!usuario) {
      return { ok: true, mensaje: MENSAJE_OLVIDO };
    }

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = await bcrypt.hash(token, 10);

    await this.prisma.password_reset_tokens.upsert({
      where: { email: dto.correo },
      // creado_en se reinicia en cada solicitud para que la expiración cuente desde el último correo
      update: { token: tokenHash, usado: false, creado_en: new Date() },
      create: { email: dto.correo, token: tokenHash },
    });

    try {
      await this.correoService.enviarCorreoRestablecerContrasena(
        usuario.correo,
        usuario.nombre,
        token,
      );
    } catch (err) {
      // El token NUNCA se devuelve en la respuesta: solo puede llegar por correo
      this.logger.error(`No se pudo enviar el correo de restablecimiento: ${(err as Error).message}`);
    }

    return { ok: true, mensaje: MENSAJE_OLVIDO };
  }

  // ============================================================
  // RESTABLECER CONTRASEÑA
  // ============================================================
  async restablecerContrasena(dto: RestablecerContrasenaDto) {
    const resetToken = await this.prisma.password_reset_tokens.findUnique({
      where: { email: dto.correo },
    });

    if (!resetToken || resetToken.usado) {
      throw new BadRequestException('Restablecimiento inválido o expirado. Solicita uno nuevo');
    }

    if (Date.now() - resetToken.creado_en.getTime() > VIGENCIA_RESET_MS) {
      await this.prisma.password_reset_tokens.delete({ where: { email: dto.correo } });
      throw new BadRequestException('El enlace expiró. Solicita uno nuevo');
    }

    // Un token incorrecto NO invalida el legítimo (antes cualquiera podía "quemar" el enlace ajeno).
    // Adivinar un token aleatorio de 256 bits no es viable y el endpoint tiene rate limit.
    const tokenValido = await bcrypt.compare(dto.token, resetToken.token);
    if (!tokenValido) {
      throw new BadRequestException('Token de restablecimiento inválido');
    }

    await this.prisma.$transaction([
      this.prisma.usuarios.update({
        where: { correo: dto.correo },
        data: {
          password: await this.hashPassword(dto.password),
          // Cierra todas las sesiones abiertas con la contraseña anterior
          sesion_version: { increment: 1 },
        },
      }),
      this.prisma.password_reset_tokens.delete({ where: { email: dto.correo } }),
    ]);

    return {
      ok: true,
      mensaje: 'Contraseña restablecida exitosamente',
    };
  }

  // ============================================================
  // CERRAR SESIÓN
  // ============================================================
  async cerrarSesion() {
    // El cliente descarta su token. Las sesiones se invalidan en servidor al cambiar
    // contraseña o correo (sesion_version).
    return {
      ok: true,
      mensaje: 'Sesión cerrada exitosamente',
    };
  }

  // ============================================================
  // LOGIN CON PROVEEDOR (Google / Discord)
  // ============================================================
  async loginConProveedor(profile: {
    provider: 'google' | 'discord';
    providerId: string;
    email: string | null;
    emailVerificado: boolean;
    nombre: string;
    avatar: string | null;
  }) {
    const { provider, providerId, email, emailVerificado, nombre, avatar } = profile;
    const campoProveedor = provider === 'google' ? 'google_id' : 'discord_id';

    // 1. Buscar por provider_id (cuenta ya vinculada)
    let usuario = await this.prisma.usuarios.findFirst({
      where: { [campoProveedor]: providerId },
    });

    if (!usuario) {
      // A partir de aquí se usa el correo del proveedor para vincular o crear la cuenta.
      // Si el proveedor no lo verificó, cualquiera podría poner el correo de otra persona
      // y apoderarse de su cuenta, así que se rechaza.
      if (!email) {
        throw new BadRequestException(
          `No se pudo obtener el correo electrónico de ${provider}. Asegúrate de tener un correo asociado.`,
        );
      }
      if (!emailVerificado) {
        throw new BadRequestException(
          `Tu correo en ${provider === 'google' ? 'Google' : 'Discord'} no está verificado. Verifícalo allí e inténtalo de nuevo.`,
        );
      }

      // 2. Buscar por correo y vincular la cuenta existente
      const existente = await this.prisma.usuarios.findUnique({
        where: { correo: email },
      });

      if (existente) {
        const updateData: Record<string, unknown> = { [campoProveedor]: providerId };

        if (avatar && !existente.avatar) {
          updateData.avatar = avatar;
        }

        // La cuenta se registró con este correo pero nunca se verificó: el dueño real del
        // correo es quien acaba de entrar con el proveedor. Se descarta la contraseña que
        // puso quien la registró (pudo ser un tercero) y se cierran sus sesiones.
        if (!existente.email_verificado_en) {
          updateData.email_verificado_en = new Date();
          updateData.password = null;
          updateData.sesion_version = { increment: 1 };
        }

        usuario = await this.prisma.usuarios.update({
          where: { id: existente.id },
          data: updateData,
        });
      } else {
        // 3. Crear usuario nuevo
        usuario = await this.prisma.usuarios.create({
          data: {
            nombre,
            correo: email,
            avatar,
            [campoProveedor]: providerId,
            email_verificado_en: new Date(),
            preferencias: { create: {} },
          },
        });
      }
    }

    return usuario;
  }

  /**
   * Código de un solo propósito y 60 s de vida que viaja en la URL de retorno del OAuth.
   * No sirve como token de acceso (la estrategia JWT rechaza cualquier token con `tipo`).
   */
  generarCodigoOAuth(usuario: UsuarioParaToken): string {
    const payload: JwtPayload = {
      sub: usuario.id,
      correo: usuario.correo,
      ver: usuario.sesion_version,
      tipo: 'oauth-codigo',
    };
    return this.jwtService.sign(payload, { expiresIn: VIGENCIA_CODIGO_OAUTH });
  }

  async intercambiarCodigoOAuth(codigo: string) {
    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(codigo);
    } catch {
      throw new UnauthorizedException('El código de inicio de sesión expiró. Intenta de nuevo.');
    }

    if (payload.tipo !== 'oauth-codigo') {
      throw new UnauthorizedException('Código inválido');
    }

    const usuario = await this.prisma.usuarios.findUnique({ where: { id: payload.sub } });
    if (!usuario || (payload.ver ?? 0) !== usuario.sesion_version) {
      throw new UnauthorizedException('Código inválido');
    }

    // Google/Discord no tienen casilla "Recuérdame": la sesión queda recordada, como hasta ahora
    return this.respuestaSesion(usuario, 'Inicio de sesión exitoso', true);
  }

  // ============================================================
  // ACTUALIZAR PREFERENCIAS
  // ============================================================
  async actualizarPreferencias(usuarioId: string, dto: ActualizarPreferenciasDto) {
    // Solo los campos enviados; el resto queda como estaba (o con su valor por defecto)
    const cambios = {
      ...(dto.sfw !== undefined && { sfw: dto.sfw }),
      ...(dto.notifNoticias !== undefined && { notifNoticias: dto.notifNoticias }),
      ...(dto.correoNoticias !== undefined && { correoNoticias: dto.correoNoticias }),
    };

    const preferencias = await this.prisma.preferencias.upsert({
      where: { usuarioId },
      update: cambios,
      create: { usuarioId, ...cambios },
    });

    return {
      ok: true,
      mensaje: 'Preferencias actualizadas',
      data: preferencias,
    };
  }

  // ============================================================
  // SUBIR AVATAR
  // ============================================================
  private eliminarAvatarDeStorage(avatarUrl: string | null) {
    return this.supabase.eliminarPorUrl(this.supabase.buckets.avatars, avatarUrl);
  }

  async subirAvatar(usuarioId: string, imagen: ImagenValidada) {
    const usuario = await this.prisma.usuarios.findUnique({ where: { id: usuarioId } });
    await this.eliminarAvatarDeStorage(usuario?.avatar ?? null);

    // La extensión sale del contenido real del archivo, nunca del nombre que manda el cliente
    const filePath = `${usuarioId}.${imagen.extension}`;

    const bucket = this.supabase.buckets.avatars;
    const { error: uploadError } = await this.supabase
      .storage(bucket)
      .upload(filePath, imagen.buffer, {
        contentType: imagen.contentType,
        upsert: true,
      });

    if (uploadError) {
      this.logger.error(`Error subiendo avatar: ${uploadError.message}`);
      throw new InternalServerErrorException('No se pudo subir la foto de perfil');
    }

    const { data: urlData } = this.supabase.storage(bucket).getPublicUrl(filePath);

    const avatarUrl = urlData.publicUrl;

    await this.prisma.usuarios.update({
      where: { id: usuarioId },
      data: { avatar: avatarUrl },
    });

    return {
      ok: true,
      mensaje: 'Foto de perfil actualizada',
      data: { avatar: `${avatarUrl}?t=${Date.now()}` },
    };
  }

  // ============================================================
  // ACTUALIZAR PERFIL (nombre)
  // ============================================================
  async actualizarPerfil(usuarioId: string, dto: ActualizarPerfilDto) {
    const usuario = await this.prisma.usuarios.update({
      where: { id: usuarioId },
      data: { nombre: dto.nombre },
      select: {
        id: true,
        nombre: true,
        correo: true,
        avatar: true,
      },
    });

    return {
      ok: true,
      mensaje: 'Perfil actualizado exitosamente',
      data: usuario,
    };
  }

  // ============================================================
  // SOLICITAR CAMBIO DE CORREO
  // ============================================================
  async solicitarCambioCorreo(usuarioId: string, dto: SolicitarCambioCorreoDto) {
    const usuario = await this.prisma.usuarios.findUnique({
      where: { id: usuarioId },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    // Si es usuario OAuth sin password, no puede verificar con password
    if (!usuario.password) {
      throw new BadRequestException('Esta cuenta fue creada con un proveedor externo. Establece una contraseña primero desde configuración.');
    }

    // 400 y no 401: un 401 significa "sesión inválida" y el frontend cierra la sesión
    const passwordValido = await bcrypt.compare(dto.password, usuario.password);
    if (!passwordValido) {
      throw new BadRequestException('La contraseña actual es incorrecta');
    }

    if (dto.nuevoCorreo === usuario.correo) {
      throw new BadRequestException('El nuevo correo es igual al actual');
    }

    const existeOtro = await this.prisma.usuarios.findUnique({
      where: { correo: dto.nuevoCorreo },
    });
    if (existeOtro) {
      throw new ConflictException('Ya existe una cuenta con ese correo electrónico');
    }

    await this.prisma.usuarios.update({
      where: { id: usuarioId },
      data: { correo_pendiente: dto.nuevoCorreo },
    });

    try {
      await this.correoService.enviarCorreoCambioCorreo(
        dto.nuevoCorreo,
        usuario.nombre,
        this.tokenCorreo.generar(dto.nuevoCorreo, 'cambio-correo'),
      );
    } catch (err) {
      // Si falla el envío, igual dejamos el correo pendiente
      this.logger.error(`No se pudo enviar el correo de cambio de correo: ${(err as Error).message}`);
    }

    return {
      ok: true,
      mensaje: `Se envió un correo de verificación a ${dto.nuevoCorreo}. Confirma el cambio desde tu bandeja de entrada.`,
    };
  }

  // ============================================================
  // CONFIRMAR CAMBIO DE CORREO
  // ============================================================
  async confirmarCambioCorreo(sesion: UsuarioAutenticado, dto: ConfirmarCambioCorreoDto) {
    const usuarioId = sesion.id;
    const nuevoCorreo = this.leerTokenCorreo(dto.token, 'cambio-correo');

    const usuario = await this.prisma.usuarios.findFirst({
      where: {
        id: usuarioId,
        correo_pendiente: nuevoCorreo,
      },
    });

    if (!usuario) {
      throw new BadRequestException('Token de verificación inválido o el correo pendiente no coincide');
    }

    const existeOtro = await this.prisma.usuarios.findUnique({
      where: { correo: nuevoCorreo },
    });
    if (existeOtro && existeOtro.id !== usuarioId) {
      throw new ConflictException('Ese correo electrónico ya fue registrado por otro usuario');
    }

    const actualizado = await this.prisma.usuarios.update({
      where: { id: usuarioId },
      data: {
        correo: nuevoCorreo,
        correo_pendiente: null,
        // Cierra las demás sesiones; esta recibe un token nuevo abajo
        sesion_version: { increment: 1 },
      },
    });

    return {
      ok: true,
      mensaje: 'Correo electrónico actualizado exitosamente',
      data: {
        usuario: {
          id: actualizado.id,
          nombre: actualizado.nombre,
          correo: actualizado.correo,
          avatar: actualizado.avatar,
        },
        token: this.firmarSesion(actualizado, sesion.recordar),
      },
    };
  }

  // ============================================================
  // CAMBIAR CONTRASEÑA (autenticado, con password actual)
  // ============================================================
  async cambiarContrasena(sesion: UsuarioAutenticado, dto: CambiarContrasenaDto) {
    const usuarioId = sesion.id;
    const usuario = await this.prisma.usuarios.findUnique({
      where: { id: usuarioId },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (!usuario.password) {
      throw new BadRequestException('Tu cuenta no tiene contraseña. Usa "Establecer contraseña" para crear una.');
    }

    // 400 y no 401: un 401 significa "sesión inválida" y el frontend cierra la sesión
    const passwordValido = await bcrypt.compare(dto.contrasenaActual, usuario.password);
    if (!passwordValido) {
      throw new BadRequestException('La contraseña actual es incorrecta');
    }

    const actualizado = await this.prisma.usuarios.update({
      where: { id: usuarioId },
      data: {
        password: await this.hashPassword(dto.nuevaContrasena),
        // Cierra las demás sesiones; esta recibe un token nuevo
        sesion_version: { increment: 1 },
      },
    });

    return {
      ok: true,
      mensaje: 'Contraseña actualizada exitosamente',
      data: { token: this.firmarSesion(actualizado, sesion.recordar) },
    };
  }

  // ============================================================
  // ESTABLECER CONTRASEÑA (para usuarios OAuth sin password)
  // ============================================================
  async establecerContrasena(usuarioId: string, dto: EstablecerContrasenaDto) {
    const usuario = await this.prisma.usuarios.findUnique({
      where: { id: usuarioId },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (usuario.password) {
      throw new BadRequestException('Tu cuenta ya tiene contraseña. Usa "Cambiar contraseña" para actualizarla.');
    }

    await this.prisma.usuarios.update({
      where: { id: usuarioId },
      data: { password: await this.hashPassword(dto.password) },
    });

    return {
      ok: true,
      mensaje: 'Contraseña establecida exitosamente. Ahora puedes iniciar sesión con tu correo y contraseña.',
    };
  }

  // ============================================================
  // ELIMINAR CUENTA
  // ============================================================
  async eliminarCuenta(sesion: UsuarioAutenticado, dto: EliminarCuentaDto) {
    const usuario = await this.prisma.usuarios.findUnique({
      where: { id: sesion.id },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (usuario.nombre !== dto.nombre) {
      throw new BadRequestException('El nombre no coincide. Escribe exactamente tu nombre de usuario para confirmar.');
    }

    if (usuario.password) {
      // Cuenta con contraseña: se exige la contraseña actual
      if (!dto.password || !(await bcrypt.compare(dto.password, usuario.password))) {
        throw new BadRequestException('La contraseña es incorrecta');
      }
    } else {
      // Cuenta solo-OAuth: se exige un inicio de sesión reciente con el proveedor
      const edadSesion = Math.floor(Date.now() / 1000) - sesion.iat;
      if (!sesion.iat || edadSesion > VENTANA_REAUTENTICACION_S) {
        throw new ForbiddenException(
          'Por seguridad, cierra sesión y vuelve a entrar con Google o Discord antes de eliminar tu cuenta.',
        );
      }
    }

    await this.eliminarAvatarDeStorage(usuario.avatar);

    // Eliminar usuario (cascade elimina: preferencias, listas, listas_externas, grupos, etc.)
    await this.prisma.usuarios.delete({ where: { id: sesion.id } });

    return {
      ok: true,
      mensaje: 'Cuenta eliminada exitosamente.',
    };
  }
}
