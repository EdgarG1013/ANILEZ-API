import { Module } from '@nestjs/common';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';
import { TituloPropioController } from './titulo-propio.controller.js';
import { TituloPropioService } from './titulo-propio.service.js';

@Module({
  imports: [AutenticacionModule],
  controllers: [TituloPropioController],
  providers: [TituloPropioService],
})
export class TituloPropioModule {}
