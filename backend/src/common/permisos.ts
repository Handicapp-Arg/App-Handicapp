/**
 * Quién puede qué en HandicApp: LA fuente de los roles y de la matriz de
 * permisos. La autorización real vive en el código (no en una tabla): un
 * permiso base por recurso (caballos y eventos, `PermissionGuard`) y, encima,
 * reglas por rol, por caballo asignado y por rol dentro de la caballeriza.
 *
 * Lo comparten la web, el móvil y el backend. El backend no ve `packages/`, así
 * que tiene una COPIA idéntica en `backend/src/common/permisos.ts`; un test
 * exige que sean iguales byte a byte y otro que la matriz diga lo mismo que
 * los guards. Si cambiás una regla, cambiala acá, copiá el archivo y corré los
 * tests del backend.
 *
 * Este archivo NO importa nada.
 */

/* ─── Roles ─── */

/** Rol de plataforma (`users.role`). No se crean roles nuevos: cada uno tiene reglas en el código. */
export const ROLES_PLATAFORMA = [
  'propietario',
  'establecimiento',
  'veterinario',
  'encargado',
  'jinete',
  'peon',
  'admin',
] as const;
export type RolPlataforma = (typeof ROLES_PLATAFORMA)[number];

export function esRolPlataforma(rol: unknown): rol is RolPlataforma {
  return typeof rol === 'string' && (ROLES_PLATAFORMA as readonly string[]).includes(rol);
}

export const NOMBRE_ROL: Record<RolPlataforma, string> = {
  propietario: 'Propietario',
  establecimiento: 'Establecimiento',
  veterinario: 'Veterinario',
  encargado: 'Encargado',
  jinete: 'Jinete',
  peon: 'Peón',
  admin: 'Administrador',
};

/** Los que se eligen al registrarse. Encargado, jinete y peón entran por invitación. */
export const ROLES_DE_REGISTRO_PUBLICO = ['propietario', 'establecimiento', 'veterinario'] as const;

/** Modo de campo: trabajan con los caballos asignados, sin ficha completa ni plata. */
export const ROLES_EQUIPO_CAMPO = ['jinete', 'peon'] as const;

/** Roles de plataforma que solo ven caballos asignados explícitamente. */
export const ROLES_SOLO_ASIGNADOS = ['jinete', 'peon', 'veterinario'] as const;

/** Roles DENTRO de la caballeriza (`organization_members.role_in_org`) que ven todos sus caballos. */
export const ROLES_ORG_GESTION = ['admin', 'staff', 'encargado'] as const;

/**
 * Roles que tildan la rutina diaria. El veterinario no: atiende, no cuida.
 * Encima de esto: el propietario solo tilda si tiene el caballo por su cuenta
 * (`rolTildaRutina`) y el jinete solo la tarea Entrenamiento (`rutina.ts`).
 */
export const ROLES_RUTINA = ['peon', 'jinete', 'encargado', 'establecimiento', 'propietario', 'admin'];

/**
 * ¿Este rol tilda la rutina de un caballo? `enEstablecimientoAjeno`: el caballo
 * está en una caballeriza o haras que no es del propio usuario. Ahí el
 * propietario solo mira: la rutina la carga el equipo del lugar.
 */
export function rolTildaRutina(rol: string, enEstablecimientoAjeno: boolean): boolean {
  if (!ROLES_RUTINA.includes(rol)) return false;
  if (rol === 'propietario') return !enEstablecimientoAjeno;
  return true;
}

/** Roles que ven la supervisión del día. */
export const ROLES_SUPERVISION = ['encargado', 'establecimiento', 'propietario', 'admin'];

export function esEquipoDeCampo(rol: string): boolean {
  return (ROLES_EQUIPO_CAMPO as readonly string[]).includes(rol);
}

/** Los únicos que ven plata: gastos, finanzas del caballo, reportes, facturas y contratos. */
export const ROLES_FINANZAS = ['propietario', 'establecimiento', 'admin'] as const;

/** Veterinario, encargado, jinete y peón no ven gastos, reportes, facturas ni contratos (dic-2026). */
export function rolVeFinanzas(rol: string): boolean {
  return (ROLES_FINANZAS as readonly string[]).includes(rol);
}

/**
 * La reproducción es del haras y del veterinario. El admin y el veterinario la
 * ven siempre (el veterinario, la de sus caballos asignados); el resto, solo si
 * gestiona un haras (dueño de la organización o admin/staff/encargado de una
 * con `org_type = 'haras'`). Jinete y peón, nunca.
 */
export function rolVeReproduccion(rol: string, gestionaHaras = false): boolean {
  if (esEquipoDeCampo(rol)) return false;
  if (rol === 'admin' || rol === 'veterinario') return true;
  return gestionaHaras;
}

/** Exportar la libreta (JSON o CSV) de un caballo al que se tiene acceso. */
export function rolExportaLibreta(rol: string): boolean {
  return !esEquipoDeCampo(rol);
}

/** Roles que nunca escriben en el historial médico: lo leen. */
export const ROLES_MEDICO_SOLO_LECTURA = ['encargado', 'jinete', 'peon'] as const;

/**
 * ¿Este rol carga registros médicos (libreta, carga por foto, eventos de salud)
 * en un caballo al que ya tiene acceso?
 *  - admin, veterinario y establecimiento: sí.
 *  - propietario: solo si el caballo NO tiene un veterinario asignado. Con
 *    veterinario, el historial médico es del veterinario y el dueño lo lee.
 *  - encargado, jinete y peón: no.
 */
export function rolCargaMedico(rol: string, tieneVeterinario: boolean): boolean {
  if (rol === 'admin' || rol === 'veterinario' || rol === 'establecimiento') return true;
  if (rol === 'propietario') return !tieneVeterinario;
  return false;
}

/** Corregir o anular un registro de la libreta (si además es suyo o del caballo). */
export function rolCorrigeLibreta(rol: string, tieneVeterinario = false): boolean {
  return rolCargaMedico(rol, tieneVeterinario);
}

/**
 * Editar o anular UN registro médico (o un evento de salud): el admin siempre;
 * veterinario y establecimiento, solo lo que cargaron ellos; el propietario
 * dueño del caballo, cualquiera, pero únicamente si el caballo no tiene
 * veterinario asignado (con veterinario ya lo frena `rolCargaMedico`).
 */
export function puedeModificarMedico(
  u: { id: string; role: string },
  caballo: { owner_id: string },
  registro: { autor_id: string | null | undefined },
  tieneVeterinario: boolean,
): boolean {
  if (u.role === 'admin') return true;
  if (!rolCargaMedico(u.role, tieneVeterinario)) return false;
  if (u.role === 'propietario' && caballo.owner_id === u.id) return true;
  return registro.autor_id === u.id;
}

/** Eventos de tipo gasto: los crea y edita solo quien ve finanzas. */
export function rolCargaGastos(rol: string): boolean {
  return rolVeFinanzas(rol);
}

/** Solo establecimiento y admin generan facturas. */
export function rolFactura(rol: string): boolean {
  return rol === 'establecimiento' || rol === 'admin';
}

/** Firmar (certificado sanitario, certificar servicios y partos): veterinario con matrícula aprobada. */
export function puedeFirmar(u: { role: string; vet_license_status?: string | null }): boolean {
  return u.role === 'veterinario' && u.vet_license_status === 'approved';
}

/* ─── Permiso base por recurso (lo exige `PermissionGuard`) ─── */

export type RecursoBase = 'horses' | 'events';
export type AccionBase = 'create' | 'read' | 'update' | 'delete';

const CRUD: AccionBase[] = ['create', 'read', 'update', 'delete'];

/**
 * Primer filtro de los endpoints de caballos y eventos. Es grueso: después
 * cada servicio aplica la regla del caballo (dueño, asignado, caballeriza).
 */
export const PERMISOS_BASE: Record<RolPlataforma, Record<RecursoBase, AccionBase[]>> = {
  propietario: { horses: CRUD, events: CRUD },
  establecimiento: { horses: CRUD, events: CRUD },
  veterinario: { horses: ['read'], events: ['create', 'read'] },
  encargado: { horses: ['read', 'update'], events: ['create', 'read', 'update'] },
  jinete: { horses: ['read'], events: ['create', 'read'] },
  peon: { horses: ['read'], events: ['create', 'read'] },
  admin: { horses: CRUD, events: CRUD },
};

export function tienePermisoBase(rol: string, recurso: string, accion: string): boolean {
  if (!esRolPlataforma(rol)) return false;
  const acciones = PERMISOS_BASE[rol][recurso as RecursoBase] as string[] | undefined;
  return !!acciones && acciones.includes(accion);
}

/** Como los devuelve `/auth/me`: `['horses:read', 'events:create', …]`. */
export function permisosBaseDe(rol: string): string[] {
  if (!esRolPlataforma(rol)) return [];
  const base = PERMISOS_BASE[rol];
  return (Object.keys(base) as RecursoBase[]).flatMap((r) => base[r].map((a) => `${r}:${a}`));
}

/* ─── Matriz por área (lo que muestra la pantalla de Permisos) ─── */

/** Haras no es un rol: es un establecimiento cuya caballeriza es de cría (`org_type = 'haras'`). */
export type PerfilPermisos = RolPlataforma | 'haras';

export interface PerfilMatriz {
  perfil: PerfilPermisos;
  rol: RolPlataforma;
  nombre: string;
  descripcion: string;
}

export const PERFILES_PERMISOS: PerfilMatriz[] = [
  { perfil: 'propietario', rol: 'propietario', nombre: 'Propietario', descripcion: 'Dueño de sus caballos' },
  { perfil: 'establecimiento', rol: 'establecimiento', nombre: 'Caballeriza', descripcion: 'Establecimiento que administra una caballeriza' },
  { perfil: 'haras', rol: 'establecimiento', nombre: 'Haras', descripcion: 'Establecimiento de una caballeriza de cría' },
  { perfil: 'veterinario', rol: 'veterinario', nombre: 'Veterinario', descripcion: 'Atiende los caballos que le asignan' },
  { perfil: 'encargado', rol: 'encargado', nombre: 'Encargado', descripcion: 'Mano derecha operativa de la caballeriza' },
  { perfil: 'jinete', rol: 'jinete', nombre: 'Jinete', descripcion: 'Entrena caballos asignados (modo de campo)' },
  { perfil: 'peon', rol: 'peon', nombre: 'Peón', descripcion: 'Tareas diarias en caballos asignados (modo de campo)' },
  { perfil: 'admin', rol: 'admin', nombre: 'Administrador', descripcion: 'Equipo de HandicApp' },
];

export type AreaPermisos =
  | 'caballos'
  | 'libreta'
  | 'firma'
  | 'auditoria'
  | 'exportacion'
  | 'agenda'
  | 'facturacion'
  | 'reproduccion'
  | 'organizacion';

export const AREAS_PERMISOS: { area: AreaPermisos; nombre: string }[] = [
  { area: 'caballos', nombre: 'Caballos' },
  { area: 'libreta', nombre: 'Libreta sanitaria' },
  { area: 'firma', nombre: 'Firma' },
  { area: 'auditoria', nombre: 'Auditoría' },
  { area: 'exportacion', nombre: 'Exportación' },
  { area: 'agenda', nombre: 'Agenda' },
  { area: 'facturacion', nombre: 'Facturación' },
  { area: 'reproduccion', nombre: 'Reproducción' },
  { area: 'organizacion', nombre: 'Organización' },
];

/**
 * - total: todo, en toda la plataforma.
 * - gestiona: crea, edita y borra dentro de su alcance.
 * - carga: suma y edita lo suyo, sin administrar.
 * - lectura: solo ve.
 * - no: no tiene acceso.
 */
export type NivelPermiso = 'total' | 'gestiona' | 'carga' | 'lectura' | 'no';

export const NOMBRE_NIVEL: Record<NivelPermiso, string> = {
  total: 'Total',
  gestiona: 'Gestiona',
  carga: 'Carga',
  lectura: 'Ve',
  no: 'Sin acceso',
};

export interface CeldaPermiso {
  nivel: NivelPermiso;
  /** Una línea: el alcance real (qué caballos, qué registros). */
  detalle: string;
}

export const MATRIZ_PERMISOS: Record<PerfilPermisos, Record<AreaPermisos, CeldaPermiso>> = {
  propietario: {
    caballos: { nivel: 'gestiona', detalle: 'Sus caballos: los da de alta, edita y da de baja' },
    libreta: { nivel: 'gestiona', detalle: 'Sin veterinario asignado: carga, corrige y anula. Con veterinario: solo ve' },
    firma: { nivel: 'no', detalle: 'Solo firma un veterinario con matrícula aprobada' },
    auditoria: { nivel: 'lectura', detalle: 'La de sus caballos (dueño o copropietario)' },
    exportacion: { nivel: 'carga', detalle: 'La libreta de sus caballos (PDF, JSON, CSV)' },
    agenda: { nivel: 'gestiona', detalle: 'Turnos de sus caballos' },
    facturacion: { nivel: 'lectura', detalle: 'Las facturas que le envían y su cuenta corriente; puede observarlas' },
    reproduccion: { nivel: 'no', detalle: 'Es del haras y del veterinario' },
    organizacion: { nivel: 'lectura', detalle: 'Ve la caballeriza a la que lo invitaron' },
  },
  establecimiento: {
    caballos: { nivel: 'gestiona', detalle: 'Todos los de su caballeriza' },
    libreta: { nivel: 'carga', detalle: 'Carga; corrige y anula lo que cargó' },
    firma: { nivel: 'no', detalle: 'Solo firma un veterinario con matrícula aprobada' },
    auditoria: { nivel: 'no', detalle: 'La del caballo, solo si es el dueño; el historial de cada registro, sí' },
    exportacion: { nivel: 'gestiona', detalle: 'Por caballo y la caballeriza entera' },
    agenda: { nivel: 'gestiona', detalle: 'Turnos de los caballos de su caballeriza' },
    facturacion: { nivel: 'gestiona', detalle: 'Emite facturas (una o masivas), marca pagos y ve la cuenta corriente' },
    reproduccion: { nivel: 'no', detalle: 'Solo en un haras' },
    organizacion: { nivel: 'gestiona', detalle: 'Miembros, invitaciones y solicitudes' },
  },
  haras: {
    caballos: { nivel: 'gestiona', detalle: 'Todos los de su haras' },
    libreta: { nivel: 'carga', detalle: 'Carga; corrige y anula lo que cargó' },
    firma: { nivel: 'no', detalle: 'Solo firma un veterinario con matrícula aprobada' },
    auditoria: { nivel: 'no', detalle: 'La del caballo, solo si es el dueño; el historial de cada registro, sí' },
    exportacion: { nivel: 'gestiona', detalle: 'Por caballo y el haras entero' },
    agenda: { nivel: 'gestiona', detalle: 'Turnos de los caballos del haras' },
    facturacion: { nivel: 'gestiona', detalle: 'Emite facturas (una o masivas), marca pagos y ve la cuenta corriente' },
    reproduccion: { nivel: 'gestiona', detalle: 'Plantel, servicios, controles y partos' },
    organizacion: { nivel: 'gestiona', detalle: 'Miembros, invitaciones y solicitudes' },
  },
  veterinario: {
    caballos: { nivel: 'lectura', detalle: 'Solo los asignados' },
    libreta: { nivel: 'carga', detalle: 'Carga en asignados; corrige y anula lo suyo' },
    firma: { nivel: 'carga', detalle: 'Con matrícula aprobada: certificado sanitario y certificar en reproducción' },
    auditoria: { nivel: 'no', detalle: 'La del caballo, no; el historial de cada registro, sí' },
    exportacion: { nivel: 'carga', detalle: 'La libreta de los asignados' },
    agenda: { nivel: 'gestiona', detalle: 'Turnos de los asignados' },
    facturacion: { nivel: 'no', detalle: 'No ve facturas, gastos, reportes ni contratos' },
    reproduccion: { nivel: 'carga', detalle: 'Carga servicios, controles y partos; edita lo suyo' },
    organizacion: { nivel: 'lectura', detalle: 'Ve las caballerizas donde atiende' },
  },
  encargado: {
    caballos: { nivel: 'carga', detalle: 'Ve y edita todos los de la caballeriza; no da de alta ni de baja' },
    libreta: { nivel: 'lectura', detalle: 'Solo ve: no carga, corrige ni anula' },
    firma: { nivel: 'no', detalle: 'Solo firma un veterinario con matrícula aprobada' },
    auditoria: { nivel: 'no', detalle: 'La del caballo, no; el historial de cada registro, sí' },
    exportacion: { nivel: 'carga', detalle: 'Por caballo; la caballeriza entera, no' },
    agenda: { nivel: 'gestiona', detalle: 'Turnos de los caballos de la caballeriza' },
    facturacion: { nivel: 'no', detalle: 'No ve facturas, gastos, reportes ni contratos' },
    reproduccion: { nivel: 'no', detalle: 'Solo en un haras: ahí la gestiona' },
    organizacion: { nivel: 'lectura', detalle: 'Ve la caballeriza; no administra miembros' },
  },
  jinete: {
    caballos: { nivel: 'lectura', detalle: 'Solo los asignados, sin ficha completa' },
    libreta: { nivel: 'lectura', detalle: 'Solo ve la de los asignados' },
    firma: { nivel: 'no', detalle: 'Solo firma un veterinario con matrícula aprobada' },
    auditoria: { nivel: 'no', detalle: 'La del caballo, no; el historial de cada registro, sí' },
    exportacion: { nivel: 'lectura', detalle: 'Solo el PDF de la libreta de asignados; JSON y CSV, no' },
    agenda: { nivel: 'gestiona', detalle: 'Turnos de los asignados' },
    facturacion: { nivel: 'no', detalle: 'No ve facturas, gastos, reportes ni contratos' },
    reproduccion: { nivel: 'no', detalle: 'Sin acceso' },
    organizacion: { nivel: 'lectura', detalle: 'Ve la caballeriza que lo invitó' },
  },
  peon: {
    caballos: { nivel: 'lectura', detalle: 'Solo los asignados, sin ficha completa' },
    libreta: { nivel: 'lectura', detalle: 'Solo ve la de los asignados' },
    firma: { nivel: 'no', detalle: 'Solo firma un veterinario con matrícula aprobada' },
    auditoria: { nivel: 'no', detalle: 'La del caballo, no; el historial de cada registro, sí' },
    exportacion: { nivel: 'lectura', detalle: 'Solo el PDF de la libreta de asignados; JSON y CSV, no' },
    agenda: { nivel: 'gestiona', detalle: 'Turnos de los asignados' },
    facturacion: { nivel: 'no', detalle: 'No ve facturas, gastos, reportes ni contratos' },
    reproduccion: { nivel: 'no', detalle: 'Sin acceso' },
    organizacion: { nivel: 'lectura', detalle: 'Ve la caballeriza que lo invitó' },
  },
  admin: {
    caballos: { nivel: 'total', detalle: 'Todos los de la plataforma' },
    libreta: { nivel: 'total', detalle: 'Corrige y anula cualquier registro' },
    firma: { nivel: 'no', detalle: 'No firma: aprueba las matrículas' },
    auditoria: { nivel: 'total', detalle: 'Toda, con IP y dispositivo' },
    exportacion: { nivel: 'total', detalle: 'Cualquier caballo' },
    agenda: { nivel: 'total', detalle: 'Todos los turnos' },
    facturacion: { nivel: 'total', detalle: 'Todas las facturas' },
    reproduccion: { nivel: 'total', detalle: 'Toda' },
    organizacion: { nivel: 'total', detalle: 'Todas: plan, estado y alta' },
  },
};
