import { useCallback, useEffect, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/**
 * Lista larga dentro de un `ScrollView` (grupos por mes dibujados como
 * tarjetas, que no se pueden pasar a `FlatList` sin rehacer el diseño).
 *
 * Montar las 300 filas de un historial de una vez deja la pantalla tildada al
 * entrar y en cada cambio de filtro. Con esto se dibujan las primeras `paso`
 * y el resto se va sumando a medida que se scrollea cerca del final: lo que
 * se ve es lo mismo, pero la entrada cuesta 30 filas y no 300.
 *
 * `clave` reinicia la cuenta (cambio de filtro o de vista).
 */
export function useListaProgresiva(total: number, clave: string | number = '', paso = 30) {
  const [limite, setLimite] = useState(paso);
  useEffect(() => { setLimite(paso); }, [clave, paso]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    if (contentOffset.y + layoutMeasurement.height > contentSize.height - 1200) {
      setLimite((l) => (l < total ? l + paso : l));
    }
  }, [total, paso]);

  return { limite, completa: limite >= total, onScroll };
}

/**
 * Recorta una lista de grupos a las primeras `limite` filas en total. El grupo
 * que queda por la mitad conserva sus primeras filas.
 */
export function recortarGrupos<G>(
  grupos: G[],
  limite: number,
  filasDe: (g: G) => number,
  cortar: (g: G, n: number) => G,
): G[] {
  const salida: G[] = [];
  let quedan = limite;
  for (const g of grupos) {
    if (quedan <= 0) break;
    const n = filasDe(g);
    salida.push(n <= quedan ? g : cortar(g, quedan));
    quedan -= n;
  }
  return salida;
}
