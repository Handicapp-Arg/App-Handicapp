import { useCallback, useEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';

/** Cuánto tiempo después de abrir la hoja se sigue corrigiendo el desplazamiento. */
const VENTANA_MS = 1200;

/**
 * Props para el ScrollView de una hoja de carga (formSheet).
 *
 * En el iPhone, la hoja que abre el "+" sube mientras la barra nativa vuelve a
 * la pestaña anterior (`app/(tabs)/nuevo.tsx`). En ese cambio iOS deja el
 * ScrollView desplazado unos 60 pt, sin que nadie lo haya tocado: la lista
 * arranca corrida hacia arriba y queda debajo del encabezado (Cancelar / ✓).
 * Mientras la persona no empiece a deslizar, cada cambio de tamaño en el primer
 * segundo devuelve la lista al principio.
 */
export function useScrollHoja() {
  const ref = useRef<ScrollView>(null);
  const tocado = useRef(false);
  const abierta = useRef(Date.now());

  const alPrincipio = useCallback(() => {
    if (tocado.current || Date.now() - abierta.current > VENTANA_MS) return;
    ref.current?.scrollTo({ y: 0, animated: false });
  }, []);

  useEffect(() => {
    const timers = [0, 150, 400, 800].map((ms) => setTimeout(alPrincipio, ms));
    return () => timers.forEach(clearTimeout);
  }, [alPrincipio]);

  return {
    ref,
    contentInsetAdjustmentBehavior: 'never' as const,
    onLayout: alPrincipio,
    onContentSizeChange: alPrincipio,
    onScrollBeginDrag: () => { tocado.current = true; },
  };
}
