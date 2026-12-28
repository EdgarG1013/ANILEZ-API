import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { ListaPersonalizadaService } from './lista-personalizada.service.js';

const duplicado = () =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' });

function crear() {
  const prisma = {
    lista_personalizada: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    lista_personalizada_item: {
      aggregate: vi.fn().mockResolvedValue({ _max: { orden: 2 } }),
      create: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
    },
    lista: { findFirst: vi.fn(), delete: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  };
  return { prisma, servicio: new ListaPersonalizadaService(prisma as never) };
}

describe('ListaPersonalizadaService', () => {
  let ctx: ReturnType<typeof crear>;
  beforeEach(() => {
    ctx = crear();
  });

  it('una lista de otro usuario responde 404 y no se modifica', async () => {
    ctx.prisma.lista_personalizada.findFirst.mockResolvedValue(null);
    await expect(ctx.servicio.eliminar('u1', 'lista-ajena')).rejects.toMatchObject({ status: 404 });
    await expect(ctx.servicio.agregarItem('u1', 'lista-ajena', 'e1')).rejects.toMatchObject({ status: 404 });
    expect(ctx.prisma.lista_personalizada.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'lista-ajena', usuarioId: 'u1' } }),
    );
    expect(ctx.prisma.lista_personalizada.delete).not.toHaveBeenCalled();
  });

  it('no permite agregar entradas de la biblioteca de otro usuario', async () => {
    ctx.prisma.lista_personalizada.findFirst.mockResolvedValue({ id: 'l1' });
    ctx.prisma.lista.findFirst.mockResolvedValue(null);
    await expect(ctx.servicio.agregarItem('u1', 'l1', 'entrada-ajena')).rejects.toMatchObject({ status: 404 });
    expect(ctx.prisma.lista.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'entrada-ajena', usuarioId: 'u1' } }),
    );
    expect(ctx.prisma.lista_personalizada_item.create).not.toHaveBeenCalled();
  });

  it('agrega el título al final de la lista', async () => {
    ctx.prisma.lista_personalizada.findFirst.mockResolvedValue({ id: 'l1' });
    ctx.prisma.lista.findFirst.mockResolvedValue({ id: 'e1' });
    ctx.prisma.lista_personalizada_item.create.mockResolvedValue({ entradaId: 'e1', orden: 3 });
    await ctx.servicio.agregarItem('u1', 'l1', 'e1');
    expect(ctx.prisma.lista_personalizada_item.create.mock.calls[0][0].data).toEqual({ listaId: 'l1', entradaId: 'e1', orden: 3 });
  });

  it('un título repetido o un nombre de lista repetido responden 409', async () => {
    ctx.prisma.lista_personalizada.findFirst.mockResolvedValue({ id: 'l1' });
    ctx.prisma.lista.findFirst.mockResolvedValue({ id: 'e1' });
    ctx.prisma.lista_personalizada_item.create.mockRejectedValue(duplicado());
    await expect(ctx.servicio.agregarItem('u1', 'l1', 'e1')).rejects.toMatchObject({ status: 409 });

    ctx.prisma.lista_personalizada.create.mockRejectedValue(duplicado());
    await expect(ctx.servicio.crear('u1', { nombre: 'Isekai' })).rejects.toThrow(/Ya tienes una lista con ese nombre/);
  });

  it('limita la cantidad de listas por usuario', async () => {
    ctx.prisma.lista_personalizada.count.mockResolvedValue(50);
    await expect(ctx.servicio.crear('u1', { nombre: 'Otra' })).rejects.toMatchObject({ status: 409 });
    expect(ctx.prisma.lista_personalizada.create).not.toHaveBeenCalled();
  });

  it('quitar un título solo lo saca de la lista, no de la biblioteca', async () => {
    ctx.prisma.lista_personalizada.findFirst.mockResolvedValue({ id: 'l1' });
    ctx.prisma.lista_personalizada_item.deleteMany.mockResolvedValue({ count: 1 });
    await ctx.servicio.quitarItem('u1', 'l1', 'e1');
    expect(ctx.prisma.lista_personalizada_item.deleteMany).toHaveBeenCalledWith({ where: { listaId: 'l1', entradaId: 'e1' } });
    expect(ctx.prisma.lista.delete).not.toHaveBeenCalled();
  });

  it('reordena según la posición recibida', async () => {
    ctx.prisma.lista_personalizada.findFirst.mockResolvedValue({ id: 'l1' });
    await ctx.servicio.reordenar('u1', 'l1', ['e3', 'e1']);
    expect(ctx.prisma.lista_personalizada_item.updateMany.mock.calls.map(c => c[0])).toEqual([
      { where: { listaId: 'l1', entradaId: 'e3' }, data: { orden: 0 } },
      { where: { listaId: 'l1', entradaId: 'e1' }, data: { orden: 1 } },
    ]);
  });
});
