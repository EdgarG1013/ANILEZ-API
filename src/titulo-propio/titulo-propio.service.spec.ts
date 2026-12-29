import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationPipe } from '@nestjs/common';
import { TituloPropioService, normalizarFicha, MAX_TITULOS_PROPIOS } from './titulo-propio.service.js';
import { CrearTituloPropioDto, type DatosTituloPropioDto } from './dto/titulo-propio.dto.js';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const BASE = 'https://proyecto.supabase.co/storage/v1/object/public/imagenes';
const IMG_A = `${BASE}/propios/${U1}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`;
const IMG_B = `${BASE}/propios/${U1}/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg`;

function crear() {
  const remove = vi.fn().mockResolvedValue({ error: null });
  const prisma = {
    titulo_propio: {
      count: vi.fn().mockResolvedValue(0),
      findFirst: vi.fn(),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 't1', ...data })),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 't1', ...data })),
      delete: vi.fn(),
    },
    $queryRaw: vi.fn(),
  };
  const supabase = {
    buckets: { imagenes: 'imagenes' },
    storage: () => ({ remove, upload: vi.fn().mockResolvedValue({ error: null }), getPublicUrl: (r: string) => ({ data: { publicUrl: `${BASE}/${r}` } }) }),
    rutaDesdeUrl: (bucket: string, url?: string | null) => {
      if (!url) return null;
      const partes = url.split('?')[0].split('/');
      const i = partes.indexOf(bucket);
      return i === -1 ? null : partes.slice(i + 1).join('/');
    },
  };
  return { prisma, remove, servicio: new TituloPropioService(prisma as never, supabase as never) };
}

const ficha = (extra: Partial<DatosTituloPropioDto> = {}) => ({ titulo: 'Mi anime', ...extra }) as DatosTituloPropioDto;

describe('normalizarFicha', () => {
  it('completa los valores por defecto y solo guarda los campos del medio', () => {
    const anime = normalizarFicha('anime', ficha({ volumenes: 3, eps: 12, generos: ['Acción', 'Acción', 'Drama'] }));
    expect(anime).toMatchObject({ titulo: 'Mi anime', eps: 12, score: 0, generos: ['Acción', 'Drama'], episodios: [], streaming: [] });
    expect(anime).not.toHaveProperty('volumenes');

    const manga = normalizarFicha('manga', ficha({ eps: 12, estudio: 'X', capitulos: 40 }));
    expect(manga).toMatchObject({ capitulos: 40, volumenes: 0, autores: [] });
    expect(manga).not.toHaveProperty('eps');
    expect(manga).not.toHaveProperty('estudio');
  });

  it('ordena los episodios y quita títulos enlazados repetidos', () => {
    const d = normalizarFicha(
      'anime',
      ficha({
        episodios: [{ num: 2, titulo: 'B' }, { num: 1 }] as never,
        relacionados: [
          { medio: 'anime', id: 5, title: 'A' },
          { medio: 'anime', id: 5, title: 'A otra vez' },
          { medio: 'manga', id: 5, title: 'Mismo id, otro medio' },
        ] as never,
      }),
    );
    expect((d as { episodios: unknown }).episodios).toEqual([{ num: 1, titulo: '', fecha: '' }, { num: 2, titulo: 'B', fecha: '' }]);
    expect(d.relacionados.map((r) => `${r.medio}:${r.title}`)).toEqual(['anime:A', 'manga:Mismo id, otro medio']);
  });
});

describe('validación de la ficha', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const validar = (body: unknown) => pipe.transform(body, { type: 'body', metatype: CrearTituloPropioDto });

  it('acepta solo el título y recorta los textos (los vacíos cuentan como no enviados)', async () => {
    const dto = (await validar({ medio: 'manga', datos: { titulo: '  Mi manga  ', sinopsis: '   ', autores: [' Ana ', ''] } })) as CrearTituloPropioDto;
    expect(dto.datos.titulo).toBe('Mi manga');
    expect(dto.datos.sinopsis).toBeUndefined();
    expect(dto.datos.autores).toEqual(['Ana']);
  });

  it('rechaza URLs que no son http(s), tráileres inválidos y campos desconocidos', async () => {
    await expect(validar({ medio: 'anime', datos: { titulo: 'X', img: 'javascript:alert(1)' } })).rejects.toBeDefined();
    await expect(validar({ medio: 'anime', datos: { titulo: 'X', trailerYtId: 'https://youtu.be/x' } })).rejects.toBeDefined();
    await expect(validar({ medio: 'anime', datos: { titulo: 'X', personajes: [{ nombre: 'A', extra: 1 }] } })).rejects.toBeDefined();
    await expect(validar({ medio: 'anime', datos: { titulo: '   ' } })).rejects.toBeDefined();
  });
});

describe('TituloPropioService', () => {
  let ctx: ReturnType<typeof crear>;
  beforeEach(() => {
    ctx = crear();
  });

  it('no deja pasar del máximo de títulos por usuario', async () => {
    ctx.prisma.titulo_propio.count.mockResolvedValue(MAX_TITULOS_PROPIOS);
    await expect(ctx.servicio.crear(U1, { medio: 'anime', datos: ficha() })).rejects.toMatchObject({ status: 409 });
    expect(ctx.prisma.titulo_propio.create).not.toHaveBeenCalled();
  });

  it('al crear usa "por ver/por leer" por defecto y no deja el progreso por encima del total', async () => {
    await ctx.servicio.crear(U1, { medio: 'manga', progreso: 90, datos: ficha({ capitulos: 40 }) });
    expect(ctx.prisma.titulo_propio.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ usuarioId: U1, estado: 'por-leer', progreso: 40, titulo: 'Mi anime' }),
    });
  });

  it('un título de otro usuario responde 404', async () => {
    ctx.prisma.titulo_propio.findFirst.mockResolvedValue(null);
    await expect(ctx.servicio.actualizar(U1, 't-ajeno', { favorito: true })).rejects.toMatchObject({ status: 404 });
    await expect(ctx.servicio.eliminar(U1, 't-ajeno')).rejects.toMatchObject({ status: 404 });
    expect(ctx.prisma.titulo_propio.findFirst).toHaveBeenCalledWith({ where: { id: 't-ajeno', usuarioId: U1 } });
    expect(ctx.prisma.titulo_propio.delete).not.toHaveBeenCalled();
  });

  it('al pasar de anime a manga convierte el estado y descarta los campos de anime', async () => {
    ctx.prisma.titulo_propio.findFirst.mockResolvedValue({
      id: 't1', medio: 'anime', estado: 'viendo', progreso: 3,
      datos: normalizarFicha('anime', ficha({ eps: 12, estudio: 'Estudio' })),
    });
    await ctx.servicio.actualizar(U1, 't1', { medio: 'manga' });
    const { data } = ctx.prisma.titulo_propio.update.mock.calls[0][0] as { data: { estado: string; datos: object } };
    expect(data.estado).toBe('leyendo');
    expect(data.datos).not.toHaveProperty('estudio');
    expect(data.datos).toHaveProperty('capitulos', 0);
  });

  it('al editar borra solo las imágenes propias que la ficha ya no usa', async () => {
    ctx.prisma.titulo_propio.findFirst.mockResolvedValue({
      id: 't1', medio: 'anime', estado: 'viendo', progreso: 0,
      datos: {
        titulo: 'X',
        img: IMG_A,
        banner: 'https://cdn.myanimelist.net/images/anime/1/1.jpg',
        personajes: [
          { nombre: 'P', img: IMG_B },
          // Rutas que no generó subirImagen: nunca se borran
          { nombre: 'Q', img: `${BASE}/propios/${U2}/cccccccc-cccc-4ccc-8ccc-cccccccccccc.png` },
          { nombre: 'R', img: `${BASE}/propios/${U1}/../anime/1.jpg` },
        ],
      },
    });
    await ctx.servicio.actualizar(U1, 't1', { datos: ficha({ img: IMG_B }) });
    expect(ctx.remove).toHaveBeenCalledTimes(1);
    expect(ctx.remove).toHaveBeenCalledWith([`propios/${U1}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`]);
  });

  it('al eliminar borra el título y sus imágenes subidas', async () => {
    ctx.prisma.titulo_propio.findFirst.mockResolvedValue({ id: 't1', medio: 'anime', datos: { titulo: 'X', img: IMG_A, banner: IMG_A } });
    await ctx.servicio.eliminar(U1, 't1');
    expect(ctx.prisma.titulo_propio.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
    expect(ctx.remove).toHaveBeenCalledWith([`propios/${U1}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`]);
  });
});
