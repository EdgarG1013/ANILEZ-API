import { IsUUID } from 'class-validator';

export class AgregarItemPersonalizadaDto {
  /** id de la entrada de la biblioteca (tabla listas) */
  @IsUUID('4', { message: 'entradaId debe ser un identificador válido' })
  entradaId: string;
}
