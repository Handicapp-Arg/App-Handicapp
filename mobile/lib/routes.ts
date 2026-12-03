import type { Router } from 'expo-router';

/**
 * Catálogo central de rutas estáticas. Mantener acá evita repetir el cast
 * `as never` en cada `router.push` y deja un único punto donde se documenta
 * el árbol de navegación.
 */
export const Routes = {
  /** Entrada: `lib/auth` redirige a la pestaña inicial del rol. */
  tabsHome:            '/',
  tabsInicio:          '/(tabs)/inicio',
  tabsCaballos:        '/(tabs)/caballos',
  /** El listado con el filtro "Atención" ya puesto: adonde llevan las filas contadas de Hoy. */
  caballosAtencion:    '/(tabs)/caballos?atencion=1',
  /** El listado filtrado por "Sin cargar": adonde lleva la línea gris de vacunas por cargar de Hoy. */
  caballosSinCargar:   '/(tabs)/caballos?sin_cargar=1',
  tabsEventos:         '/eventos',
  eventoNuevo:         '/nuevo-evento',
  evento:              (id: string) => `/eventos/${id}`,
  tabsAgenda:          '/(tabs)/agenda',
  agendaNuevo:         '/(tabs)/agenda/nuevo',
  agendaEditar:        (id: string) => `/(tabs)/agenda/${id}/editar`,
  tabsFacturacion:     '/facturacion',
  facturacionNueva:    '/facturacion/nueva',
  factura:             (id: string) => `/facturacion/${id}`,
  tabsPerfil:          '/(tabs)/perfil',
  legal:               (doc: 'terminos' | 'privacidad') => `/legal?doc=${doc}`,
  authLogin:           '/(auth)/login',
  authRegistro:        '/(auth)/registro',
  organizacion:        '/organizacion',
  unirme:              '/unirme',
  directorio:          '/directorio',
  contratos:           '/contratos',
  contratoNuevo:       '/contratos/nuevo',
  contrato:            (id: string) => `/contratos/${id}`,
  contratoFirmar:      (id: string) => `/contratos/${id}/firmar`,
  solicitudes:         '/solicitudes',
  notificaciones:      '/notificaciones',
  notificacionesConfig: '/notificaciones-config',
  notificacionesConfigRol: (rol: string) => `/notificaciones-config/${rol}`,
  superadmin:          '/superadmin',
  /**
   * Muro, remates, directorio, solicitudes y padrón están "próximamente"
   * (`lib/features.ts`): sus rutas existen, pero apagadas muestran
   * `Proximamente`. Nadie debe navegar acá sin preguntar `featureActiva`.
   */
  muro:                '/muro',
  muroNuevo:           '/muro/nuevo',
  mas:                 '/mas',
  miPlan:              '/mi-plan',
  reportes:            '/reportes',
  remates:             '/remates',
  remateCrear:         '/remates/crear',
  remate:              (id: string) => `/remates/${id}`,
  invitacion:          (token: string) => `/invitacion/${token}`,
  caballo:             (id: string) => `/(tabs)/caballos/${id}`,
  caballoNuevo:        '/(tabs)/caballos/nuevo',
  caballoEditar:       (id: string) => `/(tabs)/caballos/${id}/editar`,
  caballoSanidad:      (id: string) => `/(tabs)/caballos/${id}/sanidad`,
  caballoSanidadNuevo: (id: string) => `/(tabs)/caballos/${id}/sanidad-nuevo`,
  caballoEventoNuevo:  (id: string) => `/(tabs)/caballos/${id}/evento-nuevo`,
  perfilEditar:        '/(tabs)/perfil/editar',
  perfilContrasena:    '/(tabs)/perfil/contrasena',
  vincularPadron:      (id: string) => `/(tabs)/caballos/${id}/vincular-padron`,
  padron:              '/padron',
  padronRegistro:      (id: string) => `/padron/${id}`,
  supervision:         '/supervision',
  escanear:            '/escanear',
} as const;

/** Wrappers tipados para no esparcir `as never` por la app. */
export const nav = {
  push:    (r: Router, path: string) => r.push(path as never),
  replace: (r: Router, path: string) => r.replace(path as never),
};
