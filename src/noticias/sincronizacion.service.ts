import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { estadoHttp, pedirTenrai } from '../compartido/tenrai.js';
import {
  aRelaciones,
  type TenraiNoticia,
  type TenraiNoticiaDetalle,
  type TenraiPaginacion,
  type TituloRelacionado,
} from './tenrai-noticias.js';

// ─── Sincronización de noticias y creación de notificaciones ─────────────────
// Tenrai no tiene webhooks ni RSS: una tarea periódica (cada hora) pide solo las noticias
// publicadas desde la última guardada, lee de cada una los anime/manga de los que trata
// (`relations` del detalle) y las cruza con las bibliotecas en la base de datos.
// Son ~5-10 noticias nuevas al día: unas pocas peticiones, sin importar cuántos usuarios haya.
//
// Se usa solo `relations` y no los enlaces del cuerpo: el cuerpo también enlaza obras que
// se mencionan de pasada (trabajos anteriores del autor, del estudio...), y notificarlas
// sería ruido.

const HORA = 60 * 60 * 1000;
/** La primera ejecución carga las noticias de los últimos 30 días (sin notificar) */
const RETROCESO_INICIAL_MS = 30 * 24 * HORA;
/** Solo se notifican noticias recientes: las de la carga inicial no generan avisos */
const ANTIGUEDAD_MAXIMA_NOTIFICACION_MS = 48 * HORA;
const LOTE = 100;

const recortar = (texto: string | null | undefined, max: number) => (texto ?? '').slice(0, max);

export interface ResultadoSincronizacion {
  /** Noticias nuevas guardadas en esta ejecución */
  guardadas: number;
  notificaciones: number;
  /** Quedaron noticias sin procesar (se siguen en la próxima ejecución) */
  pendientes: boolean;
}

interface NoticiaGuardada {
  id: number;
  publicadaEn: Date;
  relaciones: TituloRelacionado[];
}

@Injectable()
export class SincronizacionNoticiasService {
  private readonly logger = new Logger(SincronizacionNoticiasService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * @param presupuestoMs tiempo máximo para pedir detalles; lo que no alcance queda para
   * la próxima ejecución (la función serverless tiene un límite de duración)
   */
  async sincronizar(presupuestoMs = 9000): Promise<ResultadoSincronizacion> {
    const inicio = Date.now();

    // El cursor es la fecha de la noticia más reciente ya guardada. Se procesan de la más
    // antigua a la más nueva y se guardan una a una, así que si el tiempo se acaba a mitad
    // del lote, la próxima ejecución continúa donde quedó.
    const ultima = await this.prisma.noticia.findFirst({
      orderBy: { publicadaEn: 'desc' },
      select: { publicadaEn: true },
    });
    const desde = ultima?.publicadaEn ?? new Date(inicio - RETROCESO_INICIAL_MS);

    const p = new URLSearchParams({
      published_after: desde.toISOString(),
      order_by: 'published_at',
      sort: 'asc',
      limit: String(LOTE),
    });
    const lista = await pedirTenrai<{ data?: TenraiNoticia[]; pagination?: TenraiPaginacion }>(`/news?${p}`);
    const recibidas = lista.data ?? [];

    // published_after puede incluir la última ya guardada: se descartan las conocidas
    const conocidas = new Set(
      (
        await this.prisma.noticia.findMany({
          where: { id: { in: recibidas.map((n) => n.mal_id) } },
          select: { id: true },
        })
      ).map((n) => n.id),
    );
    const nuevas = recibidas.filter((n) => !conocidas.has(n.mal_id));

    const guardadas: NoticiaGuardada[] = [];
    let pendientes = Boolean(lista.pagination?.has_next_page);

    for (const resumen of nuevas) {
      if (Date.now() - inicio > presupuestoMs) {
        pendientes = true;
        break;
      }

      let relaciones: TituloRelacionado[] = [];
      try {
        // Markdown pesa menos que HTML y aquí solo interesan las relaciones
        const { data } = await pedirTenrai<{ data: TenraiNoticiaDetalle }>(`/news/${resumen.mal_id}?format=markdown`);
        relaciones = aRelaciones(data);
      } catch (err) {
        // Si el detalle no existe se guarda sin relaciones para no trabar el cursor;
        // cualquier otro error corta la ejecución y se reintenta en la próxima
        if (estadoHttp(err) !== 404) {
          this.logger.warn(
            `Sincronización interrumpida en la noticia ${resumen.mal_id}: ${estadoHttp(err) ?? (err as Error)?.message ?? 'error desconocido'}`,
          );
          pendientes = true;
          break;
        }
      }

      const publicadaEn = resumen.date ? new Date(resumen.date) : desde;
      const guardada = await this.guardar(resumen, publicadaEn, relaciones);
      if (guardada) guardadas.push({ id: resumen.mal_id, publicadaEn, relaciones });
    }

    const limiteNotificacion = Date.now() - ANTIGUEDAD_MAXIMA_NOTIFICACION_MS;
    const notificaciones = await this.crearNotificaciones(
      guardadas.filter((n) => n.publicadaEn.getTime() >= limiteNotificacion),
    );

    this.logger.log(`Noticias: ${guardadas.length} nuevas, ${notificaciones} notificaciones${pendientes ? ' (quedan pendientes)' : ''}`);
    return { guardadas: guardadas.length, notificaciones, pendientes };
  }

  /** Devuelve false si otra ejecución ya la había guardado */
  private async guardar(n: TenraiNoticia, publicadaEn: Date, relaciones: TituloRelacionado[]): Promise<boolean> {
    try {
      await this.prisma.noticia.create({
        data: {
          id: n.mal_id,
          titulo: recortar(n.title, 300),
          extracto: n.excerpt ?? '',
          img: n.images?.jpg?.image_url || null,
          autor: n.author_username ? recortar(n.author_username, 60) : null,
          url: n.url,
          publicadaEn,
          relaciones: {
            createMany: {
              data: relaciones.map((r) => ({ medio: r.medio, tenraiId: String(r.id), nombre: recortar(r.nombre, 300) })),
              skipDuplicates: true,
            },
          },
        },
      });
      return true;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
      throw err;
    }
  }

  /** Una notificación por usuario y noticia que trate de algún título de su biblioteca */
  async crearNotificaciones(noticias: NoticiaGuardada[]): Promise<number> {
    const pares = new Map<string, { medio: string; tenraiId: string }>();
    for (const n of noticias) {
      for (const r of n.relaciones) pares.set(`${r.medio}:${r.id}`, { medio: r.medio, tenraiId: String(r.id) });
    }
    if (pares.size === 0) return 0;

    const coincidencias = await this.prisma.lista.findMany({
      where: { OR: [...pares.values()] },
      select: { usuarioId: true, medio: true, tenraiId: true },
    });
    if (coincidencias.length === 0) return 0;

    // Quienes desactivaron las notificaciones de noticias
    const desactivados = new Set(
      (
        await this.prisma.preferencias.findMany({
          where: { usuarioId: { in: [...new Set(coincidencias.map((c) => c.usuarioId))] }, notifNoticias: false },
          select: { usuarioId: true },
        })
      ).map((p) => p.usuarioId),
    );

    // Títulos de cada usuario que salen en cada noticia
    const usuariosPorTitulo = new Map<string, string[]>();
    for (const c of coincidencias) {
      if (desactivados.has(c.usuarioId)) continue;
      const clave = `${c.medio}:${c.tenraiId}`;
      usuariosPorTitulo.set(clave, [...(usuariosPorTitulo.get(clave) ?? []), c.usuarioId]);
    }

    const filas = new Map<string, { usuarioId: string; noticiaId: number; titulos: string[] }>();
    for (const n of noticias) {
      for (const r of n.relaciones) {
        for (const usuarioId of usuariosPorTitulo.get(`${r.medio}:${r.id}`) ?? []) {
          const clave = `${usuarioId}:${n.id}`;
          const fila = filas.get(clave) ?? { usuarioId, noticiaId: n.id, titulos: [] };
          if (!fila.titulos.includes(r.nombre)) fila.titulos.push(r.nombre);
          filas.set(clave, fila);
        }
      }
    }
    if (filas.size === 0) return 0;

    const { count } = await this.prisma.notificacion.createMany({ data: [...filas.values()], skipDuplicates: true });
    return count;
  }
}
