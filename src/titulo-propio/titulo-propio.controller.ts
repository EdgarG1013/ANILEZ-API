import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtGuard } from '../autenticacion/guards/jwt-auth.guard.js';
import { LimiteIntentos, LimiteIntentosGuard } from '../compartido/limite-intentos.js';
import { OPCIONES_SUBIDA_IMAGEN, validarImagen, type ArchivoSubido } from '../compartido/imagen.util.js';
import { TituloPropioService } from './titulo-propio.service.js';
import { ActualizarTituloPropioDto, CrearTituloPropioDto } from './dto/titulo-propio.dto.js';

type Req = { user: { id: string } };
const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('titulos-propios')
@UseGuards(JwtGuard)
export class TituloPropioController {
  constructor(private readonly servicio: TituloPropioService) {}

  // GET /titulos-propios → resumen de todos los títulos del usuario (sin la ficha completa)
  @Get()
  listar(@Request() req: Req) {
    return this.servicio.listar(req.user.id);
  }

  // POST /titulos-propios/imagenes → sube una imagen y devuelve su URL para usarla en la ficha
  @Post('imagenes')
  @UseGuards(LimiteIntentosGuard)
  @LimiteIntentos({ limite: 40, ventanaMs: 10 * 60_000 })
  @UseInterceptors(FileInterceptor('archivo', OPCIONES_SUBIDA_IMAGEN))
  subirImagen(@Request() req: Req, @UploadedFile() archivo: ArchivoSubido | undefined) {
    return this.servicio.subirImagen(req.user.id, validarImagen(archivo));
  }

  // GET /titulos-propios/:id → ficha completa y seguimiento
  @Get(':id')
  obtener(@Request() req: Req, @Param('id', uuid) id: string) {
    return this.servicio.obtener(req.user.id, id);
  }

  // POST /titulos-propios → crear
  @Post()
  crear(@Request() req: Req, @Body() dto: CrearTituloPropioDto) {
    return this.servicio.crear(req.user.id, dto);
  }

  // PATCH /titulos-propios/:id → editar la ficha (completa) o solo el seguimiento
  @Patch(':id')
  actualizar(@Request() req: Req, @Param('id', uuid) id: string, @Body() dto: ActualizarTituloPropioDto) {
    return this.servicio.actualizar(req.user.id, id, dto);
  }

  // DELETE /titulos-propios/:id → eliminar (y sus imágenes subidas)
  @Delete(':id')
  eliminar(@Request() req: Req, @Param('id', uuid) id: string) {
    return this.servicio.eliminar(req.user.id, id);
  }
}
