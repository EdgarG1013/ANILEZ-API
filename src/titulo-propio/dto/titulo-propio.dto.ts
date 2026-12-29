import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

// ─── Validación de la ficha de un título propio ──────────────────────────────
// La ficha tiene la misma forma que el detalle del catálogo (AnimeDetalle / MangaDetalle).
// Todo es opcional salvo el título: el formulario deja guardar con lo que el usuario tenga
// y completar el resto después. Los textos se recortan y los vacíos cuentan como "no enviado".

export const MEDIOS = ['anime', 'manga'] as const;
export type MedioPropio = (typeof MEDIOS)[number];

export const ESTADOS_SEGUIMIENTO: Record<MedioPropio, readonly string[]> = {
  anime: ['viendo', 'por-ver', 'completado', 'pausado', 'descartado'],
  manga: ['leyendo', 'por-leer', 'completado', 'pausado', 'descartado'],
};
const TODOS_LOS_ESTADOS = [...new Set([...ESTADOS_SEGUIMIENTO.anime, ...ESTADOS_SEGUIMIENTO.manga])];

/** Recorta el texto; "" pasa a undefined para que @IsOptional lo trate como ausente */
const texto = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const limpio = value.trim();
  return limpio === '' ? undefined : limpio;
};

/** Recorta cada texto de la lista y descarta los vacíos */
const listaDeTextos = ({ value }: { value: unknown }) =>
  Array.isArray(value)
    ? value.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== '')
    : value;

// Sin exigir TLD: en desarrollo las imágenes vienen de un Supabase local (http://localhost:54321/…)
const URL_HTTP = { protocols: ['http', 'https'], require_protocol: true, require_tld: false };
const MENSAJE_URL = 'Las imágenes y enlaces deben ser direcciones http(s) válidas';

export class PersonajeDto {
  @Transform(texto)
  @IsString()
  @IsNotEmpty({ message: 'Cada personaje necesita un nombre' })
  @MaxLength(100)
  nombre: string;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(40)
  rol?: string;

  @IsOptional()
  @Transform(texto)
  @IsUrl(URL_HTTP, { message: MENSAJE_URL })
  @MaxLength(1000)
  img?: string;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(100)
  seiyuu?: string;
}

export class EpisodioDto {
  @IsInt()
  @Min(0)
  @Max(100000)
  num: number;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(200)
  titulo?: string;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(40)
  fecha?: string;
}

export class EnlaceDto {
  @Transform(texto)
  @IsString()
  @IsNotEmpty({ message: 'Cada enlace necesita un nombre' })
  @MaxLength(60)
  nombre: string;

  @Transform(texto)
  @IsUrl(URL_HTTP, { message: MENSAJE_URL })
  @MaxLength(1000)
  url: string;
}

/** Título del catálogo enlazado como relacionado o similar (se guarda una copia para mostrarlo) */
export class TarjetaDto {
  @IsIn(MEDIOS)
  medio: MedioPropio;

  @IsInt()
  @Min(1)
  id: number;

  @Transform(texto)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2100)
  year?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  score?: number;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(30)
  type?: string;

  @IsOptional()
  @Transform(texto)
  @IsUrl(URL_HTTP, { message: MENSAJE_URL })
  @MaxLength(1000)
  img?: string;
}

export class DatosTituloPropioDto {
  // ── Comunes ──
  @Transform(texto)
  @IsString()
  @IsNotEmpty({ message: 'El título es obligatorio' })
  @MaxLength(200, { message: 'El título puede tener hasta 200 caracteres' })
  titulo: string;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(200)
  tituloIngles?: string;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(200)
  tituloJapones?: string;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(30)
  tipo?: string;

  /** Estado de emisión o publicación (no el seguimiento del usuario) */
  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(40)
  estado?: string;

  @IsOptional()
  @IsInt({ message: 'El año debe ser un número entero' })
  @Min(0)
  @Max(2100)
  year?: number;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(60)
  fuente?: string;

  @IsOptional()
  @Transform(listaDeTextos)
  @IsArray()
  @ArrayMaxSize(20, { message: 'Puedes poner hasta 20 géneros' })
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  generos?: string[];

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(5000, { message: 'La sinopsis puede tener hasta 5000 caracteres' })
  sinopsis?: string;

  @IsOptional()
  @Transform(texto)
  @IsUrl(URL_HTTP, { message: MENSAJE_URL })
  @MaxLength(1000)
  img?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'La puntuación admite hasta 2 decimales' })
  @Min(0)
  @Max(10)
  score?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  votos?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  rank?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  popularidad?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60, { message: 'Puedes poner hasta 60 personajes' })
  @ValidateNested({ each: true })
  @Type(() => PersonajeDto)
  personajes?: PersonajeDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'Puedes enlazar hasta 20 títulos relacionados' })
  @ValidateNested({ each: true })
  @Type(() => TarjetaDto)
  relacionados?: TarjetaDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'Puedes enlazar hasta 20 títulos similares' })
  @ValidateNested({ each: true })
  @Type(() => TarjetaDto)
  similares?: TarjetaDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'Puedes poner hasta 20 enlaces' })
  @ValidateNested({ each: true })
  @Type(() => EnlaceDto)
  externales?: EnlaceDto[];

  // ── Solo anime ──
  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(100)
  estudio?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  eps?: number;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(60)
  clasificacion?: string;

  @IsOptional()
  @Transform(texto)
  @IsString()
  @MaxLength(40)
  duracion?: string;

  @IsOptional()
  @Transform(texto)
  @IsUrl(URL_HTTP, { message: MENSAJE_URL })
  @MaxLength(1000)
  banner?: string;

  /** Solo el id del video de YouTube (11 caracteres) */
  @IsOptional()
  @Transform(texto)
  @Matches(/^[A-Za-z0-9_-]{11}$/, { message: 'El tráiler debe ser un video de YouTube válido' })
  trailerYtId?: string;

  @IsOptional()
  @Transform(listaDeTextos)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  openings?: string[];

  @IsOptional()
  @Transform(listaDeTextos)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  endings?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3000, { message: 'Puedes poner hasta 3000 episodios' })
  @ValidateNested({ each: true })
  @Type(() => EpisodioDto)
  episodios?: EpisodioDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'Puedes poner hasta 20 plataformas' })
  @ValidateNested({ each: true })
  @Type(() => EnlaceDto)
  streaming?: EnlaceDto[];

  // ── Solo manga ──
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  volumenes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  capitulos?: number;

  @IsOptional()
  @Transform(listaDeTextos)
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  autores?: string[];
}

/** Seguimiento del usuario: mismos campos y estados que la biblioteca */
class SeguimientoDto {
  @IsOptional()
  @IsIn(TODOS_LOS_ESTADOS, { message: 'Estado de seguimiento no válido' })
  estado?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  progreso?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  puntuacion?: number;

  @IsOptional()
  @IsBoolean()
  favorito?: boolean;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000, { message: 'Las notas pueden tener hasta 2000 caracteres' })
  notas?: string;
}

export class CrearTituloPropioDto extends SeguimientoDto {
  @IsIn(MEDIOS, { message: 'El medio debe ser anime o manga' })
  medio: MedioPropio;

  @ValidateNested()
  @Type(() => DatosTituloPropioDto)
  datos: DatosTituloPropioDto;
}

export class ActualizarTituloPropioDto extends SeguimientoDto {
  @IsOptional()
  @IsIn(MEDIOS, { message: 'El medio debe ser anime o manga' })
  medio?: MedioPropio;

  /** Si llega, reemplaza la ficha completa */
  @IsOptional()
  @ValidateNested()
  @Type(() => DatosTituloPropioDto)
  datos?: DatosTituloPropioDto;
}
