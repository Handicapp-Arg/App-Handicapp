import { useCallback, useRef, useState } from 'react';

/**
 * Estado del "tirar para refrescar" atado SOLO al gesto. Con `isRefetching` de
 * react-query el spinner aparecía cada vez que algo se refrescaba de fondo (al
 * volver a la app, al invalidar después de guardar) y la lista saltaba hacia
 * abajo sin que nadie la tocara.
 */
export function useRefrescoManual(refrescar: () => Promise<unknown> | unknown) {
  const [refrescando, setRefrescando] = useState(false);
  const fn = useRef(refrescar);
  fn.current = refrescar;
  const onRefresh = useCallback(() => {
    setRefrescando(true);
    Promise.resolve()
      .then(() => fn.current())
      .catch(() => undefined)
      .finally(() => setRefrescando(false));
  }, []);
  return { refrescando, onRefresh };
}
