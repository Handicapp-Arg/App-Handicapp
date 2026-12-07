import { SANITARY_DISEASES, resolverLibreta, hoyISO } from './health-status';
import { avisoMicrochip, renspaEfectivo, validarMicrochip } from '../common/identificacion';

/**
 * Exportación interoperable de la libreta sanitaria (JSON y CSV), pensada
 * para entregar a SENASA o a otro sistema. El esquema está documentado en
 * `docs/esquema-libreta-sanitaria.md`; cualquier cambio de forma sube
 * `VERSION_ESQUEMA` (semver: un campo nuevo es minor, quitar o renombrar es
 * major).
 *
 * Funciones puras: reciben los datos ya cargados y devuelven el documento.
 */

export const ESQUEMA_LIBRETA = 'handicapp/libreta-sanitaria-equina';
export const VERSION_ESQUEMA = '1.0.0';

export const ADVERTENCIA_EXPORT =
  'Registro de apoyo generado con HandicApp. No reemplaza la Libreta Sanitaria Equina ni la LSED de SENASA mientras la aplicación no esté homologada (Res. SENASA 831/2026).';

const ROL_FIRMANTE: Record<string, string> = {
  veterinario: 'veterinario',
  propietario: 'propietario',
  establecimiento: 'establecimiento',
  encargado: 'encargado',
  jinete: 'jinete',
  peon: 'peon',
  admin: 'administrador',
};

// ─── Entrada ───

interface PersonaEntrada {
  id: string;
  name: string;
  role?: string;
  vet_license_number?: string | null;
  vet_province?: string | null;
  vet_license_status?: string | null;
}

export interface RegistroEntrada {
  id: string;
  type: string;
  name: string;
  date: string;
  next_due: string | null;
  brand: string | null;
  batch: string | null;
  notes: string | null;
  recorded_by: string | null;
  recorder?: PersonaEntrada | null;
  created_at: Date | string;
  voided_at: Date | string | null;
  voider?: PersonaEntrada | null;
  void_reason: string | null;
}

/** Foto del actor al cargar el registro (del registro de auditoría). */
export interface FotoAlta {
  actor_name: string | null;
  actor_role: string | null;
  actor_vet_license: string | null;
  actor_vet_province: string | null;
  actor_vet_status: string | null;
}

export interface EquinoEntrada {
  horse: {
    id: string;
    name: string;
    sex: string | null;
    birth_date: string | null;
    color: string | null;
    microchip: string | null;
    renspa: string | null;
    registration_number: string | null;
    registration_source: string | null;
    breed?: { name: string } | null;
    owner?: { id: string; name: string } | null;
    establishment?: { id: string; name: string } | null;
  };
  caballeriza: { id: string; name: string; renspa: string | null } | null;
  copropietarios: { id: string; nombre: string; porcentaje: number | null }[];
  registros: RegistroEntrada[];
  altas: Map<string, FotoAlta>;
}

// ─── Salida (esquema 1.0.0) ───

export interface FirmanteExport {
  usuario_id: string | null;
  nombre: string | null;
  rol: string | null;
  matricula: string | null;
  provincia_matricula: string | null;
  /** La matrícula estaba aprobada por HandicApp al cargar el registro. */
  matricula_verificada: boolean;
}

export interface RegistroExport {
  id: string;
  tipo: string;
  /** Claves de enfermedad oficial que cubre según su nombre (aie, influenza…). */
  enfermedades: string[];
  nombre: string;
  fecha: string;
  vencimiento: string | null;
  /** Resultado del análisis. HandicApp todavía no lo guarda aparte: siempre null en 1.0.0. */
  resultado: string | null;
  laboratorio_o_marca: string | null;
  lote_o_protocolo: string | null;
  observaciones: string | null;
  cargado_por: FirmanteExport;
  cargado_en: string;
  estado: 'vigente' | 'anulado';
  anulacion: { fecha: string; por: string | null; motivo: string | null } | null;
}

export interface EquinoExport {
  id: string;
  nombre: string;
  sexo: string | null;
  fecha_nacimiento: string | null;
  pelaje: string | null;
  raza: string | null;
  registro_genealogico: { numero: string; entidad: string | null } | null;
  identificacion: {
    microchip: { numero: string; norma: 'ISO 11784/11785'; tipo_codigo: 'pais' | 'fabricante' | null; codigo: string | null } | null;
    aviso: string | null;
  };
  radicacion: {
    renspa: string | null;
    renspa_origen: 'caballo' | 'caballeriza' | null;
    establecimiento: { id: string; nombre: string } | null;
    caballeriza: { id: string; nombre: string } | null;
  };
  propietario: { id: string; nombre: string } | null;
  copropietarios: { id: string; nombre: string; porcentaje: number | null }[];
  /** Quien tiene el caballo a cargo (el establecimiento), si no es el propietario. */
  tenedor: { id: string; nombre: string } | null;
  estado_sanitario: { enfermedad: string; nombre: string; estado: string; vence: string | null; registro_id: string | null }[];
  registros: RegistroExport[];
}

export interface LibretaExport {
  esquema: typeof ESQUEMA_LIBRETA;
  version_esquema: string;
  generado_en: string;
  generado_por: { usuario_id: string; nombre: string; rol: string };
  sistema: { nombre: 'HandicApp'; advertencia: string };
  equinos: EquinoExport[];
}

const isoFecha = (v: Date | string | null | undefined): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : String(v);

function enfermedadesDe(nombre: string): string[] {
  return SANITARY_DISEASES.filter((d) => d.match.test(nombre ?? '')).map((d) => d.key);
}

function firmante(r: RegistroEntrada, foto: FotoAlta | undefined): FirmanteExport {
  // La foto del alta manda: es la matrícula que tenía AL FIRMAR, aunque después
  // la haya cambiado o haya borrado la cuenta.
  const rol = foto?.actor_role ?? r.recorder?.role ?? null;
  const esVet = rol === 'veterinario';
  const matricula = esVet ? foto?.actor_vet_license ?? r.recorder?.vet_license_number ?? null : null;
  const estado = esVet ? foto?.actor_vet_status ?? r.recorder?.vet_license_status ?? null : null;
  return {
    usuario_id: r.recorded_by ?? null,
    nombre: foto?.actor_name ?? r.recorder?.name ?? null,
    rol: rol ? ROL_FIRMANTE[rol] ?? rol : null,
    matricula,
    provincia_matricula: esVet ? foto?.actor_vet_province ?? r.recorder?.vet_province ?? null : null,
    matricula_verificada: esVet && estado === 'approved',
  };
}

export function equinoExport(e: EquinoEntrada, hoy: string = hoyISO()): EquinoExport {
  const h = e.horse;
  const chip = h.microchip ? validarMicrochip(h.microchip) : null;
  const renspa = renspaEfectivo(h.renspa, e.caballeriza?.renspa);
  const libreta = resolverLibreta(e.registros.filter((r) => !r.voided_at), hoy);


  return {
    id: h.id,
    nombre: h.name,
    sexo: h.sex,
    fecha_nacimiento: h.birth_date,
    pelaje: h.color,
    raza: h.breed?.name ?? null,
    registro_genealogico: h.registration_number
      ? { numero: h.registration_number, entidad: h.registration_source }
      : null,
    identificacion: {
      microchip: h.microchip
        ? {
            numero: h.microchip,
            norma: 'ISO 11784/11785',
            tipo_codigo: chip?.ok ? chip.origen : null,
            codigo: chip?.ok ? chip.codigo : null,
          }
        : null,
      aviso: avisoMicrochip(h.microchip, hoy),
    },
    radicacion: {
      renspa: renspa?.valor ?? null,
      renspa_origen: renspa?.origen ?? null,
      establecimiento: h.establishment ? { id: h.establishment.id, nombre: h.establishment.name } : null,
      caballeriza: e.caballeriza ? { id: e.caballeriza.id, nombre: e.caballeriza.name } : null,
    },
    propietario: h.owner ? { id: h.owner.id, nombre: h.owner.name } : null,
    copropietarios: e.copropietarios,
    tenedor: h.establishment && h.establishment.id !== h.owner?.id
      ? { id: h.establishment.id, nombre: h.establishment.name }
      : null,
    estado_sanitario: libreta.map((f) => ({
      enfermedad: f.key,
      nombre: f.name,
      estado: f.status,
      vence: f.next_due,
      registro_id: f.last?.id ?? null,
    })),
    registros: [...e.registros]
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .map((r) => ({
        id: r.id,
        tipo: r.type,
        enfermedades: enfermedadesDe(r.name),
        nombre: r.name,
        fecha: r.date,
        vencimiento: r.next_due,
        resultado: null,
        laboratorio_o_marca: r.brand,
        lote_o_protocolo: r.batch,
        observaciones: r.notes,
        cargado_por: firmante(r, e.altas.get(r.id)),
        cargado_en: isoFecha(r.created_at) ?? '',
        estado: r.voided_at ? 'anulado' : 'vigente',
        anulacion: r.voided_at
          ? { fecha: isoFecha(r.voided_at) ?? '', por: r.voider?.name ?? null, motivo: r.void_reason }
          : null,
      })),
  };
}

export function libretaExport(
  equinos: EquinoEntrada[],
  quien: { id: string; name: string; role: string },
  ahora: Date = new Date(),
): LibretaExport {
  const hoy = hoyISO();
  return {
    esquema: ESQUEMA_LIBRETA,
    version_esquema: VERSION_ESQUEMA,
    generado_en: ahora.toISOString(),
    generado_por: { usuario_id: quien.id, nombre: quien.name, rol: quien.role },
    sistema: { nombre: 'HandicApp', advertencia: ADVERTENCIA_EXPORT },
    equinos: equinos.map((e) => equinoExport(e, hoy)),
  };
}

// ─── CSV ───

/** Columnas del CSV, en orden. Una fila por registro; un caballo sin registros, una fila vacía de registro. */
export const COLUMNAS_CSV = [
  'version_esquema', 'equino_id', 'equino_nombre', 'microchip', 'renspa', 'renspa_origen',
  'propietario', 'tenedor', 'caballeriza',
  'registro_id', 'tipo', 'enfermedades', 'nombre', 'fecha', 'vencimiento', 'resultado',
  'laboratorio_o_marca', 'lote_o_protocolo', 'observaciones',
  'cargado_por', 'rol', 'matricula', 'provincia_matricula', 'matricula_verificada', 'cargado_en',
  'estado', 'anulado_en', 'motivo_anulacion',
] as const;

/** RFC 4180: todo entre comillas, comillas internas duplicadas. */
function celda(v: unknown): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

export function libretaCsv(doc: LibretaExport): string {
  const filas: string[] = [COLUMNAS_CSV.map(celda).join(',')];
  for (const e of doc.equinos) {
    const base = [
      doc.version_esquema, e.id, e.nombre, e.identificacion.microchip?.numero, e.radicacion.renspa,
      e.radicacion.renspa_origen, e.propietario?.nombre, e.tenedor?.nombre, e.radicacion.caballeriza?.nombre,
    ];
    const registros = e.registros.length ? e.registros : [null];
    for (const r of registros) {
      const resto = r
        ? [
            r.id, r.tipo, r.enfermedades.join('|'), r.nombre, r.fecha, r.vencimiento, r.resultado,
            r.laboratorio_o_marca, r.lote_o_protocolo, r.observaciones,
            r.cargado_por.nombre, r.cargado_por.rol, r.cargado_por.matricula, r.cargado_por.provincia_matricula,
            r.cargado_por.matricula_verificada ? 'si' : 'no', r.cargado_en,
            r.estado, r.anulacion?.fecha, r.anulacion?.motivo,
          ]
        : new Array(COLUMNAS_CSV.length - base.length).fill('');
      filas.push([...base, ...resto].map(celda).join(','));
    }
  }
  // CRLF (RFC 4180) y BOM para que Excel lea bien los acentos.
  return '﻿' + filas.join('\r\n') + '\r\n';
}
