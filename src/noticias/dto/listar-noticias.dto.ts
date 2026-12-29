import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';

const recortar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PaginaDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La página debe ser un número entero' })
  @Min(1)
  @Max(500)
  pagina?: number;
}

export class ListarNoticiasDto extends PaginaDto {
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(300, { message: 'La búsqueda puede tener hasta 300 caracteres' })
  q?: string;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(60)
  etiqueta?: string;

  /** "false" muestra también noticias NSFW (preferencia del usuario) */
  @IsOptional()
  @IsIn(['true', 'false'])
  sfw?: 'true' | 'false';
}
