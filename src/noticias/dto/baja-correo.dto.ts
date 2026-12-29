import { IsString, IsUUID, Matches } from 'class-validator';

export class BajaCorreoDto {
  @IsUUID('4')
  u: string;

  @IsString()
  @Matches(/^[0-9a-f]{64}$/i)
  f: string;
}
