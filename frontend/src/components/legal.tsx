import Link from 'next/link';

/**
 * Esqueleto común de las páginas legales públicas (/terminos, /privacidad).
 * Sin login, legibles en claro y oscuro (solo tokens/grises del theme).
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
    <main className="mx-auto w-full max-w-3xl px-5 py-12 text-gray-700">
      <Link href="/" className="text-sm font-semibold text-gray-900 hover:underline">HandicApp</Link>
      <h1 className="mt-6 text-2xl font-bold tracking-tight text-gray-900">{title}</h1>
      <p className="mt-1 text-sm text-gray-500">Última actualización: {updated}</p>

      {children}

      <nav className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-t border-gray-200 pt-6 text-sm text-gray-500">
        <Link href="/terminos" className="hover:text-gray-900 hover:underline">Términos y condiciones</Link>
        <Link href="/privacidad" className="hover:text-gray-900 hover:underline">Política de privacidad</Link>
        <Link href="/login" className="hover:text-gray-900 hover:underline">Ingresar</Link>
      </nav>
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <div className="mt-2 space-y-2 text-[15px] leading-relaxed">{children}</div>
    </section>
  );
}

/** Dato todavía no definido: bien visible para encontrarlo y completarlo. */
export function Pendiente({ children }: { children: React.ReactNode }) {
  return (
    <mark className="rounded bg-amber-100 px-1 font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
      {children}
    </mark>
  );
}

export const legalLink = 'font-medium text-gray-900 underline underline-offset-2 hover:text-gray-600';
