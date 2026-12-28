import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

const recortar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ActualizarListaPersonalizadaDto {
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la lista es obligatorio' })
  @MaxLength(60, { message: 'El nombre puede tener hasta 60 caracteres' })
  nombre?: string;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(200, { message: 'La descripción puede tener hasta 200 caracteres' })
  descripcion?: string;
}
