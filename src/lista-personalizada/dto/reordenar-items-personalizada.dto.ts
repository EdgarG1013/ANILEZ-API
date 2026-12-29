import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';

export class ReordenarItemsPersonalizadaDto {
  /** ids de entradas de la biblioteca en el orden deseado */
  @IsArray()
  @ArrayMaxSize(2000)
  @IsUUID('4', { each: true })
  entradaIds: string[];
}
