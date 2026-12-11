/**
 * Puente entre el escáner y la lista del peón: el escáner encuentra el caballo
 * (por QR o por número), deja pedido "abrí la carga de este" y vuelve atrás;
 * la lista del peón lo lee y abre la carga rápida de ese caballo.
 *
 * Es un valor en memoria con avisos, no navegación: así el escáner no apila
 * otra pantalla ni otra barra de pestañas encima.
 */
import { useEffect } from 'react';

let pendiente: string | null = null;
const oyentes = new Set<() => void>();

/** Pide abrir la carga rápida de un caballo. */
export function pedirCarga(horseId: string) {
  pendiente = horseId;
  oyentes.forEach((f) => f());
}

/** Llama a `abrir` con el caballo pedido (una sola vez por pedido). */
export function useCargaPedida(abrir: (horseId: string) => void) {
  useEffect(() => {
    const leer = () => {
      if (!pendiente) return;
      const id = pendiente;
      pendiente = null;
      abrir(id);
    };
    leer();
    oyentes.add(leer);
    return () => { oyentes.delete(leer); };
  }, [abrir]);
}
