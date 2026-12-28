import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

// Vercel limita el body de una función a ~4.5 MB, así que 4 MB es el máximo útil.
export const TAMANO_MAXIMO_IMAGEN = 4 * 1024 * 1024;

// Opciones para FileInterceptor: multer corta la subida antes de cargarla entera en memoria.
export const OPCIONES_SUBIDA_IMAGEN = {
  limits: { fileSize: TAMANO_MAXIMO_IMAGEN, files: 1 },
};

export interface ArchivoSubido {
  buffer: Buffer;
  size: number;
  mimetype: string;
  originalname: string;
}

export interface ImagenValidada {
  buffer: Buffer;
  extension: 'jpg' | 'png' | 'webp' | 'gif';
  contentType: string;
}

/**
 * Valida una imagen subida por el usuario mirando sus bytes reales (magic numbers),
 * no el nombre ni el mimetype que manda el cliente. La extensión se deriva del contenido.
 */
export function validarImagen(archivo: ArchivoSubido | undefined): ImagenValidada {
  if (!archivo?.buffer?.length) {
    throw new BadRequestException('Debes adjuntar una imagen en el campo "archivo"');
  }
  if (archivo.size > TAMANO_MAXIMO_IMAGEN || archivo.buffer.length > TAMANO_MAXIMO_IMAGEN) {
    throw new PayloadTooLargeException('La imagen no puede superar los 4 MB');
  }

  const b = archivo.buffer;
  const empiezaCon = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);

  if (empiezaCon(0xff, 0xd8, 0xff)) {
    return { buffer: b, extension: 'jpg', contentType: 'image/jpeg' };
  }
  if (empiezaCon(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return { buffer: b, extension: 'png', contentType: 'image/png' };
  }
  if (b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    return { buffer: b, extension: 'webp', contentType: 'image/webp' };
  }
  if (b.toString('ascii', 0, 6) === 'GIF87a' || b.toString('ascii', 0, 6) === 'GIF89a') {
    return { buffer: b, extension: 'gif', contentType: 'image/gif' };
  }

  throw new BadRequestException('Formato no permitido. Usa JPG, PNG, WEBP o GIF');
}
