import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { imagenesYPdf, soloImagenes } from './archivos';

function probar(filtro: typeof soloImagenes, mimetype: string) {
  const cb = jest.fn();
  filtro({} as Request, { mimetype } as Express.Multer.File, cb);
  return cb.mock.calls[0] as [Error | null, boolean];
}

describe('filtros de subida', () => {
  it('soloImagenes acepta fotos del celular', () => {
    for (const m of ['image/jpeg', 'image/png', 'image/webp', 'image/heic']) {
      expect(probar(soloImagenes, m)).toEqual([null, true]);
    }
  });

  it('soloImagenes rechaza SVG, HTML y PDF', () => {
    for (const m of [
      'image/svg+xml',
      'text/html',
      'application/pdf',
      'application/x-msdownload',
    ]) {
      const [err, ok] = probar(soloImagenes, m);
      expect(ok).toBe(false);
      expect(err).toBeInstanceOf(BadRequestException);
    }
  });

  it('imagenesYPdf acepta PDF y rechaza lo demás', () => {
    expect(probar(imagenesYPdf, 'application/pdf')).toEqual([null, true]);
    expect(probar(imagenesYPdf, 'text/html')[1]).toBe(false);
  });
});
