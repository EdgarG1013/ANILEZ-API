import { IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class IniciarSesionDto {
  @IsEmail()
  correo: string;

  @IsString()
  @MinLength(8)
  password: string;

  /** "Recuérdame": sesión de 30 días en vez de 1 día */
  @IsOptional()
  @IsBoolean()
  recordar?: boolean;
}
