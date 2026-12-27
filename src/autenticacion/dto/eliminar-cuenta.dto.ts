import { IsOptional, IsString } from 'class-validator';

export class EliminarCuentaDto {
  @IsString()
  nombre: string;

  // Obligatoria si la cuenta tiene contraseña. Las cuentas solo-OAuth deben
  // haber iniciado sesión recientemente (ver AutenticacionService.eliminarCuenta).
  @IsOptional()
  @IsString()
  password?: string;
}
