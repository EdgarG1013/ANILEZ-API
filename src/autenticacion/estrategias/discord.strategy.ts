import { Strategy } from 'passport-discord';
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import type { Entorno } from '../../config/entorno.js';

@Injectable()
export class DiscordEstrategia extends PassportStrategy(Strategy, 'discord') {
  constructor(config: ConfigService<Entorno, true>) {
    super({
      clientID: config.get('DISCORD_CLIENT_ID', { infer: true }),
      clientSecret: config.get('DISCORD_CLIENT_SECRET', { infer: true }),
      callbackURL: `${config.get('BACKEND_URL', { infer: true })}/auth/discord/callback`,
      scope: ['identify', 'email'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: any,
    done: (err: any, user?: any) => void,
  ) {
    const { id, username, email, avatar, verified } = profile;

    const avatarUrl = avatar
      ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png`
      : null;

    done(null, {
      providerId: id,
      email: email ?? null,
      // Discord permite correos sin verificar: solo se confía en el correo si verified === true
      emailVerificado: verified === true,
      nombre: username,
      avatar: avatarUrl,
    });
  }
}
