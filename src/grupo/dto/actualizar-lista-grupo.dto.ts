import { IsString, IsNotEmpty, IsInt, IsOptional, MaxLength, Min } from 'class-validator';

export class ActualizarListaGrupoDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orden?: number;
}
