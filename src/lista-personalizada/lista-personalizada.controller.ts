import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Request, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../autenticacion/guards/jwt-auth.guard.js';
import { ListaPersonalizadaService } from './lista-personalizada.service.js';
import { CrearListaPersonalizadaDto } from './dto/crear-lista-personalizada.dto.js';
import { ActualizarListaPersonalizadaDto } from './dto/actualizar-lista-personalizada.dto.js';
import { AgregarItemPersonalizadaDto } from './dto/agregar-item-personalizada.dto.js';
import { ReordenarItemsPersonalizadaDto } from './dto/reordenar-items-personalizada.dto.js';

type Req = { user: { id: string } };
const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('listas-personalizadas')
@UseGuards(JwtGuard)
export class ListaPersonalizadaController {
  constructor(private readonly servicio: ListaPersonalizadaService) {}

  // GET /listas-personalizadas → todas las listas del usuario con sus items
  @Get()
  obtenerTodas(@Request() req: Req) {
    return this.servicio.obtenerTodas(req.user.id);
  }

  // POST /listas-personalizadas → crear lista
  @Post()
  crear(@Request() req: Req, @Body() dto: CrearListaPersonalizadaDto) {
    return this.servicio.crear(req.user.id, dto);
  }

  // PATCH /listas-personalizadas/:id → renombrar / cambiar descripción
  @Patch(':id')
  actualizar(@Request() req: Req, @Param('id', uuid) id: string, @Body() dto: ActualizarListaPersonalizadaDto) {
    return this.servicio.actualizar(req.user.id, id, dto);
  }

  // DELETE /listas-personalizadas/:id → eliminar lista (los títulos siguen en la biblioteca)
  @Delete(':id')
  eliminar(@Request() req: Req, @Param('id', uuid) id: string) {
    return this.servicio.eliminar(req.user.id, id);
  }

  // POST /listas-personalizadas/:id/items → agregar una entrada de la biblioteca
  @Post(':id/items')
  agregarItem(@Request() req: Req, @Param('id', uuid) id: string, @Body() dto: AgregarItemPersonalizadaDto) {
    return this.servicio.agregarItem(req.user.id, id, dto.entradaId);
  }

  // PATCH /listas-personalizadas/:id/items → reordenar
  @Patch(':id/items')
  reordenar(@Request() req: Req, @Param('id', uuid) id: string, @Body() dto: ReordenarItemsPersonalizadaDto) {
    return this.servicio.reordenar(req.user.id, id, dto.entradaIds);
  }

  // DELETE /listas-personalizadas/:id/items/:entradaId → quitar de la lista (no de la biblioteca)
  @Delete(':id/items/:entradaId')
  quitarItem(@Request() req: Req, @Param('id', uuid) id: string, @Param('entradaId', uuid) entradaId: string) {
    return this.servicio.quitarItem(req.user.id, id, entradaId);
  }
}
