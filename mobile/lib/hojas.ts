import type { Router } from 'expo-router';

/** Lo mínimo del `navigation` de la hoja que hace falta. */
type NavHoja = {
  addListener(evento: 'transitionEnd', cb: (e: { data?: { closing?: boolean } }) => void): () => void;
};

/**
 * Cierra la hoja de carga y, recién cuando terminó de bajar, abre `destino`
 * (la ficha del caballo recién creado, la revisión de la foto, el potrillo).
 *
 * Abrir la pantalla mientras la hoja todavía se está cerrando desincroniza la
 * pila nativa de iOS: la pantalla aparece, pero después su flecha de atrás no
 * hace nada (iPhone, dic-2026: "creo el caballo, voy a Fotos y no vuelve").
 * Por eso se espera el fin de la animación (`transitionEnd` con `closing`),
 * con un tope por si el evento no llega (web).
 */
export function cerrarHojaYAbrir(navigation: NavHoja, router: Router, destino: string): void {
  let hecho = false;
  let quitar: (() => void) | null = null;
  const abrir = () => {
    if (hecho) return;
    hecho = true;
    quitar?.();
    router.push(destino as never);
  };
  quitar = navigation.addListener('transitionEnd', (e) => {
    if (e.data?.closing) abrir();
  });
  router.back();
  setTimeout(abrir, 900);
}
