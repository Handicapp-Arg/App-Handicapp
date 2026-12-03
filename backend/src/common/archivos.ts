import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';

/**
 * Filtros de subida para multer. El tipo que manda el cliente se puede
 * falsear, pero alcanza para que nadie suba ejecutables, HTML o SVG (que
 * Cloudinary sirve tal cual y un navegador ejecuta) a carpetas de imágenes.
 * Cloudinary vuelve a validar el contenido real al procesar las imágenes.
 */
const IMAGENES = /^image\/(jpeg|jpg|png|webp|heic|heif|gif)$/i;
const PDF = /^application\/pdf$/i;

type Callback = (error: Error | null, acceptFile: boolean) => void;

function filtro(permitido: (mime: string) => boolean, mensaje: string) {
  return (_req: Request, file: Express.Multer.File, cb: Callback) => {
    if (permitido(file.mimetype ?? '')) return cb(null, true);
    cb(new BadRequestException(mensaje), false);
  };
}

export const esImagen = (mime: string) => IMAGENES.test(mime);
export const esImagenOPdf = (mime: string) =>
  IMAGENES.test(mime) || PDF.test(mime);

export const soloImagenes = filtro(
  esImagen,
  'Solo se aceptan imágenes (JPG, PNG, WEBP o HEIC)',
);
export const imagenesYPdf = filtro(
  esImagenOPdf,
  'Solo se aceptan imágenes o PDF',
);
