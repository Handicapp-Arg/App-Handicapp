import Link from 'next/link';
import { AppIcon } from '@/components/nativo/app-icon';

/**
 * Ruta que no existe (un link viejo a una sección que ya no está, como muro,
 * remates, directorio o el padrón): en español y con salida al inicio, que la
 * raíz resuelve según la sesión y el rol. En el móvil, `+not-found` hace lo mismo.
 */
export default function NoEncontrado() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-grouped px-6 text-center">
      <AppIcon size={64} />
      <div>
        <h1 className="title-2">Esta página no existe</h1>
        <p className="footnote mt-1">Puede que el link sea viejo o que la sección ya no esté.</p>
      </div>
      <Link href="/" className="btn-primary">Ir al inicio</Link>
    </main>
  );
}
