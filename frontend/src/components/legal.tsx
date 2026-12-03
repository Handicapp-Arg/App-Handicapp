import { PaginaPublica } from '@/components/pagina-publica';
import { GroupedList, ListRow } from '@/components/nativo/list';

/**
 * Esqueleto común de las páginas legales públicas (/terminos, /privacidad).
 * Sin login: fondo agrupado, marca con el ícono de la app, cada sección en
 * una tarjeta de superficie. El modo oscuro sale de los tokens.
 */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <PaginaPublica ancho="max-w-3xl" className="space-y-4">
      <div className="px-1 pb-2 pt-4">
        <h1 className="large-title">{title}</h1>
        <p className="mt-1 text-[15px] leading-5 text-label-2">Actualizado el {updated}</p>
      </div>

      {children}

      <GroupedList className="pt-4">
        <ListRow href="/terminos" title="Términos y condiciones" />
        <ListRow href="/privacidad" title="Política de privacidad" />
        <ListRow href="/login" title="Ingresar" tint />
      </GroupedList>
    </PaginaPublica>
  );
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[26px] bg-surface p-5">
      <h2 className="text-[17px] font-semibold leading-[22px] text-label">{title}</h2>
      <div className="mt-2 space-y-2.5 text-[15px] leading-[22px] text-label-2 [&_strong]:font-semibold [&_strong]:text-label">
        {children}
      </div>
    </section>
  );
}

/** Dato todavía no definido: bien visible para encontrarlo y completarlo. */
export function Pendiente({ children }: { children: React.ReactNode }) {
  return (
    <mark className="rounded bg-[var(--sys-orange)]/20 px-1 font-semibold text-sys-orange-text">
      {children}
    </mark>
  );
}

export const legalLink = 'font-medium text-tint underline-offset-2 hover:underline';
