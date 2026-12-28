import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { AutenticacionController } from './autenticacion.controller.js';
import { AutenticacionService } from './autenticacion.service.js';
import { JwtEstrategia } from './estrategias/jwt.strategy.js';
import { GoogleEstrategia } from './estrategias/google.strategy.js';
import { DiscordEstrategia } from './estrategias/discord.strategy.js';
import { CorreoService } from './correo.service.js';
import { TokenCorreoService } from './token-correo.service.js';
import type { Entorno } from '../config/entorno.js';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Entorno, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        // Respaldo: los tokens de sesión definen su duración según "Recuérdame" (1 o 30 días)
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [AutenticacionController],
  providers: [
    AutenticacionService,
    JwtEstrategia,
    GoogleEstrategia,
    DiscordEstrategia,
    CorreoService,
    TokenCorreoService,
  ],
  exports: [AutenticacionService, JwtModule, PassportModule],
})
export class AutenticacionModule {}
