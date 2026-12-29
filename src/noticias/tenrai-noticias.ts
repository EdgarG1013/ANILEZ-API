// ─── Noticias de Tenrai: tipos de la API y formato que recibe el frontend ────
// Las noticias son de MyAnimeList (en inglés). El detalle trae `relations`: los anime y
// manga de los que trata la noticia, con su ID de MAL, que es el mismo `tenrai_id` que
// guardan las listas de la biblioteca.

export type Medio = 'anime' | 'manga';

interface TenraiRelacionado {
  mal_id: number;
  name: string;
  url?: string;
}

export interface TenraiNoticia {
  mal_id: number;
  url: string;
  title: string;
  date?: string | null;
  author_username?: string | null;
  author_url?: string | null;
  forum_url?: string | null;
  images?: { jpg?: { image_url?: string | null } };
  comments?: number;
  excerpt?: string;
}

export interface TenraiNoticiaDetalle extends TenraiNoticia {
  content?: { html?: string; markdown?: string };
  relations?: { anime?: TenraiRelacionado[]; manga?: TenraiRelacionado[] };
}

export interface TenraiPaginacion {
  last_visible_page?: number;
  has_next_page?: boolean;
  current_page?: number;
  items?: { count?: number; total?: number; per_page?: number };
}

// ─── Formato de respuesta ────────────────────────────────────────────────────

export interface NoticiaResumen {
  id: number;
  titulo: string;
  extracto: string;
  img: string | null;
  autor: string | null;
  fecha: string | null;
  url: string;
  comentarios: number | null;
}

export interface TituloRelacionado {
  medio: Medio;
  id: number;
  nombre: string;
}

export interface NoticiaDetalle extends NoticiaResumen {
  autorUrl: string | null;
  foroUrl: string | null;
  /** HTML original de MyAnimeList: el frontend lo sanea antes de mostrarlo */
  html: string;
  relaciones: TituloRelacionado[];
}

export interface PaginaNoticias<T = NoticiaResumen> {
  items: T[];
  pagina: number;
  hayMas: boolean;
  /** Total de resultados, si la fuente lo informa */
  total: number | null;
}

export function aResumen(n: TenraiNoticia): NoticiaResumen {
  return {
    id: n.mal_id,
    titulo: n.title,
    extracto: n.excerpt ?? '',
    img: n.images?.jpg?.image_url || null,
    autor: n.author_username || null,
    fecha: n.date || null,
    url: n.url,
    comentarios: n.comments ?? null,
  };
}

/** Anime y manga de los que trata la noticia, sin repetidos */
export function aRelaciones(n: TenraiNoticiaDetalle): TituloRelacionado[] {
  const vistos = new Set<string>();
  const salida: TituloRelacionado[] = [];
  for (const medio of ['anime', 'manga'] as const) {
    for (const r of n.relations?.[medio] ?? []) {
      const clave = `${medio}:${r.mal_id}`;
      if (!Number.isInteger(r.mal_id) || vistos.has(clave)) continue;
      vistos.add(clave);
      salida.push({ medio, id: r.mal_id, nombre: r.name });
    }
  }
  return salida;
}

export function aDetalle(n: TenraiNoticiaDetalle): NoticiaDetalle {
  return {
    ...aResumen(n),
    autorUrl: n.author_url || null,
    foroUrl: n.forum_url || null,
    html: n.content?.html ?? '',
    relaciones: aRelaciones(n),
  };
}
