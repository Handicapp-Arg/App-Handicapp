import type { ComponentType } from 'react';
import {
  Newspaper, BookOpen, GitBranch, CalendarClock, Gavel, FileText,
  Receipt, MapPin, Building2, Inbox, Library, CreditCard, BarChart3,
  ClipboardList, Bell,
} from 'lucide-react';
import {
  IconCaballo, IconHoy, IconAgenda, IconPerfil, IconPanel, IconOrganizaciones, IconPlanes, IconPermisos,
} from '@/components/nativo/icons';
import { isFeatureEnabled, type Feature } from './features';

/**
 * Navegación de la web: ÚNICA fuente de verdad.
 *
 * Sidebar, drawer móvil (navbar), bottom-nav y paleta de comandos consumen
 * este módulo. Para agregar/sacar una sección o cambiar quién la ve, se toca
 * solo acá.
 *
 * Familias de entrada (docs/adr/0001): la familia de gestión (propietario,
 * establecimiento, veterinario, encargado, admin) entra a Hoy (/panel); el
 * modo de campo (jinete, peón) solo ve Caballos y Agenda.
 */

export type Rol = 'admin' | 'propietario' | 'establecimiento' | 'veterinario' | 'encargado' | 'jinete' | 'peon';

export type NavIcon = ComponentType<{ size?: number; className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;

export type NavSeccion = 'principal' | 'gestion' | 'admin';

export interface NavItem {
  key: string;
  href: string;
  label: string;
  icon: NavIcon;
  roles: readonly Rol[];
  seccion: NavSeccion;
  /** Ruta que marca el ítem como activo, si difiere del href (p. ej. por query string). */
  match?: string;
  /** Sección apagable por flag (src/lib/features.ts). */
  feature?: Feature;
  /** Solo aparece si el plan del usuario incluye esta feature. */
  planFeature?: string;
  /** Aparece como tab en la barra inferior (pantallas angostas). */
  tab?: boolean;
  /** Texto corto de la pestaña, si difiere del label. */
  tabLabel?: string;
  /** false = no va en sidebar/drawer (p. ej. Perfil, que ya está en el menú de usuario). */
  enMenu?: boolean;
  /** Atajo de teclado tipo "g h". */
  atajo?: string;
  keywords?: string[];
}

const GESTION: readonly Rol[] = ['propietario', 'establecimiento', 'veterinario', 'encargado', 'admin'];
const TODOS: readonly Rol[] = [...GESTION, 'jinete', 'peon'];

export const NAV_SECCION_LABEL: Record<NavSeccion, string> = {
  principal: 'Principal',
  gestion: 'Gestión',
  admin: 'Administración',
};

export const NAV_ITEMS: readonly NavItem[] = [
  /* ─── Principal ─── */
  { key: 'hoy', href: '/panel', label: 'Hoy', icon: IconHoy, roles: GESTION, seccion: 'principal', tab: true, atajo: 'g h', keywords: ['inicio', 'panel'] },
  { key: 'caballos', href: '/caballos', label: 'Caballos', icon: IconCaballo, roles: TODOS, seccion: 'principal', tab: true, atajo: 'g c' },
  { key: 'agenda', href: '/agenda', label: 'Agenda', icon: IconAgenda, roles: TODOS, seccion: 'principal', tab: true, atajo: 'g a', keywords: ['turnos'] },
  { key: 'supervision', href: '/supervision', label: 'Supervisión', icon: ClipboardList, roles: ['establecimiento', 'encargado'], seccion: 'principal' },
  { key: 'eventos', href: '/eventos', label: 'Eventos', icon: CalendarClock, roles: GESTION, seccion: 'principal', atajo: 'g e' },
  { key: 'avisos', href: '/notificaciones', label: 'Avisos', icon: Bell, roles: GESTION, seccion: 'principal', atajo: 'g n', keywords: ['notificaciones'] },
  // Apagadas en v1 (Próximamente):
  { key: 'muro', href: '/muro', label: 'Muro', icon: Newspaper, roles: GESTION, seccion: 'principal', feature: 'muro' },
  { key: 'padron', href: '/padron', label: 'Padrón', icon: BookOpen, roles: ['propietario', 'establecimiento'], seccion: 'principal', feature: 'padron' },
  { key: 'arbol', href: '/arbol', label: 'Árbol', icon: GitBranch, roles: ['propietario', 'establecimiento'], seccion: 'principal', feature: 'arbol' },
  { key: 'remates', href: '/remates', label: 'Remates', icon: Gavel, roles: ['propietario', 'establecimiento', 'admin'], seccion: 'principal', feature: 'remates' },

  /* ─── Gestión ─── */
  { key: 'facturacion', href: '/facturacion', label: 'Facturación', icon: Receipt, roles: ['propietario', 'establecimiento', 'admin'], seccion: 'gestion', atajo: 'g f' },
  { key: 'contratos', href: '/contratos', label: 'Contratos', icon: FileText, roles: ['propietario', 'establecimiento', 'admin'], seccion: 'gestion' },
  { key: 'caballeriza', href: '/organizacion', label: 'Caballeriza', icon: Building2, roles: ['establecimiento'], seccion: 'gestion', atajo: 'g o', keywords: ['organizacion', 'equipo'] },
  { key: 'reportes', href: '/reportes', label: 'Reportes', icon: BarChart3, roles: ['propietario', 'establecimiento'], seccion: 'gestion', planFeature: 'reportes' },
  { key: 'mi-plan', href: '/perfil?tab=plan', match: '/perfil', label: 'Mi plan', icon: CreditCard, roles: ['propietario', 'establecimiento', 'veterinario', 'admin'], seccion: 'gestion', keywords: ['plan', 'suscripcion'] },
  { key: 'solicitudes', href: '/solicitudes', label: 'Solicitudes', icon: Inbox, roles: ['establecimiento'], seccion: 'gestion', feature: 'solicitudes' },
  { key: 'directorio', href: '/directorio', label: 'Directorio', icon: MapPin, roles: ['propietario'], seccion: 'gestion', feature: 'directorio' },

  /* ─── Administración (solo admin, web) ─── */
  { key: 'superadmin', href: '/superadmin/panel', label: 'Superadmin', tabLabel: 'Panel', icon: IconPanel, roles: ['admin'], seccion: 'admin', tab: true, keywords: ['metricas', 'usuarios'] },
  { key: 'organizaciones', href: '/superadmin', label: 'Organizaciones', icon: IconOrganizaciones, roles: ['admin'], seccion: 'admin', tab: true },
  { key: 'planes', href: '/superadmin/planes', label: 'Planes', icon: IconPlanes, roles: ['admin'], seccion: 'admin', tab: true },
  { key: 'permisos', href: '/permisos', label: 'Permisos', icon: IconPermisos, roles: ['admin'], seccion: 'admin', tab: true, keywords: ['roles'] },
  { key: 'catalogo', href: '/permisos?tab=catalogos', match: '/permisos', label: 'Catálogo', icon: Library, roles: ['admin'], seccion: 'admin', keywords: ['razas', 'actividades'] },

  /* ─── Cuenta (solo tab/paleta) ─── */
  { key: 'perfil', href: '/perfil', label: 'Perfil', icon: IconPerfil, roles: TODOS, seccion: 'gestion', tab: true, enMenu: false },
];

export interface NavOpciones {
  /** Features del plan del usuario (de /plans/status), para ítems con planFeature. */
  planFeatures?: readonly string[];
}

/** Ítems que el rol puede ver (respeta flags de features y del plan). */
export function itemsParaRol(role: string | undefined, opts: NavOpciones = {}): NavItem[] {
  if (!role) return [];
  return NAV_ITEMS.filter((i) =>
    (i.roles as readonly string[]).includes(role)
    && (!i.feature || isFeatureEnabled(i.feature))
    && (!i.planFeature || (opts.planFeatures ?? []).includes(i.planFeature)),
  );
}

/** Ítems de sidebar/drawer agrupados por sección, en orden. */
export function seccionesParaRol(role: string | undefined, opts: NavOpciones = {}) {
  const items = itemsParaRol(role, opts).filter((i) => i.enMenu !== false);
  return (Object.keys(NAV_SECCION_LABEL) as NavSeccion[])
    .map((s) => ({ key: s, label: NAV_SECCION_LABEL[s], items: items.filter((i) => i.seccion === s) }))
    .filter((s) => s.items.length > 0);
}

/**
 * Tabs de la barra inferior (pantallas angostas), como en el iPhone:
 * - gestión (propietario, establecimiento, encargado, veterinario): Hoy · Caballos · Agenda · Perfil
 * - campo (jinete, peón): Caballos · Agenda · Perfil
 * - superadmin: Panel · Organizaciones · Planes · Permisos
 */
export function tabsParaRol(role: string | undefined): NavItem[] {
  const items = itemsParaRol(role).filter((i) => i.tab);
  return role === 'admin' ? items.filter((i) => i.seccion === 'admin') : items.filter((i) => i.seccion !== 'admin');
}

/** Acción del botón "+" verde de la barra de pestañas, por rol (null = sin "+"). */
export function accionPrincipal(role: string | undefined): { href: string; label: string } | null {
  switch (role) {
    case 'propietario':
    case 'establecimiento':
    case 'encargado':
      return { href: '/eventos?nuevo=1', label: 'Cargar evento' };
    case 'veterinario':
      return { href: '/eventos?nuevo=1', label: 'Certificar o cargar evento sanitario' };
    case 'jinete':
      return { href: '/eventos?nuevo=1&tipo=entrenamiento', label: 'Cargar entrenamiento' };
    default:
      return null;
  }
}

/** Ruta que define si el ítem está activo. */
export const rutaDeItem = (i: NavItem) => i.match ?? i.href.split('?')[0];

/**
 * El ítem activo es el de ruta MÁS específica que matchea el pathname, para que
 * una subruta (/superadmin/planes) no marque también a su padre (/superadmin).
 */
export function itemActivo(items: readonly NavItem[], pathname: string): NavItem | undefined {
  return items
    .filter((i) => {
      const r = rutaDeItem(i);
      return pathname === r || pathname.startsWith(r + '/');
    })
    // A igual ruta gana el ítem sin query (Permisos sobre Catálogo, que es una pestaña suya).
    .sort((a, b) => rutaDeItem(b).length - rutaDeItem(a).length
      || Number(a.href.includes('?')) - Number(b.href.includes('?')))[0];
}

/** Familia de gestión → Hoy; modo de campo → Caballos. */
export function rutaDeInicio(role: string | undefined): string {
  return role === 'jinete' || role === 'peon' ? '/caballos' : '/panel';
}
