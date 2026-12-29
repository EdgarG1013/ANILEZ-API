import axios, { AxiosResponse } from 'axios';

// ─── Cliente de la API de Tenrai ─────────────────────────────────────────────
// Tenrai permite 4 peticiones/s y 120/min por IP sin clave. Todas las peticiones de la
// instancia (catálogo, noticias y la tarea periódica) pasan por la misma cola, con una
// pausa entre peticiones, y se reintentan con espera exponencial ante 429 y 5xx.

export const TENRAI_BASE = 'https://api.tenrai.org/v1';
const MAX_INTENTOS = 3;
const REINTENTABLES = [429, 503, 504];
const PAUSA_MS = 350;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

let cola: Promise<unknown> = Promise.resolve();

/** Estado HTTP de un error de axios (undefined si no hubo respuesta) */
export function estadoHttp(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

export function pedirTenrai<T>(endpoint: string): Promise<T> {
  const ejecutar = async (): Promise<T> => {
    for (let i = 0; i < MAX_INTENTOS; i++) {
      try {
        const res: AxiosResponse<T> = await axios.get(`${TENRAI_BASE}${endpoint}`, { timeout: 15000 });
        return res.data;
      } catch (err: unknown) {
        const status = estadoHttp(err);
        if (status && REINTENTABLES.includes(status) && i < MAX_INTENTOS - 1) {
          await esperar(1000 * Math.pow(2, i));
          continue;
        }
        throw err;
      }
    }
    throw new Error('La API de Tenrai no respondió tras los reintentos');
  };

  const siguiente = cola.then(ejecutar);
  cola = siguiente.then(
    () => esperar(PAUSA_MS),
    () => esperar(PAUSA_MS),
  );
  return siguiente;
}
