import { redirect } from 'next/navigation';

/** Duplicaba la pestaña "Notificaciones" de /permisos: queda una sola entrada. */
export default function NotificacionesConfigPage() {
  redirect('/permisos?tab=notificaciones');
}
