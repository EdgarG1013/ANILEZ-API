// ─── Caché en memoria con vencimiento y tamaño máximo ────────────────────────
// Vive mientras viva la instancia (en Vercel, unos minutos entre peticiones). Reduce las
// peticiones a Tenrai entre la caché de la CDN y la API; no es una fuente de verdad.

export class CacheMemoria<T> {
  private readonly datos = new Map<string, { valor: T; expira: number }>();

  constructor(
    private readonly ttlMs: number,
    private readonly maximo = 200,
  ) {}

  async obtener(clave: string, cargar: () => Promise<T>): Promise<T> {
    const ahora = Date.now();
    const guardado = this.datos.get(clave);
    if (guardado && guardado.expira > ahora) return guardado.valor;

    const valor = await cargar();
    this.datos.delete(clave);
    this.datos.set(clave, { valor, expira: ahora + this.ttlMs });
    // Map conserva el orden de inserción: el primero es el más antiguo
    while (this.datos.size > this.maximo) {
      this.datos.delete(this.datos.keys().next().value as string);
    }
    return valor;
  }
}
