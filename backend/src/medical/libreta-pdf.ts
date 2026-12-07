import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';
import type { Horse } from '../horses/horse.entity';
import type { User } from '../auth/user.entity';
import type { HealthStatus } from './health-status';

/**
 * Armado de los PDF de la libreta (historial y certificado): cabecera,
 * identificación del caballo, filas y paginado. Antes cada PDF dibujaba todo a
 * mano y cortaba en la primera página: lo que no entraba se perdía sin aviso.
 */

const A4: [number, number] = [595, 842];
const MARGEN = 40;
const PIE = 56;

const OSCURO = rgb(0.06, 0.12, 0.24);
const GRIS = rgb(0.42, 0.45, 0.5);
const LINEA = rgb(0.9, 0.9, 0.9);
const FONDO = rgb(0.95, 0.97, 1);
const BLANCO = rgb(1, 1, 1);

const COLOR_ESTADO: Record<HealthStatus, ReturnType<typeof rgb>> = {
  verde: rgb(0.05, 0.5, 0.24),
  amarillo: rgb(0.72, 0.45, 0.05),
  rojo: rgb(0.72, 0.11, 0.11),
  sin_datos: GRIS,
};
const ETIQUETA_ESTADO: Record<HealthStatus, string> = {
  verde: 'Vigente',
  amarillo: 'Por vencer',
  rojo: 'Vencido',
  sin_datos: 'Sin registro',
};

const SEXO: Record<string, string> = {
  macho: 'Macho',
  hembra: 'Hembra',
  castrado: 'Castrado',
};
const ROL: Record<string, string> = {
  veterinario: 'Veterinario',
  propietario: 'Propietario',
  establecimiento: 'Establecimiento',
  encargado: 'Encargado',
  jinete: 'Jinete',
  peon: 'Peón',
  admin: 'Administrador',
};

/**
 * Las fuentes estándar del PDF solo saben WinAnsi: un emoji o un carácter
 * raro en una nota hacía fallar la descarga entera. Se reemplaza por '?'.
 */
export function textoPdf(s: string | number | null | undefined): string {
  return String(s ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…€]/g, '?');
}

export function fechaPdf(
  fecha: string | Date | null | undefined,
  mes: 'short' | 'long' = 'short',
): string {
  if (!fecha) return '—';
  const d =
    typeof fecha === 'string'
      ? new Date(`${fecha.slice(0, 10)}T12:00:00`)
      : fecha;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: mes,
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  });
}

/** "Cargó: Ana Pérez · Veterinario · Mat. 1234". La matrícula, solo si es vet. */
export function quienCargo(
  u: Pick<User, 'name' | 'role' | 'vet_license_number'> | null | undefined,
): string {
  if (!u) return 'Cargó: usuario dado de baja';
  const partes = [`Cargó: ${u.name}`, ROL[u.role] ?? u.role];
  if (u.role === 'veterinario')
    partes.push(
      u.vet_license_number
        ? `Mat. ${u.vet_license_number}`
        : 'Sin matrícula cargada',
    );
  return partes.join(' · ');
}

export class PdfLibreta {
  private page!: PDFPage;
  private y = 0;
  private readonly emitida = new Date();

  private constructor(
    private readonly doc: PDFDocument,
    private readonly bold: PDFFont,
    private readonly regular: PDFFont,
    private readonly subtituloDoc: string,
  ) {}

  static async crear(subtitulo: string): Promise<PdfLibreta> {
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    return new PdfLibreta(doc, bold, regular, subtitulo);
  }

  private get ancho(): number {
    return A4[0];
  }

  /** Página nueva si lo que sigue no entra. */
  private lugar(alto: number): void {
    if (this.y - alto >= PIE) return;
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - MARGEN;
  }

  private texto(
    s: string,
    x: number,
    size: number,
    font: PDFFont,
    color = OSCURO,
    y = this.y,
  ): void {
    this.page.drawText(textoPdf(s), { x, y, size, font, color });
  }

  /** Corta un texto en líneas que entren en `max` puntos. */
  private lineas(
    s: string,
    size: number,
    font: PDFFont,
    max: number,
  ): string[] {
    const palabras = textoPdf(s).split(' ');
    const out: string[] = [];
    let actual = '';
    for (const p of palabras) {
      const prueba = actual ? `${actual} ${p}` : p;
      if (font.widthOfTextAtSize(prueba, size) <= max || !actual)
        actual = prueba;
      else {
        out.push(actual);
        actual = p;
      }
    }
    if (actual) out.push(actual);
    return out;
  }

  cabecera(nombreCaballo: string): void {
    this.page = this.doc.addPage(A4);
    const [w, h] = A4;
    this.page.drawRectangle({
      x: 0,
      y: h - 90,
      width: w,
      height: 90,
      color: OSCURO,
    });
    this.texto('HandicApp', MARGEN, 22, this.bold, BLANCO, h - 38);
    this.texto(
      this.subtituloDoc,
      MARGEN,
      11,
      this.regular,
      rgb(0.7, 0.75, 0.85),
      h - 62,
    );
    const nombre = textoPdf(nombreCaballo);
    const nw = this.bold.widthOfTextAtSize(nombre, 16);
    this.texto(nombre, w - MARGEN - nw, 16, this.bold, BLANCO, h - 42);
    const emitida = `Emitida el ${fechaPdf(this.emitida)}`;
    const ew = this.regular.widthOfTextAtSize(emitida, 9);
    this.texto(
      emitida,
      w - MARGEN - ew,
      9,
      this.regular,
      rgb(0.6, 0.7, 0.9),
      h - 62,
    );
    this.y = h - 116;
  }

  /**
   * Identificación oficial y reseña: microchip, RENSPA (el del caballo o el de
   * su caballeriza, aclarado), dueño y datos del caballo. Si falta el
   * microchip, el aviso de la Res. 831/2026 va debajo del recuadro.
   */
  identificacion(
    horse: Horse,
    renspa: { valor: string; origen: 'caballo' | 'caballeriza' } | null,
    avisoMicrochip?: string | null,
  ): void {
    const filas: [string, string][] = [
      ['Microchip', horse.microchip ?? 'Sin cargar'],
      [
        'RENSPA',
        renspa
          ? `${renspa.valor}${renspa.origen === 'caballeriza' ? ' (caballeriza)' : ''}`
          : 'Sin cargar',
      ],
      ['Propietario', horse.owner?.name ?? '—'],
    ];
    if (horse.establishment?.name)
      filas.push(['Establecimiento', horse.establishment.name]);
    if (horse.breed?.name) filas.push(['Raza', horse.breed.name]);
    if (horse.sex) filas.push(['Sexo', SEXO[horse.sex] ?? horse.sex]);
    if (horse.birth_date)
      filas.push(['Nacimiento', fechaPdf(horse.birth_date)]);
    if (horse.color) filas.push(['Pelaje', horse.color]);
    if (horse.registration_number)
      filas.push(['Registro', horse.registration_number]);
    filas.push(['Fecha de emisión', fechaPdf(this.emitida, 'long')]);

    // Dos columnas.
    const mitad = Math.ceil(filas.length / 2);
    const alto = mitad * 15 + 20;
    this.lugar(alto);
    this.page.drawRectangle({
      x: MARGEN,
      y: this.y - alto + 10,
      width: this.ancho - MARGEN * 2,
      height: alto,
      color: FONDO,
    });
    const yInicio = this.y - 6;
    filas.forEach(([k, v], i) => {
      const col = i < mitad ? 0 : 1;
      const x = MARGEN + 12 + col * ((this.ancho - MARGEN * 2) / 2);
      const y = yInicio - (i % mitad) * 15;
      this.texto(`${k}:`, x, 9, this.regular, GRIS, y);
      this.texto(v, x + 86, 9, this.bold, OSCURO, y);
    });
    this.y -= alto + 8;
    if (avisoMicrochip) {
      this.lugar(14);
      this.texto(`${avisoMicrochip} (Res. SENASA 831/2026).`, MARGEN + 4, 8.5, this.bold, COLOR_ESTADO.amarillo);
      this.y -= 14;
    }
  }

  titulo(s: string): void {
    this.lugar(40);
    this.y -= 8;
    this.texto(s.toUpperCase(), MARGEN, 10, this.bold);
    this.y -= 18;
  }

  subtitulo(s: string): void {
    this.lugar(36);
    this.page.drawRectangle({
      x: MARGEN,
      y: this.y - 4,
      width: this.ancho - MARGEN * 2,
      height: 18,
      color: FONDO,
    });
    this.texto(s.toUpperCase(), MARGEN + 4, 8.5, this.bold, OSCURO, this.y + 2);
    this.y -= 22;
  }

  filaEstado(nombre: string, estado: HealthStatus, vence: string | null): void {
    this.lugar(20);
    this.texto(nombre, MARGEN + 4, 11, this.bold);
    this.texto(
      ETIQUETA_ESTADO[estado],
      230,
      10,
      this.bold,
      COLOR_ESTADO[estado],
    );
    if (vence)
      this.texto(`Vence: ${fechaPdf(vence)}`, 400, 9, this.regular, GRIS);
    this.y -= 14;
  }

  registro(nombre: string, fecha: string, extra: string | null): void {
    this.lugar(30);
    const lineas = this.lineas(nombre, 10, this.bold, 260);
    this.texto(lineas[0], MARGEN + 4, 10, this.bold);
    this.texto(fecha, 320, 9, this.regular, GRIS);
    if (extra) this.texto(extra, 410, 9, this.regular, COLOR_ESTADO.verde);
    this.y -= 13;
    for (const l of lineas.slice(1)) {
      this.lugar(13);
      this.texto(l, MARGEN + 4, 10, this.bold);
      this.y -= 13;
    }
  }

  detalle(s: string): void {
    for (const l of this.lineas(
      s,
      8.5,
      this.regular,
      this.ancho - MARGEN * 2 - 8,
    )) {
      this.lugar(12);
      this.texto(l, MARGEN + 4, 8.5, this.regular, GRIS);
      this.y -= 11;
    }
  }

  separador(): void {
    this.y -= 3;
    this.page.drawLine({
      start: { x: MARGEN + 4, y: this.y },
      end: { x: this.ancho - MARGEN - 4, y: this.y },
      thickness: 0.3,
      color: LINEA,
    });
    this.y -= 10;
  }

  /** Bloque del veterinario que certifica, con su matrícula. */
  firma(v: {
    nombre: string;
    matricula: string | null;
    provincia: string | null;
  }): void {
    this.lugar(96);
    this.y -= 14;
    const alto = 74;
    this.page.drawRectangle({
      x: MARGEN,
      y: this.y - alto + 14,
      width: this.ancho - MARGEN * 2,
      height: alto,
      color: FONDO,
    });
    this.texto('EMITIDO POR', MARGEN + 12, 9, this.bold);
    this.y -= 18;
    this.texto(`Veterinario: ${v.nombre}`, MARGEN + 12, 10, this.bold);
    this.y -= 15;
    this.texto(
      `Matrícula: ${v.matricula ?? '—'}`,
      MARGEN + 12,
      9,
      this.regular,
      GRIS,
    );
    if (v.provincia)
      this.texto(`Provincia: ${v.provincia}`, 300, 9, this.regular, GRIS);
    this.y -= 15;
    this.texto(
      `Fecha de emisión: ${fechaPdf(this.emitida, 'long')}`,
      MARGEN + 12,
      9,
      this.regular,
      GRIS,
    );
    this.y -= 20;
  }

  /** Aclaración y número de página en todas las hojas. */
  pie(aclaracion: string): void {
    const paginas = this.doc.getPages();
    paginas.forEach((p, i) => {
      p.drawText(textoPdf(aclaracion), {
        x: MARGEN,
        y: 36,
        size: 7.5,
        font: this.regular,
        color: GRIS,
        maxWidth: this.ancho - MARGEN * 2,
      });
      const n = `Página ${i + 1} de ${paginas.length}`;
      p.drawText(n, {
        x: this.ancho - MARGEN - this.regular.widthOfTextAtSize(n, 8),
        y: 22,
        size: 8,
        font: this.regular,
        color: rgb(0.7, 0.7, 0.7),
      });
      p.drawText('Generado con HandicApp', {
        x: MARGEN,
        y: 22,
        size: 8,
        font: this.regular,
        color: rgb(0.7, 0.7, 0.7),
      });
    });
  }

  guardar(): Promise<Uint8Array> {
    return this.doc.save();
  }
}
