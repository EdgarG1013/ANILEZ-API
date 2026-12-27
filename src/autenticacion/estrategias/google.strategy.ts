import { Strategy, VerifyCallback } from 'passport-google-oauth20';
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import type { Entorno } from '../../config/entorno.js';

@Injectable()
export class GoogleEstrategia extends PassportStrategy(Strategy, 'google') {
  constructor(config: ConfigService<Entorno, true>) {
    super({
      clientID: config.get('GOOGLE_CLIENT_ID', { infer: true }),
      clientSecret: config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
      callbackURL: `${config.get('BACKEND_URL', { infer: true })}/auth/google/callback`,
      scope: ['email', 'profile'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: any,
    done: VerifyCallback,
  ) {
    const { id, emails, displayName, photos } = profile;

    done(null, {
      providerId: id,
      email: emails?.[0]?.value ?? null,
      emailVerificado: emails?.[0]?.verified === true || profile._json?.email_verified === true,
      nombre: displayName,
      avatar: photos?.[0]?.value ?? null,
    });
  }
}
