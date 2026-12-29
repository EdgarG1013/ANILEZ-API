// ─── Plantilla del correo de resumen de noticias ─────────────────────────────
// Mismo diseño que los correos de verificación y recuperación (autenticacion/correo.service.ts):
// cabecera con el fondo y el logo, tarjeta oscura con el botón morado y pie con el enlace al sitio.
// Todo texto que viene de Tenrai se escapa: el título o el extracto de una noticia no
// pueden inyectar HTML en el correo.

const FONDO = 'https://res.cloudinary.com/dkggojses/image/upload/v1788139948/bg-emails_zxm0r6.png';
const LOGO = 'https://res.cloudinary.com/dkggojses/image/upload/v1788755301/logo_fwuv5m.svg';

export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Solo URLs http(s): evita javascript: u otros esquemas en los atributos */
function urlSegura(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? escaparHtml(url) : null;
}

const recortarTexto = (texto: string, max: number) =>
  texto.length > max ? `${texto.slice(0, max).replace(/\s+\S*$/, '')}…` : texto;

export interface NoticiaCorreo {
  id: number;
  titulo: string;
  extracto: string;
  img: string | null;
  publicadaEn: Date;
  /** Títulos de la biblioteca del usuario de los que trata */
  titulos: string[];
}

export interface DatosResumen {
  nombre: string;
  frecuencia: 'diario' | 'semanal';
  noticias: NoticiaCorreo[];
  /** Noticias que no entraron en el correo */
  restantes: number;
  frontendUrl: string;
  bajaUrl: string;
}

const formatoFecha = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function tarjetaNoticia(n: NoticiaCorreo, frontendUrl: string): string {
  const enlace = escaparHtml(`${frontendUrl}/panel/noticias/${n.id}`);
  const img = urlSegura(n.img);
  const sobre = n.titulos.length ? `Sobre ${n.titulos.map(escaparHtml).join(', ')}` : '';
  return `
    <tr>
      <td style="padding: 0 0 16px;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #16141e; border: 1px solid #2a2140; border-radius: 10px;">
          <tr>
            ${img ? `<td width="96" valign="top" style="padding: 14px 0 14px 14px;">
              <a href="${enlace}"><img src="${img}" alt="" width="96" style="display: block; width: 96px; height: 96px; object-fit: cover; border-radius: 8px; border: 0;"></a>
            </td>` : ''}
            <td valign="top" style="padding: 14px;">
              ${sobre ? `<p style="margin: 0 0 6px; color: #946ed9; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em;">${sobre}</p>` : ''}
              <a href="${enlace}" style="color: #f4f2fa; text-decoration: none; font-family: 'Oxanium', sans-serif; font-size: 16px; font-weight: 700; line-height: 1.35;">${escaparHtml(n.titulo)}</a>
              <p style="margin: 6px 0 0; color: #8a83a3; font-size: 12px;">${formatoFecha.format(n.publicadaEn)}</p>
              ${n.extracto ? `<p style="margin: 8px 0 0; color: #b9b3cc; font-size: 14px; line-height: 1.5;">${escaparHtml(recortarTexto(n.extracto, 180))}</p>` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>`;
}

export function asuntoResumen(datos: Pick<DatosResumen, 'noticias' | 'restantes'>): string {
  const total = datos.noticias.length + datos.restantes;
  if (total === 1) {
    const [n] = datos.noticias;
    return n.titulos[0] ? `Novedades de ${n.titulos[0]} - ANILEZ` : 'Una noticia nueva de tu biblioteca - ANILEZ';
  }
  return `${total} noticias nuevas de tu biblioteca - ANILEZ`;
}

export function textoPlanoResumen(d: DatosResumen): string {
  const lineas = d.noticias.map(
    (n) => `- ${n.titulo}${n.titulos.length ? ` (${n.titulos.join(', ')})` : ''}\n  ${d.frontendUrl}/panel/noticias/${n.id}`,
  );
  return [
    `¡Hola ${d.nombre}!`,
    '',
    'Estas son las noticias nuevas sobre títulos de tu biblioteca:',
    '',
    ...lineas,
    ...(d.restantes > 0 ? ['', `Y ${d.restantes} más en ${d.frontendUrl}/panel/noticias?filtro=biblioteca`] : []),
    '',
    `Cambiar la frecuencia: ${d.frontendUrl}/panel/configuracion`,
    `Dejar de recibir estos correos: ${d.bajaUrl}`,
  ].join('\n');
}

export function htmlResumen(d: DatosResumen): string {
  const frontend = escaparHtml(d.frontendUrl);
  const intro =
    d.frecuencia === 'semanal'
      ? 'Esta semana hubo noticias sobre títulos que tienes en tu biblioteca:'
      : 'Hay noticias nuevas sobre títulos que tienes en tu biblioteca:';

  return `
<!DOCTYPE html>
<html lang="es">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Noticias de tu biblioteca</title>
</head>

<body
    style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #0a0912;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #0a0912; padding: 40px 0;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0"
                    style="max-width: 600px; background-color: #110f1a; border: 1px solid #2a2140; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(148, 110, 217, 0.15);">
                    <!-- Header -->
                    <tr>
                        <td
                            style="background: linear-gradient(rgba(10, 9, 16, 0.7), rgba(10, 9, 16, 0.7)), url('${FONDO}'); background-size: cover; background-position: center; padding: 60px 40px; text-align: center;">
                            <img src="${LOGO}" alt="ANILEZ" width="200"
                                style="display: inline-block; max-width: 200px; height: auto;">
                        </td>
                    </tr>

                    <!-- Contenido -->
                    <tr>
                        <td style="padding: 40px 30px 24px;">
                            <h2
                                style="margin: 0 0 20px; color: #f4f2fa; font-family: 'Oxanium', sans-serif; font-size: 22px; font-weight: 700;">
                                Noticias de tu biblioteca</h2>

                            <p style="margin: 0 0 12px; color: #b9b3cc; font-size: 16px; line-height: 1.6;">
                                ¡Hola ${escaparHtml(d.nombre)}!
                            </p>

                            <p style="margin: 0 0 24px; color: #b9b3cc; font-size: 16px; line-height: 1.6;">
                                ${intro}
                            </p>

                            <table width="100%" cellpadding="0" cellspacing="0">
                                ${d.noticias.map((n) => tarjetaNoticia(n, d.frontendUrl)).join('')}
                            </table>

                            ${d.restantes > 0 ? `<p style="margin: 4px 0 0; color: #8a83a3; font-size: 14px; text-align: center;">Y ${d.restantes} ${d.restantes === 1 ? 'noticia más' : 'noticias más'} en el panel.</p>` : ''}

                            <!-- Botón CTA -->
                            <table width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                    <td align="center" style="padding: 24px 0 8px;">
                                        <a href="${frontend}/panel/noticias?filtro=biblioteca"
                                            style="display: inline-block; background-color: #946ed9; color: #ffffff; text-decoration: none; padding: 16px 40px; border-radius: 8px; font-family: 'Oxanium', sans-serif; font-size: 16px; font-weight: 700; box-shadow: 0 4px 14px rgba(148, 110, 217, 0.4);">
                                            Ver todas las noticias
                                        </a>
                                    </td>
                                </tr>
                            </table>

                            <p style="margin: 20px 0 0; color: #6f6886; font-size: 12px; line-height: 1.5; text-align: center;">
                                Noticias de MyAnimeList, en inglés.
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td
                            style="background-color: #0d0c15; padding: 30px; text-align: center; border-top: 1px solid #2a2140;">
                            <p style="margin: 0 0 15px; color: #6f6886; font-size: 13px; line-height: 1.6;">
                                Recibes este correo porque tienes activado el resumen ${d.frecuencia} de noticias de tu biblioteca.<br>
                                <a href="${frontend}/panel/configuracion" style="color: #946ed9; text-decoration: none;">Cambiar la frecuencia</a>
                                &nbsp;·&nbsp;
                                <a href="${escaparHtml(d.bajaUrl)}" style="color: #946ed9; text-decoration: none;">Darme de baja</a>
                            </p>
                            <p style="margin: 20px 0 0; color: #57506b; font-size: 12px;">
                                © ${new Date().getFullYear()} ANILEZ. Todos los derechos reservados.<br>
                                <a href="${frontend}" style="color: #946ed9; text-decoration: none;">
                                    Visita nuestro sitio web
                                </a>
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>

</html>`;
}
