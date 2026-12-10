import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import type { NavigationState } from '@react-navigation/native';
import { useAuth } from './auth';
import { pestanaInicial } from './pestanas';

/**
 * Regla única de "volver" de la app (la usan `ScreenHeader` y los encabezados
 * propios, como el de la ficha del caballo):
 *
 * - Si hay historial, vuelve a la pantalla anterior (`router.back()`).
 * - Si no lo hay (se abrió por un link o una notificación), va a `destino`
 *   o, si no se indicó, a la pestaña con la que arranca el rol.
 */
export function useVolver(destino?: string) {
  const router = useRouter();
  const { user } = useAuth();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace((destino ?? pestanaInicial(user?.role)) as never);
  }, [router, destino, user?.role]);
}

/** Lo mínimo de un objeto `navigation` que hace falta para decidir. */
type Nav = {
  getState(): NavigationState | undefined;
  getParent(): Nav | undefined;
};

/**
 * ¿Esta pantalla necesita un botón de volver propio?
 *
 * La barra nativa solo dibuja el atrás cuando la pantalla NO es la primera de
 * su pila. Las primeras de una pila quedan sin flecha aunque se haya llegado
 * desde otra pantalla (Eventos, Contratos y Facturación tienen su propia pila
 * encima de las pestañas; o una pantalla abierta por un link sin historial).
 *
 * Las raíces de pestaña (Hoy, Caballos, Agenda, Perfil) no llevan atrás, salvo
 * que la barra de pestañas entera se haya apilado sobre otra pantalla (p. ej.
 * Avisos → turno → Agenda): ahí sí hay adónde volver.
 */
/**
 * ¿La pantalla tiene adónde volver? Sí cuando no es la primera de su pila
 * (ahí la barra nativa pondría su flecha) o cuando `necesitaAtrasPropio`.
 */
export function tieneAtras(navigation: Nav, routeKey: string): boolean {
  const pila = navigation.getState();
  if (pila && pila.routes[0]?.key !== routeKey) return true;
  return necesitaAtrasPropio(navigation, routeKey);
}

export function necesitaAtrasPropio(navigation: Nav, routeKey: string): boolean {
  const pila = navigation.getState();
  if (!pila || pila.routes[0]?.key !== routeKey) return false; // la barra nativa ya lo pone

  const padre = navigation.getParent();
  const pestanas = padre?.getState();
  if (pestanas?.type !== 'tab') return true;
  // Una pantalla interna de la pestaña abierta sin su raíz debajo (p. ej. un
  // turno nuevo abierto desde otra pestaña) también necesita volver.
  if (pila.routes[0].name !== 'index') return true;

  // Raíz de pestaña: solo si este juego de pestañas no es el primero de la pila raíz.
  // Si la pila raíz todavía no tiene registrado el estado de las pestañas (recién
  // montadas), la que se está mostrando es la enfocada.
  const raiz = padre?.getParent()?.getState();
  if (!raiz) return false;
  const i = raiz.routes.findIndex((r) => r.state?.key === pestanas.key);
  return (i === -1 ? raiz.index : i) > 0;
}
