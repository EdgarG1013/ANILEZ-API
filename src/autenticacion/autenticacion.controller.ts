import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  HttpException,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import type { Entorno } from '../config/entorno.js';
import { AutenticacionService } from './autenticacion.service.js';
import { RegistrarDto } from './dto/registrar.dto.js';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto.js';
import { OlvidarContrasenaDto } from './dto/olvidar-contrasena.dto.js';
import { RestablecerContrasenaDto } from './dto/restablecer-contrasena.dto.js';
import { VerificarEmailDto } from './dto/verificar-email.dto.js';
import { ActualizarPreferenciasDto } from './dto/actualizar-preferencias.dto.js';
import { ActualizarPerfilDto } from './dto/actualizar-perfil.dto.js';
import { SolicitarCambioCorreoDto } from './dto/solicitar-cambio-correo.dto.js';
import { ConfirmarCambioCorreoDto } from './dto/confirmar-cambio-correo.dto.js';
import { CambiarContrasenaDto } from './dto/cambiar-contrasena.dto.js';
import { EstablecerContrasenaDto } from './dto/establecer-contrasena.dto.js';
import { EliminarCuentaDto } from './dto/eliminar-cuenta.dto.js';
import { IntercambiarCodigoOAuthDto } from './dto/intercambiar-codigo-oauth.dto.js';
import type { UsuarioAutenticado } from './estrategias/jwt.strategy.js';
import { OPCIONES_SUBIDA_IMAGEN, validarImagen, type ArchivoSubido } from '../compartido/imagen.util.js';
import { LimiteIntentos, LimiteIntentosGuard } from '../compartido/limite-intentos.js';
import { JwtGuard } from './guards/jwt-auth.guard.js';
import { GoogleGuard } from './guards/google.guard.js';
import { DiscordGuard } from './guards/discord.guard.js';

// Límites por IP (ventana de 60 s; por defecto 60 peticiones). Los endpoints sensibles se
// endurecen con @LimiteIntentos. En memoria: en Vercel cada instancia lleva su propia cuenta.
const MINUTO = 60_000;
const ESTRICTO = { limite: 5, ventanaMs: MINUTO };
const MODERADO = { limite: 10, ventanaMs: MINUTO };

@Controller('auth')
@UseGuards(LimiteIntentosGuard)
export class AutenticacionController {
  constructor(
    private readonly autenticacionService: AutenticacionService,
    private readonly config: ConfigService<Entorno, true>,
  ) {}

  // ============================================================
  // ENDPOINTS TRADICIONALES
  // ============================================================

  // POST /auth/registrar
  @Post('registrar')
  @LimiteIntentos(ESTRICTO)
  registrar(@Body() dto: RegistrarDto) {
    return this.autenticacionService.registrar(dto);
  }

  // POST /auth/verificar-email
  @Post('verificar-email')
  @LimiteIntentos(MODERADO)
  @HttpCode(HttpStatus.OK)
  verificarEmail(@Body() dto: VerificarEmailDto) {
    return this.autenticacionService.verificarEmail(dto.token);
  }

  // POST /auth/iniciar-sesion
  @Post('iniciar-sesion')
  @LimiteIntentos(MODERADO)
  @HttpCode(HttpStatus.OK)
  iniciarSesion(@Body() dto: IniciarSesionDto) {
    return this.autenticacionService.iniciarSesion(dto);
  }

  // GET /auth/perfil (protegido)
  @UseGuards(JwtGuard)
  @Get('perfil')
  obtenerPerfil(@Request() req: { user: { id: string } }) {
    return this.autenticacionService.obtenerPerfil(req.user.id);
  }

  // POST /auth/olvidar-contrasena
  @Post('olvidar-contrasena')
  @LimiteIntentos(ESTRICTO)
  @HttpCode(HttpStatus.OK)
  olvidarContrasena(@Body() dto: OlvidarContrasenaDto) {
    return this.autenticacionService.olvidarContrasena(dto);
  }

  // POST /auth/restablecer-contrasena
  @Post('restablecer-contrasena')
  @LimiteIntentos(MODERADO)
  @HttpCode(HttpStatus.OK)
  restablecerContrasena(@Body() dto: RestablecerContrasenaDto) {
    return this.autenticacionService.restablecerContrasena(dto);
  }

  // POST /auth/cerrar-sesion (protegido)
  @UseGuards(JwtGuard)
  @Post('cerrar-sesion')
  @HttpCode(HttpStatus.OK)
  cerrarSesion() {
    return this.autenticacionService.cerrarSesion();
  }

  // PATCH /auth/preferencias (protegido) — Actualizar preferencias
  @UseGuards(JwtGuard)
  @Patch('preferencias')
  actualizarPreferencias(
    @Request() req: { user: { id: string } },
    @Body() dto: ActualizarPreferenciasDto,
  ) {
    return this.autenticacionService.actualizarPreferencias(
      req.user.id,
      dto.sfw,
    );
  }

  // PATCH /auth/avatar (protegido) — Subir foto de perfil
  @UseGuards(JwtGuard)
  @Patch('avatar')
  @UseInterceptors(FileInterceptor('archivo', OPCIONES_SUBIDA_IMAGEN))
  async subirAvatar(
    @Request() req: { user: { id: string } },
    @UploadedFile() archivo: ArchivoSubido | undefined,
  ) {
    return this.autenticacionService.subirAvatar(req.user.id, validarImagen(archivo));
  }

  // PATCH /auth/perfil (protegido) — Actualizar nombre
  @UseGuards(JwtGuard)
  @Patch('perfil')
  actualizarPerfil(
    @Request() req: { user: { id: string } },
    @Body() dto: ActualizarPerfilDto,
  ) {
    return this.autenticacionService.actualizarPerfil(req.user.id, dto);
  }

  // POST /auth/solicitar-cambio-correo (protegido) — Solicitar cambio de correo
  @UseGuards(JwtGuard)
  @Post('solicitar-cambio-correo')
  @LimiteIntentos(ESTRICTO)
  @HttpCode(HttpStatus.OK)
  solicitarCambioCorreo(
    @Request() req: { user: { id: string } },
    @Body() dto: SolicitarCambioCorreoDto,
  ) {
    return this.autenticacionService.solicitarCambioCorreo(req.user.id, dto);
  }

  // POST /auth/confirmar-cambio-correo (protegido) — Confirmar cambio de correo
  @UseGuards(JwtGuard)
  @Post('confirmar-cambio-correo')
  @HttpCode(HttpStatus.OK)
  confirmarCambioCorreo(
    @Request() req: { user: UsuarioAutenticado },
    @Body() dto: ConfirmarCambioCorreoDto,
  ) {
    return this.autenticacionService.confirmarCambioCorreo(req.user, dto);
  }

  // POST /auth/cambiar-contrasena (protegido) — Cambiar contraseña
  @UseGuards(JwtGuard)
  @Post('cambiar-contrasena')
  @LimiteIntentos(MODERADO)
  @HttpCode(HttpStatus.OK)
  cambiarContrasena(
    @Request() req: { user: UsuarioAutenticado },
    @Body() dto: CambiarContrasenaDto,
  ) {
    return this.autenticacionService.cambiarContrasena(req.user, dto);
  }

  // POST /auth/establecer-contrasena (protegido) — Establecer contraseña para OAuth
  @UseGuards(JwtGuard)
  @Post('establecer-contrasena')
  @HttpCode(HttpStatus.OK)
  establecerContrasena(
    @Request() req: { user: { id: string } },
    @Body() dto: EstablecerContrasenaDto,
  ) {
    return this.autenticacionService.establecerContrasena(req.user.id, dto);
  }

  // DELETE /auth/cuenta (protegido) — Eliminar cuenta
  @UseGuards(JwtGuard)
  @Delete('cuenta')
  @LimiteIntentos(ESTRICTO)
  @HttpCode(HttpStatus.OK)
  eliminarCuenta(
    @Request() req: { user: UsuarioAutenticado },
    @Body() dto: EliminarCuentaDto,
  ) {
    return this.autenticacionService.eliminarCuenta(req.user, dto);
  }

  // ============================================================
  // OAUTH
  // ============================================================
  // El JWT de acceso ya no viaja en la URL. El callback redirige al frontend con un
  // código de 60 s en el fragmento (#codigo=...), que no se envía a ningún servidor ni
  // aparece en el Referer, y el frontend lo canjea por el token con POST /auth/oauth/intercambiar.

  private async completarOAuth(
    provider: 'google' | 'discord',
    perfil: {
      providerId: string;
      email: string | null;
      emailVerificado: boolean;
      nombre: string;
      avatar: string | null;
    },
    res: Response,
  ) {
    const frontendUrl = this.config.get('FRONTEND_URL', { infer: true });
    try {
      const usuario = await this.autenticacionService.loginConProveedor({ provider, ...perfil });
      const codigo = this.autenticacionService.generarCodigoOAuth(usuario);
      res.redirect(`${frontendUrl}/auth/callback#codigo=${encodeURIComponent(codigo)}`);
    } catch (err) {
      // Solo se muestran mensajes de errores controlados; nunca detalles internos
      const mensaje =
        err instanceof HttpException ? err.message : 'No se pudo completar el inicio de sesión';
      res.redirect(`${frontendUrl}/auth/callback#error=${encodeURIComponent(mensaje)}`);
    }
  }

  // POST /auth/oauth/intercambiar → canjea el código del callback por el token de sesión
  @Post('oauth/intercambiar')
  @LimiteIntentos(MODERADO)
  @HttpCode(HttpStatus.OK)
  intercambiarCodigoOAuth(@Body() dto: IntercambiarCodigoOAuthDto) {
    return this.autenticacionService.intercambiarCodigoOAuth(dto.codigo);
  }

  // GET /auth/google → Redirige a Google para autenticar
  @Get('google')
  @UseGuards(GoogleGuard)
  googleAuth() {
    // Passport redirige automáticamente a Google
  }

  // GET /auth/google/callback → Google redirige aquí después de autenticar
  @Get('google/callback')
  @UseGuards(GoogleGuard)
  async googleCallback(@Request() req: { user: any }, @Res() res: Response) {
    await this.completarOAuth('google', req.user, res);
  }

  // GET /auth/discord → Redirige a Discord para autenticar
  @Get('discord')
  @UseGuards(DiscordGuard)
  discordAuth() {
    // Passport redirige automáticamente a Discord
  }

  // GET /auth/discord/callback → Discord redirige aquí después de autenticar
  @Get('discord/callback')
  @UseGuards(DiscordGuard)
  async discordCallback(@Request() req: { user: any }, @Res() res: Response) {
    await this.completarOAuth('discord', req.user, res);
  }
}
