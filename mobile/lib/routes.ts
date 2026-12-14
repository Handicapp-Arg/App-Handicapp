import type { Router } from 'expo-router';

/**
 * Catálogo central de rutas estáticas. Mantener acá evita repetir el cast
 * `as never` en cada `router.push` y deja un único punto donde se documenta
 * el árbol de navegación.
 */
export const Routes = {
  /** Entrada: `lib/auth` redirige a la pestaña inicial del rol. */
  tabsHome:            '/',
  tabsCaballos:        '/(tabs)/caballos',
  /** El listado con el filtro "Atención" ya puesto: adonde llevan las filas contadas de Hoy. */
  caballosAtencion:    '/(tabs)/caballos?atencion=1',
  /** El listado filtrado por "Sin cargar": adonde lleva la línea gris de vacunas por cargar de Hoy. */
  caballosSinCargar:   '/(tabs)/caballos?sin_cargar=1',
  tabsEventos:         '/eventos',
  tabsAgenda:          '/(tabs)/agenda',
  /** La Agenda apilada sobre Hoy (con atrás). Para los "Ver agenda" de Hoy. */
  inicioAgenda:        '/(tabs)/inicio/agenda',
  agendaNuevo:         '/(tabs)/agenda/nuevo',
  /** Nuevo turno con el caballo ya elegido (desde la ficha o un aviso). */
  agendaNuevoPara:     (horseId: string) => `/(tabs)/agenda/nuevo?horse_id=${horseId}`,
  agendaEditar:        (id: string) => `/(tabs)/agenda/${id}/editar`,
  tabsFacturacion:     '/facturacion',
  facturacionNueva:    '/facturacion/nueva',
  factura:             (id: string) => `/facturacion/${id}`,
  /** Cobro a varios: la misma factura para varios caballos (o todos). */
  facturacionMasiva:   '/facturacion/masiva',
  /** Las facturas de un propietario (el listado filtrado). */
  facturasDe:          (ownerId: string) => `/facturacion?propietario=${encodeURIComponent(ownerId)}`,
  /**
   * Cuenta corriente. Sin `ownerId`: la propia (propietario) o la lista de
   * propietarios con su saldo (establecimiento/admin). Con `ownerId`: la de ese propietario.
   */
  cuentaCorriente:     (ownerId?: string) =>
    (ownerId ? `/cuenta-corriente?propietario=${encodeURIComponent(ownerId)}` : '/cuenta-corriente'),
  authLogin:           '/(auth)/login',
  authRegistro:        '/(auth)/registro',
  organizacion:        '/organizacion',
  unirme:              '/unirme',
  contratos:           '/contratos',
  contratoNuevo:       '/contratos/nuevo',
  contrato:            (id: string) => `/contratos/${id}`,
  contratoFirmar:      (id: string) => `/contratos/${id}/firmar`,
  notificaciones:      '/notificaciones',
  notificacionesConfig: '/notificaciones-config',
  notificacionesConfigRol: (rol: string) => `/notificaciones-config/${rol}`,
  /** Pestaña Perfil: adonde vuelven las pantallas que antes colgaban del menú "Más". */
  perfil:              '/(tabs)/perfil',
  /** @deprecated El menú "Más" ya no existe: usar `Routes.perfil`. Apunta a Perfil para no romper enlaces viejos. */
  mas:                 '/(tabs)/perfil',
  miPlan:              '/mi-plan',
  reportes:            '/reportes',
  invitacion:          (token: string) => `/invitacion/${token}`,
  caballo:             (id: string) => `/(tabs)/caballos/${id}`,
  caballoEditar:       (id: string) => `/(tabs)/caballos/${id}/editar`,
  caballoSanidad:      (id: string) => `/(tabs)/caballos/${id}/sanidad`,
  caballoSanidadNuevo: (id: string) => `/(tabs)/caballos/${id}/sanidad-nuevo`,
  /** Libreta por foto: leer y revisar antes de guardar (docs/IA-LIBRETA-FOTO.md). */
  caballoSanidadFoto:  (id: string) => `/(tabs)/caballos/${id}/sanidad-foto`,
  perfilEditar:        '/(tabs)/perfil/editar',
  perfilContrasena:    '/(tabs)/perfil/contrasena',
  supervision:         '/supervision',
  /** Reproducción (haras): plantel, ficha reproductiva y altas (docs/HARAS.md). */
  reproduccion:        '/reproduccion',
  reproduccionAgregar: '/reproduccion/agregar',
  reproduccionCaballo: (horseId: string) => `/reproduccion/${horseId}`,
  /** La ficha reproductiva dentro de la ficha del caballo (pila de Caballos). */
  caballoReproduccion: (horseId: string) => `/(tabs)/caballos/${horseId}/reproduccion`,
  servicioNuevo:       (mareId?: string) => (mareId ? `/servicio-nuevo?mare_id=${mareId}` : '/servicio-nuevo'),
  controlNuevo:        (servicioId?: string) => (servicioId ? `/control-nuevo?servicio_id=${servicioId}` : '/control-nuevo'),
  partoNuevo:          (servicioId?: string) => (servicioId ? `/parto-nuevo?servicio_id=${servicioId}` : '/parto-nuevo'),
  escanear:            '/escanear',
} as const;

/**
 * Doble toque: dos `push` del MISMO destino separados por menos de esto son un
 * solo gesto (el dedo rebotó, o la pantalla tardó en responder y se tocó de
 * nuevo). Sin esto se apilaban dos copias de la ficha y "atrás" mostraba lo
 * mismo: parecía que no volvía.
 */
const VENTANA_DOBLE_TOQUE_MS = 700;
let ultimoDestino = '';
let ultimoPush = 0;

/** Destino de un `push`: una ruta o `{ pathname, params }`. */
export type Destino = string | { pathname: string; params?: Record<string, string | number | undefined> };

function esRepetido(destino: Destino): boolean {
  const clave = typeof destino === 'string' ? destino : JSON.stringify(destino);
  const ahora = Date.now();
  const repetido = clave === ultimoDestino && ahora - ultimoPush < VENTANA_DOBLE_TOQUE_MS;
  ultimoDestino = clave;
  ultimoPush = ahora;
  return repetido;
}

/** Wrappers tipados para no esparcir `as never` por la app. */
export const nav = {
  /** Apila la pantalla. Ignora el segundo toque seguido al mismo destino. */
  push:    (r: Router, path: Destino) => { if (!esRepetido(path)) r.push(path as never); },
  /**
   * Como `push`, pero si esa pantalla ya es la de arriba no apila otra copia.
   * Para la campana: un toque doble abría Avisos dos veces y "atrás" volvía a
   * mostrar Avisos (parecía que no volvía).
   */
  abrir:   (r: Router, path: string) => r.navigate(path as never),
  replace: (r: Router, path: string) => r.replace(path as never),
};
