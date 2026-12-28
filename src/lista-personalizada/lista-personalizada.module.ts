import { Module } from '@nestjs/common';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';
import { ListaPersonalizadaController } from './lista-personalizada.controller.js';
import { ListaPersonalizadaService } from './lista-personalizada.service.js';

@Module({
  imports: [AutenticacionModule],
  controllers: [ListaPersonalizadaController],
  providers: [ListaPersonalizadaService],
})
export class ListaPersonalizadaModule {}
