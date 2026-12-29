import { ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { ImagenValidada } from '../compartido/imagen.util.js';
import {
  ActualizarTituloPropioDto,
  CrearTituloPropioDto,
  DatosTituloPropioDto,
  ESTADOS_SEGUIMIENTO,
  type MedioPropio,
} from './dto/titulo-propio.dto.js';

// ─── Títulos propios ─────────────────────────────────────────────────────────
// Anime y manga que el usuario crea a mano porque no están en el catálogo. La ficha se guarda
// completa (con valores por defecto en lo que no llenó) con la forma del detalle del catálogo,
// así el frontend la muestra con los mismos componentes. Las imágenes subidas viven en
// `propios/{usuarioId}/` del bucket de imágenes y se borran cuando dejan de usarse.

export const MAX_TITULOS_PROPIOS = 300;

/** Ficha normalizada, tal como se guarda y se devuelve */
export type FichaPropia = ReturnType<typeof normalizarFicha>;

/** Campos de la ficha que aplican a cada medio (el resto se descarta al guardar) */
export function normalizarFicha(medio: MedioPropio, d: DatosTituloPropioDto) {
  const sinRepetir = (lista: string[] | undefined) => [...new Set(lista ?? [])];
  const tarjetas = (lista: DatosTituloPropioDto['relacionados']) => {
    const vistas = new Set<string>();
    return (lista ?? [])
      .filter((t) => {
        const clave = `${t.medio}:${t.id}`;
        if (vistas.has(clave)) return false;
        vistas.add(clave);
        return true;
      })
      .map((t) => ({
        medio: t.medio,
        id: t.id,
        title: t.title,
        year: t.year ?? 0,
        score: t.score ?? 0,
        type: t.type ?? '',
        img: t.img ?? '',
      }));
  };

  const comunes = {
    titulo: d.titulo,
    ...(d.tituloIngles && { tituloIngles: d.tituloIngles }),
    ...(d.tituloJapones && { tituloJapones: d.tituloJapones }),
    score: d.score ?? 0,
    votos: d.votos ?? 0,
    rank: d.rank ?? 0,
    popularidad: d.popularidad ?? 0,
    tipo: d.tipo ?? '',
    year: d.year ?? 0,
    estado: d.estado ?? '',
    fuente: d.fuente ?? '',
    generos: sinRepetir(d.generos),
    sinopsis: d.sinopsis ?? '',
    img: d.img ?? '',
    personajes: (d.personajes ?? []).map((p) => ({
      nombre: p.nombre,
      rol: p.rol ?? '',
      ...(p.img && { img: p.img }),
      ...(p.seiyuu && medio === 'anime' && { seiyuu: p.seiyuu }),
    })),
    relacionados: tarjetas(d.relacionados),
    similares: tarjetas(d.similares),
    externales: (d.externales ?? []).map((e) => ({ nombre: e.nombre, url: e.url })),
  };

  if (medio === 'manga') {
    return {
      ...comunes,
      volumenes: d.volumenes ?? 0,
      capitulos: d.capitulos ?? 0,
      autores: sinRepetir(d.autores),
    };
  }

  return {
    ...comunes,
    estudio: d.estudio ?? '',
    eps: d.eps ?? 0,
    clasificacion: d.clasificacion ?? '',
    duracion: d.duracion ?? '',
    banner: d.banner ?? '',
    ...(d.trailerYtId && { trailerYtId: d.trailerYtId }),
    openings: d.openings ?? [],
    endings: d.endings ?? [],
    episodios: [...(d.episodios ?? [])]
      .sort((a, b) => a.num - b.num)
      .map((e) => ({ num: e.num, titulo: e.titulo ?? '', fecha: e.fecha ?? '' })),
    streaming: (d.streaming ?? []).map((e) => ({ nombre: e.nombre, url: e.url })),
  };
}

/** Total de episodios o capítulos de la ficha (0 si no se conoce) */
function totalDe(medio: string, datos: unknown): number {
  const d = (datos ?? {}) as { eps?: number; capitulos?: number };
  return (medio === 'anime' ? d.eps : d.capitulos) ?? 0;
}

/** Al cambiar de medio, el estado equivalente ("viendo" ↔ "leyendo", "por-ver" ↔ "por-leer") */
function estadoPara(medio: MedioPropio, estado: string): string {
  if (ESTADOS_SEGUIMIENTO[medio].includes(estado)) return estado;
  const equivalencias: Record<string, string> = {
    viendo: 'leyendo',
    leyendo: 'viendo',
    'por-ver': 'por-leer',
    'por-leer': 'por-ver',
  };
  return equivalencias[estado] ?? ESTADOS_SEGUIMIENTO[medio][1];
}

/** El progreso nunca pasa del total cuando el total se conoce */
const ajustarProgreso = (progreso: number, total: number) => (total > 0 ? Math.min(progreso, total) : progreso);

interface FilaResumen {
  id: string;
  medio: string;
  titulo: string;
  estado: string;
  progreso: number;
  puntuacion: number;
  favorito: boolean;
  creadoEn: Date;
  actualizadoEn: Date;
  img: string | null;
  tipo: string | null;
  year: number | null;
  estadoEmision: string | null;
  generos: string[] | null;
  total: number | null;
}

@Injectable()
export class TituloPropioService {
  private readonly logger = new Logger(TituloPropioService.name);

  constructor(
    private prisma: PrismaService,
    private supabase: SupabaseService,
  ) {}

  private get bucket() {
    return this.supabase.buckets.imagenes;
  }

  /** Carpeta del usuario en Storage: solo se borran archivos de aquí dentro */
  private carpeta(usuarioId: string) {
    return `propios/${usuarioId}/`;
  }

  private async propio(usuarioId: string, id: string) {
    const titulo = await this.prisma.titulo_propio.findFirst({ where: { id, usuarioId } });
    if (!titulo) throw new NotFoundException('Título no encontrado');
    return titulo;
  }

  private aRespuesta(t: Prisma.titulo_propioGetPayload<true>) {
    return {
      id: t.id,
      medio: t.medio,
      titulo: t.titulo,
      datos: t.datos as FichaPropia,
      estado: t.estado,
      progreso: t.progreso,
      puntuacion: t.puntuacion,
      favorito: t.favorito,
      notas: t.notas,
      creadoEn: t.creadoEn,
      actualizadoEn: t.actualizadoEn,
    };
  }

  /**
   * Listado sin la ficha completa: la lista de episodios puede ser larga, así que de la ficha
   * solo se leen en SQL los campos que muestra la tarjeta.
   */
  async listar(usuarioId: string) {
    const filas = await this.prisma.$queryRaw<FilaResumen[]>`
      SELECT id, medio, titulo, estado, progreso, puntuacion, favorito,
             creado_en AS "creadoEn", actualizado_en AS "actualizadoEn",
             datos->>'img' AS img,
             datos->>'tipo' AS tipo,
             NULLIF(datos->>'year', '')::int AS year,
             datos->>'estado' AS "estadoEmision",
             ARRAY(SELECT jsonb_array_elements_text(COALESCE(datos->'generos', '[]'::jsonb))) AS generos,
             NULLIF(CASE WHEN medio = 'anime' THEN datos->>'eps' ELSE datos->>'capitulos' END, '')::int AS total
      FROM titulos_propios
      WHERE usuario_id = ${usuarioId}::uuid
      ORDER BY actualizado_en DESC`;

    return filas.map((f) => ({
      ...f,
      img: f.img ?? '',
      tipo: f.tipo ?? '',
      year: f.year ?? 0,
      estadoEmision: f.estadoEmision ?? '',
      generos: f.generos ?? [],
      total: f.total ?? 0,
    }));
  }

  async obtener(usuarioId: string, id: string) {
    return this.aRespuesta(await this.propio(usuarioId, id));
  }

  async crear(usuarioId: string, dto: CrearTituloPropioDto) {
    const total = await this.prisma.titulo_propio.count({ where: { usuarioId } });
    if (total >= MAX_TITULOS_PROPIOS) {
      throw new ConflictException(`Puedes crear hasta ${MAX_TITULOS_PROPIOS} títulos propios`);
    }

    const datos = normalizarFicha(dto.medio, dto.datos);
    const creado = await this.prisma.titulo_propio.create({
      data: {
        usuarioId,
        medio: dto.medio,
        titulo: datos.titulo,
        datos: datos as unknown as Prisma.InputJsonValue,
        estado: estadoPara(dto.medio, dto.estado ?? ESTADOS_SEGUIMIENTO[dto.medio][1]),
        progreso: ajustarProgreso(dto.progreso ?? 0, totalDe(dto.medio, datos)),
        puntuacion: dto.puntuacion ?? 0,
        favorito: dto.favorito ?? false,
        notas: dto.notas ?? '',
      },
    });
    return { ok: true, mensaje: 'Título creado', data: this.aRespuesta(creado) };
  }

  async actualizar(usuarioId: string, id: string, dto: ActualizarTituloPropioDto) {
    const actual = await this.propio(usuarioId, id);
    const medio = (dto.medio ?? actual.medio) as MedioPropio;

    // Si cambia el medio sin ficha nueva, se re-normaliza la actual (descarta campos del otro medio)
    const datos = dto.datos
      ? normalizarFicha(medio, dto.datos)
      : medio !== actual.medio
        ? normalizarFicha(medio, actual.datos as unknown as DatosTituloPropioDto)
        : (actual.datos as FichaPropia);

    const actualizado = await this.prisma.titulo_propio.update({
      where: { id },
      data: {
        medio,
        titulo: datos.titulo,
        ...((dto.datos || medio !== actual.medio) && { datos: datos as unknown as Prisma.InputJsonValue }),
        estado: estadoPara(medio, dto.estado ?? actual.estado),
        progreso: ajustarProgreso(dto.progreso ?? actual.progreso, totalDe(medio, datos)),
        ...(dto.puntuacion !== undefined && { puntuacion: dto.puntuacion }),
        ...(dto.favorito !== undefined && { favorito: dto.favorito }),
        ...(dto.notas !== undefined && { notas: dto.notas }),
      },
    });

    // Imágenes propias que la ficha nueva ya no usa
    const siguen = new Set(this.imagenesPropias(usuarioId, datos));
    await this.borrarImagenes(this.imagenesPropias(usuarioId, actual.datos).filter((r) => !siguen.has(r)));

    return { ok: true, mensaje: 'Título actualizado', data: this.aRespuesta(actualizado) };
  }

  async eliminar(usuarioId: string, id: string) {
    const actual = await this.propio(usuarioId, id);
    await this.prisma.titulo_propio.delete({ where: { id } });
    await this.borrarImagenes(this.imagenesPropias(usuarioId, actual.datos));
    return { ok: true, mensaje: 'Título eliminado' };
  }

  /**
   * Sube una imagen (portada, banner o personaje) antes de guardar la ficha: el formulario
   * la muestra al instante y manda la URL al guardar. El nombre es aleatorio y la extensión
   * sale del contenido real del archivo.
   */
  async subirImagen(usuarioId: string, imagen: ImagenValidada) {
    const ruta = `${this.carpeta(usuarioId)}${randomUUID()}.${imagen.extension}`;
    const { error } = await this.supabase
      .storage(this.bucket)
      .upload(ruta, imagen.buffer, { contentType: imagen.contentType, upsert: false });
    if (error) {
      this.logger.error(`Error subiendo imagen de título propio: ${error.message}`);
      throw new InternalServerErrorException('No pudimos subir la imagen. Inténtalo de nuevo.');
    }
    const { data } = this.supabase.storage(this.bucket).getPublicUrl(ruta);
    return { url: data.publicUrl };
  }

  /** Rutas en Storage de las imágenes de la ficha que están en la carpeta del usuario */
  private imagenesPropias(usuarioId: string, datos: unknown): string[] {
    const d = (datos ?? {}) as { img?: string; banner?: string; personajes?: { img?: string }[] };
    const urls = [d.img, d.banner, ...(d.personajes ?? []).map((p) => p.img)];
    // Solo nombres generados por subirImagen: una URL armada a mano no puede apuntar fuera de la carpeta
    const valida = new RegExp(`^propios/${usuarioId}/[0-9a-f-]{36}[.](jpg|png|webp|gif)$`);
    return urls
      .map((url) => this.supabase.rutaDesdeUrl(this.bucket, url))
      .filter((ruta): ruta is string => ruta !== null && valida.test(ruta));
  }

  /** Limpieza best-effort: si falla, el título ya quedó guardado o eliminado igual */
  private async borrarImagenes(rutas: string[]) {
    const unicas = [...new Set(rutas)];
    if (!unicas.length) return;
    try {
      const { error } = await this.supabase.storage(this.bucket).remove(unicas);
      if (error) this.logger.warn(`No se pudieron borrar imágenes de títulos propios: ${error.message}`);
    } catch (err) {
      this.logger.warn(`No se pudieron borrar imágenes de títulos propios: ${(err as Error).message}`);
    }
  }
}
