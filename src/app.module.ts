import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module.js';
import { AutenticacionModule } from './autenticacion/autenticacion.module.js';
import { ListaModule } from './lista/lista.module.js';
import { GrupoModule } from './grupo/grupo.module.js';
import { CatalogoModule } from './catalogo/catalogo.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Límite base para los controladores que usan ThrottlerGuard (hoy: /auth)
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AutenticacionModule,
    ListaModule,
    GrupoModule,
    CatalogoModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
