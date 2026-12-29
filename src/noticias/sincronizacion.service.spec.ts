import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SincronizacionNoticiasService } from './sincronizacion.service.js';
import { pedirTenrai } from '../compartido/tenrai.js';

vi.mock('../compartido/tenrai.js', () => ({
  pedirTenrai: vi.fn(),
  estadoHttp: (err: { response?: { status?: number } }) => err?.response?.status,
}));

const pedir = vi.mocked(pedirTenrai);
const hace = (horas: number) => new Date(Date.now() - horas * 3600_000).toISOString();

const resumen = (id: number, fecha: string) => ({
  mal_id: id,
  url: `https://myanimelist.net/news/${id}`,
  title: `Noticia ${id}`,
  date: fecha,
  excerpt: 'Extracto',
  images: { jpg: { image_url: 'https://cdn.myanimelist.net/x.jpg' } },
});

function crear() {
  const prisma = {
    noticia: {
      findFirst: vi.fn().mockResolvedValue({ publicadaEn: new Date(hace(5)) }),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({}),
    },
    lista: { findMany: vi.fn().mockResolvedValue([]) },
    preferencias: { findMany: vi.fn().mockResolvedValue([]) },
    notificacion: { createMany: vi.fn(async ({ data }: { data: unknown[] }) => ({ count: data.length })) },
  };
  return { prisma, servicio: new SincronizacionNoticiasService(prisma as never) };
}

/** Respuestas de Tenrai: el listado y luego el detalle de cada noticia */
function responder(listado: ReturnType<typeof resumen>[], relaciones: Record<number, { anime?: unknown[]; manga?: unknown[] }>) {
  pedir.mockImplementation(async (endpoint: string) => {
    if (endpoint.startsWith('/news?')) return { data: listado, pagination: { has_next_page: false } };
    const id = Number(endpoint.match(/\/news\/(\d+)/)?.[1]);
    if (!(id in relaciones)) throw { response: { status: 404 } };
    return { data: { ...listado.find((n) => n.mal_id === id), relations: relaciones[id] } };
  });
}

describe('SincronizacionNoticiasService', () => {
  let ctx: ReturnType<typeof crear>;
  beforeEach(() => {
    pedir.mockReset();
    ctx = crear();
  });

  it('pide solo las noticias posteriores a la última guardada y descarta las conocidas', async () => {
    const ultima = new Date(hace(5));
    ctx.prisma.noticia.findFirst.mockResolvedValue({ publicadaEn: ultima });
    ctx.prisma.noticia.findMany.mockResolvedValue([{ id: 1 }]);
    responder([resumen(1, hace(5)), resumen(2, hace(1))], { 2: { anime: [] } });

    const r = await ctx.servicio.sincronizar();

    const listado = pedir.mock.calls[0][0];
    expect(listado).toContain(`published_after=${encodeURIComponent(ultima.toISOString())}`);
    expect(listado).toContain('sort=asc');
    expect(pedir).not.toHaveBeenCalledWith(expect.stringMatching(/^\/news\/1\?/));
    expect(ctx.prisma.noticia.create).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ guardadas: 1, notificaciones: 0, pendientes: false });
  });

  it('notifica a cada usuario que tiene en su biblioteca un título de la noticia', async () => {
    responder([resumen(10, hace(1))], {
      10: { anime: [{ mal_id: 63098, name: 'Psyren' }], manga: [{ mal_id: 3438, name: 'Psyren (manga)' }] },
    });
    ctx.prisma.lista.findMany.mockResolvedValue([
      { usuarioId: 'u1', medio: 'anime', tenraiId: '63098' },
      { usuarioId: 'u1', medio: 'manga', tenraiId: '3438' },
      { usuarioId: 'u2', medio: 'manga', tenraiId: '3438' },
      { usuarioId: 'u3', medio: 'anime', tenraiId: '63098' },
    ]);
    // u3 desactivó las notificaciones de noticias
    ctx.prisma.preferencias.findMany.mockResolvedValue([{ usuarioId: 'u3' }]);

    const r = await ctx.servicio.sincronizar();

    expect(ctx.prisma.noticia.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: 10,
        relaciones: {
          createMany: {
            data: [
              { medio: 'anime', tenraiId: '63098', nombre: 'Psyren' },
              { medio: 'manga', tenraiId: '3438', nombre: 'Psyren (manga)' },
            ],
            skipDuplicates: true,
          },
        },
      }),
    });
    expect(ctx.prisma.lista.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ medio: 'anime', tenraiId: '63098' }, { medio: 'manga', tenraiId: '3438' }] },
      }),
    );
    expect(ctx.prisma.notificacion.createMany).toHaveBeenCalledWith({
      data: [
        { usuarioId: 'u1', noticiaId: 10, titulos: ['Psyren', 'Psyren (manga)'] },
        { usuarioId: 'u2', noticiaId: 10, titulos: ['Psyren (manga)'] },
      ],
      skipDuplicates: true,
    });
    expect(r.notificaciones).toBe(2);
  });

  it('la carga inicial guarda los últimos 30 días pero no notifica noticias viejas', async () => {
    ctx.prisma.noticia.findFirst.mockResolvedValue(null);
    responder([resumen(20, hace(24 * 10))], { 20: { anime: [{ mal_id: 1, name: 'Cowboy Bebop' }] } });
    ctx.prisma.lista.findMany.mockResolvedValue([{ usuarioId: 'u1', medio: 'anime', tenraiId: '1' }]);

    const r = await ctx.servicio.sincronizar();

    const desde = new URLSearchParams(pedir.mock.calls[0][0].split('?')[1]).get('published_after')!;
    expect(Date.now() - new Date(desde).getTime()).toBeGreaterThan(29 * 24 * 3600_000);
    expect(ctx.prisma.noticia.create).toHaveBeenCalledTimes(1);
    expect(ctx.prisma.notificacion.createMany).not.toHaveBeenCalled();
    expect(r).toMatchObject({ guardadas: 1, notificaciones: 0 });
  });

  it('si el detalle no existe la guarda sin relaciones; otro error corta y queda pendiente', async () => {
    responder([resumen(30, hace(3)), resumen(31, hace(2))], {});
    pedir.mockImplementation(async (endpoint: string) => {
      if (endpoint.startsWith('/news?')) return { data: [resumen(30, hace(3)), resumen(31, hace(2))] };
      if (endpoint.startsWith('/news/30')) throw { response: { status: 404 } };
      throw { response: { status: 503 } };
    });

    const r = await ctx.servicio.sincronizar();

    expect(ctx.prisma.noticia.create).toHaveBeenCalledTimes(1);
    expect(ctx.prisma.noticia.create.mock.calls[0][0].data.id).toBe(30);
    expect(r).toEqual({ guardadas: 1, notificaciones: 0, pendientes: true });
  });

  it('se detiene al agotar el tiempo y deja el resto para la próxima ejecución', async () => {
    responder([resumen(40, hace(3)), resumen(41, hace(2))], { 40: {}, 41: {} });
    const r = await ctx.servicio.sincronizar(-1);
    expect(ctx.prisma.noticia.create).not.toHaveBeenCalled();
    expect(r.pendientes).toBe(true);
  });
});
