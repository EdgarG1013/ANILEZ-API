import { Controller, Get, Header, Param, ParseIntPipe, Query, Request, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../autenticacion/guards/jwt-auth.guard.js';
import { NoticiasService } from './noticias.service.js';
import { ListarNoticiasDto, PaginaDto } from './dto/listar-noticias.dto.js';

// Las noticias son públicas (mismos datos para todos): se cachean en la CDN de Vercel.
// "De mi biblioteca" depende del usuario: es privada y no se cachea.
const cache = (sMaxAge: number, swr: number) => `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`;

@Controller('noticias')
export class NoticiasController {
  constructor(private readonly servicio: NoticiasService) {}

  // GET /noticias?pagina&q&etiqueta&sfw → todas las noticias (de Tenrai)
  @Get()
  @Header('Cache-Control', cache(600, 3600))
  listar(@Query() dto: ListarNoticiasDto) {
    return this.servicio.listar({ pagina: dto.pagina, q: dto.q, etiqueta: dto.etiqueta, sfw: dto.sfw !== 'false' });
  }

  // GET /noticias/etiquetas → etiquetas más usadas, para el filtro
  @Get('etiquetas')
  @Header('Cache-Control', cache(86400, 86400))
  etiquetas() {
    return this.servicio.etiquetas();
  }

  // GET /noticias/biblioteca?pagina → noticias de los títulos de mi biblioteca
  @Get('biblioteca')
  @UseGuards(JwtGuard)
  biblioteca(@Request() req: { user: { id: string } }, @Query() dto: PaginaDto) {
    return this.servicio.biblioteca(req.user.id, dto.pagina);
  }

  // GET /noticias/:id → noticia completa con los títulos relacionados
  @Get(':id')
  @Header('Cache-Control', cache(21600, 86400))
  detalle(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.detalle(id);
  }
}
