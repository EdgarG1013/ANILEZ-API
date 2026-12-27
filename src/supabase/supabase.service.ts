import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Entorno } from '../config/entorno.js';

/** Cliente de un bucket (tipo explícito: la API declarada no puede inferirlo con `declaration: true`) */
export type ClienteBucket = ReturnType<SupabaseClient['storage']['from']>;

/**
 * Único cliente de Supabase de la API (antes se creaba uno por servicio).
 * Usa la clave service_role, así que solo vive en el servidor.
 */
@Injectable()
export class SupabaseService {
  readonly cliente: SupabaseClient;

  /** Nombres de los buckets de Storage, configurables por entorno */
  readonly buckets: { imagenes: string; avatars: string; portadas: string };

  constructor(config: ConfigService<Entorno, true>) {
    this.cliente = createClient(
      config.get('SUPABASE_URL', { infer: true }),
      config.get('SUPABASE_SERVICE_ROLE_KEY', { infer: true }),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    this.buckets = {
      imagenes: config.get('SUPABASE_STORAGE_BUCKET', { infer: true }),
      avatars: config.get('SUPABASE_STORAGE_BUCKET_AVATAR', { infer: true }),
      portadas: config.get('SUPABASE_STORAGE_BUCKET_GRUPOS', { infer: true }),
    };
  }

  storage(bucket: string): ClienteBucket {
    return this.cliente.storage.from(bucket);
  }

  /**
   * Extrae la ruta interna de un archivo a partir de su URL pública
   * (…/storage/v1/object/public/<bucket>/<ruta>?t=…). Devuelve null si la URL no es de ese bucket.
   */
  rutaDesdeUrl(bucket: string, url: string | null | undefined): string | null {
    if (!url) return null;
    const partes = url.split('?')[0].split('/');
    const i = partes.indexOf(bucket);
    return i === -1 ? null : partes.slice(i + 1).join('/');
  }

  /** Borra un archivo a partir de su URL pública; los errores se ignoran (limpieza best-effort) */
  async eliminarPorUrl(bucket: string, url: string | null | undefined): Promise<void> {
    const ruta = this.rutaDesdeUrl(bucket, url);
    if (!ruta) return;
    try {
      await this.storage(bucket).remove([ruta]);
    } catch {
      // Ignorar: el archivo pudo no existir
    }
  }
}
