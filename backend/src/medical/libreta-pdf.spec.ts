import { PDFDocument } from 'pdf-lib';
import { PdfLibreta, quienCargo, textoPdf } from './libreta-pdf';
import type { Horse } from '../horses/horse.entity';

describe('PDF de la libreta', () => {
  it('pagina cuando no entra y no se rompe con caracteres fuera de WinAnsi', async () => {
    const doc = await PdfLibreta.crear('Libreta sanitaria');
    doc.cabecera('Malbec');
    doc.identificacion(
      {
        name: 'Malbec',
        microchip: '032001234567890',
        renspa: null,
        sex: 'macho',
        owner: { name: 'Ana Pérez' },
        establishment: null,
        breed: { name: 'SPC' },
      } as unknown as Horse,
      { valor: '06.882.0.00395/00', origen: 'caballeriza' },
      'Sin microchip: desde el 1/3/2027 es obligatorio para trasladarlo',
    );
    doc.titulo('Registros vigentes');
    for (let i = 0; i < 80; i++) {
      doc.registro(`Vacuna ${i} 🐴`, '01 nov 2026', 'Próxima: 30 ene 2027');
      doc.detalle(
        quienCargo({
          name: 'Dra. Gómez',
          role: 'veterinario',
          vet_license_number: 'MP 1234',
        }),
      );
      doc.separador();
    }
    doc.pie('Registro de apoyo.');
    const bytes = await doc.guardar();
    const leido = await PDFDocument.load(bytes);
    expect(leido.getPageCount()).toBeGreaterThan(1);
  });

  it('la matrícula aparece solo para veterinarios', () => {
    expect(
      quienCargo({
        name: 'Dra. Gómez',
        role: 'veterinario',
        vet_license_number: 'MP 1234',
      }),
    ).toBe('Cargó: Dra. Gómez · Veterinario · Mat. MP 1234');
    expect(
      quienCargo({
        name: 'Juan',
        role: 'propietario',
        vet_license_number: null,
      }),
    ).toBe('Cargó: Juan · Propietario');
    expect(textoPdf('ok 🐴')).toBe('ok ??');
  });
});
