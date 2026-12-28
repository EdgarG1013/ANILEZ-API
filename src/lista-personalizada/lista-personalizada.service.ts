import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CrearListaPersonalizadaDto } from './dto/crear-lista-personalizada.dto.js';
import { ActualizarListaPersonalizadaDto } from './dto/actualizar-lista-personalizada.dto.js';

// ─── Listas personalizadas ───────────────────────────────────────────────────
// Listas con nombre propio, independientes de los grupos. Los items son referencias a
// entradas de la biblioteca del mismo usuario: el estado, el progreso y el favorito viven
// en la entrada, así que se ven igual aquí que en las listas normales.

const MAX_LISTAS = 50;

const SELECCION = {
  id: true,
  nombre: true,
  descripcion: true,
  creadoEn: true,
  items: {
    select: { entradaId: true, orden: true, agregadoEn: true },
    orderBy: [{ orden: 'asc' }, { agregadoEn: 'asc' }],
  },
} satisfies Prisma.lista_personalizadaSelect;

@Injectable()
export class ListaPersonalizadaService {
  constructor(private prisma: PrismaService) {}

  private esNombreDuplicado(err: unknown) {
    return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
  }

  /** Devuelve la lista solo si pertenece al usuario; si no, 404 (no se revela que existe) */
  private async listaPropia(usuarioId: string, listaId: string) {
    const lista = await this.prisma.lista_personalizada.findFirst({
      where: { id: listaId, usuarioId },
      select: { id: true },
    });
    if (!lista) throw new NotFoundException('Lista no encontrada');
    return lista;
  }

  async obtenerTodas(usuarioId: string) {
    return this.prisma.lista_personalizada.findMany({
      where: { usuarioId },
      select: SELECCION,
      orderBy: { creadoEn: 'asc' },
    });
  }

  async crear(usuarioId: string, dto: CrearListaPersonalizadaDto) {
    const total = await this.prisma.lista_personalizada.count({ where: { usuarioId } });
    if (total >= MAX_LISTAS) {
      throw new ConflictException(`Puedes tener hasta ${MAX_LISTAS} listas personalizadas`);
    }
    try {
      const lista = await this.prisma.lista_personalizada.create({
        data: { usuarioId, nombre: dto.nombre, descripcion: dto.descripcion ?? '' },
        select: SELECCION,
      });
      return { ok: true, mensaje: 'Lista creada', data: lista };
    } catch (err) {
      if (this.esNombreDuplicado(err)) throw new ConflictException('Ya tienes una lista con ese nombre');
      throw err;
    }
  }

  async actualizar(usuarioId: string, listaId: string, dto: ActualizarListaPersonalizadaDto) {
    await this.listaPropia(usuarioId, listaId);
    try {
      const lista = await this.prisma.lista_personalizada.update({
        where: { id: listaId },
        data: {
          ...(dto.nombre !== undefined && { nombre: dto.nombre }),
          ...(dto.descripcion !== undefined && { descripcion: dto.descripcion }),
        },
        select: SELECCION,
      });
      return { ok: true, mensaje: 'Lista actualizada', data: lista };
    } catch (err) {
      if (this.esNombreDuplicado(err)) throw new ConflictException('Ya tienes una lista con ese nombre');
      throw err;
    }
  }

  async eliminar(usuarioId: string, listaId: string) {
    await this.listaPropia(usuarioId, listaId);
    // Los items se borran en cascada; las entradas de la biblioteca no se tocan
    await this.prisma.lista_personalizada.delete({ where: { id: listaId } });
    return { ok: true, mensaje: 'Lista eliminada' };
  }

  async agregarItem(usuarioId: string, listaId: string, entradaId: string) {
    await this.listaPropia(usuarioId, listaId);

    // La entrada tiene que ser de la biblioteca del mismo usuario
    const entrada = await this.prisma.lista.findFirst({
      where: { id: entradaId, usuarioId },
      select: { id: true },
    });
    if (!entrada) throw new NotFoundException('El título no está en tu biblioteca');

    const ultimo = await this.prisma.lista_personalizada_item.aggregate({
      where: { listaId },
      _max: { orden: true },
    });

    try {
      const item = await this.prisma.lista_personalizada_item.create({
        data: { listaId, entradaId, orden: (ultimo._max.orden ?? -1) + 1 },
        select: { entradaId: true, orden: true, agregadoEn: true },
      });
      return { ok: true, mensaje: 'Título agregado a la lista', data: item };
    } catch (err) {
      if (this.esNombreDuplicado(err)) throw new ConflictException('Ese título ya está en la lista');
      throw err;
    }
  }

  async quitarItem(usuarioId: string, listaId: string, entradaId: string) {
    await this.listaPropia(usuarioId, listaId);
    // Solo sale de esta lista; sigue en la biblioteca
    const { count } = await this.prisma.lista_personalizada_item.deleteMany({
      where: { listaId, entradaId },
    });
    if (count === 0) throw new NotFoundException('Ese título no está en la lista');
    return { ok: true, mensaje: 'Título quitado de la lista' };
  }

  async reordenar(usuarioId: string, listaId: string, entradaIds: string[]) {
    await this.listaPropia(usuarioId, listaId);
    // Los ids que no pertenezcan a la lista simplemente no actualizan nada
    await this.prisma.$transaction(
      entradaIds.map((entradaId, orden) =>
        this.prisma.lista_personalizada_item.updateMany({
          where: { listaId, entradaId },
          data: { orden },
        }),
      ),
    );
    return { ok: true, mensaje: 'Orden actualizado' };
  }
}
