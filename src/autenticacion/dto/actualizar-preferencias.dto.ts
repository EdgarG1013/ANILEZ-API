import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class ActualizarPreferenciasDto {
  @IsBoolean()
  @IsOptional()
  sfw?: boolean;

  /** Notificaciones en la app de las noticias de los títulos de la biblioteca */
  @IsBoolean()
  @IsOptional()
  notifNoticias?: boolean;

  /** Frecuencia del resumen de noticias por correo */
  @IsIn(['nunca', 'diario', 'semanal'], { message: 'La frecuencia debe ser nunca, diario o semanal' })
  @IsOptional()
  correoNoticias?: 'nunca' | 'diario' | 'semanal';
}
