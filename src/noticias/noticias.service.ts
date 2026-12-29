import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { estadoHttp, pedirTenrai } from '../compartido/tenrai.js';
import { CacheMemoria } from './cache-memoria.js';
import {
  aDetalle,
  aResumen,
  type NoticiaDetalle,
  type NoticiaResumen,
  type PaginaNoticias,
  type TenraiNoticia,
  type TenraiNoticiaDetalle,
  type TenraiPaginacion,
} from './tenrai-noticias.js';

const POR_PAGINA = 20;
const MINUTO = 60_000;

export interface FiltrosNoticias {
  pagina?: number;
  q?: string;
  etiqueta?: string;
  sfw?: boolean;
}

/** Noticia de "mi biblioteca": incluye los títulos del usuario de los que trata */
export type NoticiaBiblioteca = NoticiaResumen & { titulos: string[] };

interface FilaBiblioteca {
  id: number;
  titulo: string;
  extracto: string;
  img: string | null;
  autor: string | null;
  url: string;
  publicadaEn: Date;
  titulos: string[];
}

@Injectable()
export class NoticiasService {
  private readonly logger = new Logger(NoticiasService.name);
  private readonly cacheListas = new CacheMemoria<PaginaNoticias>(10 * MINUTO);
  private readonly cacheDetalles = new CacheMemoria<NoticiaDetalle>(6 * 60 * MINUTO);
  private readonly cacheEtiquetas = new CacheMemoria<string[]>(24 * 60 * MINUTO, 1);

  constructor(private readonly prisma: PrismaService) {}

  // ─── Todas las noticias (directo de Tenrai) ──────────────────────────────

  listar(filtros: FiltrosNoticias): Promise<PaginaNoticias> {
    const pagina = filtros.pagina ?? 1;
    const p = new URLSearchParams({
      page: String(pagina),
      limit: String(POR_PAGINA),
      order_by: 'published_at',
      sort: 'desc',
    });
    const q = filtros.q?.trim();
    if (q) p.set('q', q);
    if (filtros.etiqueta) p.set('tag', filtros.etiqueta);
    if (filtros.sfw !== false) p.set('sfw', 'true');

    return this.cacheListas.obtener(p.toString(), async () => {
      try {
        const json = await pedirTenrai<{ data?: TenraiNoticia[]; pagination?: TenraiPaginacion }>(`/news?${p}`);
        return {
          items: (json.data ?? []).map(aResumen),
          pagina,
          hayMas: Boolean(json.pagination?.has_next_page),
          total: json.pagination?.items?.total ?? null,
        };
      } catch (err) {
        this.logger.warn(`No se pudieron obtener las noticias (${estadoHttp(err) ?? 'sin respuesta'})`);
        throw new ServiceUnavailableException('No pudimos cargar las noticias. Inténtalo más tarde.');
      }
    });
  }

  // ─── Detalle de una noticia ──────────────────────────────────────────────

  detalle(id: number): Promise<NoticiaDetalle> {
    return this.cacheDetalles.obtener(String(id), async () => {
      try {
        const json = await pedirTenrai<{ data: TenraiNoticiaDetalle }>(`/news/${id}?format=html`);
        return aDetalle(json.data);
      } catch (err) {
        const estado = estadoHttp(err);
        if (estado === 404 || estado === 400) throw new NotFoundException('No encontramos esa noticia.');
        this.logger.warn(`No se pudo obtener la noticia ${id} (${estado ?? 'sin respuesta'})`);
        throw new ServiceUnavailableException('No pudimos cargar la noticia. Inténtalo más tarde.');
      }
    });
  }

  // ─── Etiquetas más usadas (para el filtro) ───────────────────────────────

  etiquetas(): Promise<string[]> {
    return this.cacheEtiquetas.obtener('todas', async () => {
      try {
        const json = await pedirTenrai<{ data?: { name: string; count: number }[] }>('/news/tags');
        return (json.data ?? [])
          .filter((t) => t.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, 40)
          .map((t) => t.name);
      } catch {
        throw new ServiceUnavailableException('No pudimos cargar las etiquetas de noticias.');
      }
    });
  }

  // ─── Noticias de los títulos de la biblioteca del usuario ────────────────
  // Sale de la copia local (tablas noticias / noticias_relaciones, que llena la tarea
  // periódica) cruzada con las listas del usuario: una sola consulta, sin importar
  // cuántos títulos tenga guardados.

  async biblioteca(usuarioId: string, pagina = 1): Promise<PaginaNoticias<NoticiaBiblioteca>> {
    const desplazamiento = (pagina - 1) * POR_PAGINA;
    const filas = await this.prisma.$queryRaw<FilaBiblioteca[]>`
      SELECT n.id, n.titulo, n.extracto, n.img, n.autor, n.url, n.publicada_en AS "publicadaEn",
             ARRAY(
               SELECT DISTINCT r.nombre
               FROM noticias_relaciones r
               JOIN listas l ON l.medio = r.medio AND l.tenrai_id = r.tenrai_id
               WHERE r.noticia_id = n.id AND l.usuario_id = ${usuarioId}::uuid
             ) AS titulos
      FROM noticias n
      WHERE EXISTS (
        SELECT 1
        FROM noticias_relaciones r
        JOIN listas l ON l.medio = r.medio AND l.tenrai_id = r.tenrai_id
        WHERE r.noticia_id = n.id AND l.usuario_id = ${usuarioId}::uuid
      )
      ORDER BY n.publicada_en DESC, n.id DESC
      LIMIT ${POR_PAGINA + 1} OFFSET ${desplazamiento}`;

    return {
      items: filas.slice(0, POR_PAGINA).map((f) => ({
        id: f.id,
        titulo: f.titulo,
        extracto: f.extracto,
        img: f.img,
        autor: f.autor,
        fecha: new Date(f.publicadaEn).toISOString(),
        url: f.url,
        comentarios: null,
        titulos: f.titulos,
      })),
      pagina,
      hayMas: filas.length > POR_PAGINA,
      total: null,
    };
  }
}
