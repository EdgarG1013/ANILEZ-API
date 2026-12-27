import { IsString, IsNotEmpty } from 'class-validator';

export class IntercambiarCodigoOAuthDto {
  @IsString()
  @IsNotEmpty()
  codigo: string;
}
