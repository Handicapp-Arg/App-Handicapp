import { redirect } from 'next/navigation';

/** Duplicaba la pestaña "Catálogos" de /permisos: queda una sola entrada. */
export default function CatalogoPage() {
  redirect('/permisos?tab=catalogos');
}
