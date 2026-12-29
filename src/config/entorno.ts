import { z } from 'zod';

// ─── Variables de entorno ────────────────────────────────────────────────────
// Única fuente de verdad de la configuración. Se valida al arrancar (ConfigModule.validate):
// si falta algo obligatorio, la API no levanta y el error dice exactamente qué variable falta,
// en vez de fallar más tarde en la primera petición que la necesite.
//
// En el código se lee siempre con ConfigService<Entorno, true>, nunca con process.env.

const texto = z.string().trim().min(1, 'no puede estar vacía');

export const esquemaEntorno = z.object({
  // Base de datos (DIRECT_URL solo la usa `prisma migrate`)
  DATABASE_URL: texto,
  DIRECT_URL: texto.optional(),

  // Supabase Storage
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: texto,
  SUPABASE_STORAGE_BUCKET: texto.default('imagenes-anime'),
  SUPABASE_STORAGE_BUCKET_AVATAR: texto.default('avatars'),
  SUPABASE_STORAGE_BUCKET_GRUPOS: texto.default('portadas-grupos'),

  // Autenticación
  JWT_SECRET: texto,
  // Secreto de los enlaces de correo; si no se define se usa JWT_SECRET
  EMAIL_TOKEN_SECRET: texto.optional(),

  // URLs públicas
  FRONTEND_URL: z.url().default('http://localhost:3000'),
  BACKEND_URL: z.url().default('http://localhost:8000/api'),

  // OAuth
  GOOGLE_CLIENT_ID: texto,
  GOOGLE_CLIENT_SECRET: texto,
  DISCORD_CLIENT_ID: texto,
  DISCORD_CLIENT_SECRET: texto,

  // Correo (SMTP)
  MAIL_HOST: texto,
  MAIL_PORT: z.coerce.number().int().positive().default(587),
  MAIL_USERNAME: texto,
  MAIL_PASSWORD: texto,
  MAIL_FROM_ADDRESS: z.email().optional(),
  // Remitente de los resúmenes de noticias (tiene que estar verificado en el proveedor SMTP)
  MAIL_NOTICIAS_FROM: z.email().default('info@anilez.site'),

  // Tareas periódicas (sincronizar noticias, enviar resúmenes): las llama un cron con
  // "Authorization: Bearer <CRON_SECRET>". Sin definir, las tareas quedan deshabilitadas.
  CRON_SECRET: z.string().trim().min(16, 'debe tener al menos 16 caracteres').optional(),

  // Servidor
  PORT: z.coerce.number().int().positive().default(8000),
  // Vercel la define automáticamente en sus funciones
  VERCEL: z.string().optional(),
});

export type Entorno = z.infer<typeof esquemaEntorno>;

export function validarEntorno(config: Record<string, unknown>): Entorno {
  // Una variable definida pero vacía (MAIL_FROM_ADDRESS=) cuenta como no definida
  const limpio = Object.fromEntries(
    Object.entries(config).map(([k, v]) => [k, typeof v === 'string' && v.trim() === '' ? undefined : v]),
  );
  const resultado = esquemaEntorno.safeParse(limpio);
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((i) => `  • ${i.path.join('.') || '(raíz)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Configuración inválida. Revisa las variables de entorno:\n${detalle}`);
  }
  return resultado.data;
}
