import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as FileSystem from 'expo-file-system/legacy';
import type { QueryClient } from '@tanstack/react-query';
import api from './api';
import type { TareaRutina } from '../../packages/shared/src/rutina';

/**
 * Cola local de tildes de la rutina.
 *
 * El peón tilda al lado del caballo, muchas veces sin señal. Si el PUT falla
 * por red, la tilde NO se pierde: queda en esta cola (guardada en el teléfono)
 * y se reintenta sola cuando vuelve la conexión o la app vuelve al frente.
 * Mientras tanto la pantalla la sigue mostrando tildada (ver `aplicarPendientes`).
 *
 * Se guarda en un archivo JSON con expo-file-system, que ya viene en la build
 * instalada: AsyncStorage es un módulo nativo que no está en el binario y
 * sumarlo obligaría a una build nueva (una OTA con AsyncStorage se caería al
 * importarlo). La API de abajo es la misma idea (leer / escribir un JSON).
 *
 * El servidor es idempotente y guarda el estado final de cada tarea, así que
 * de varias tildes de la misma tarea solo importa la última: la cola se
 * compacta por caballo + día + tarea. Cada tilde viaja con la hora en que se
 * hizo (`at`), y el servidor la respeta si es de las últimas 48 horas.
 */

export interface TildePendiente {
  horseId: string;
  date: string;
  task: TareaRutina;
  done: boolean;
  /** Hora real de la tilde, ISO. */
  at: string;
  intentos: number;
}

const ARCHIVO = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}cola-rutina.json` : null;
const CLAVE_WEB = 'cola-rutina';
/** Más de esto, la tilde se descarta (el servidor ya no aceptaría la fecha). */
const MAX_INTENTOS = 50;

let cola: TildePendiente[] = [];
let cargada = false;
let enVuelo = false;
const oyentes = new Set<() => void>();

const clave = (t: Pick<TildePendiente, 'horseId' | 'date' | 'task'>) => `${t.horseId}|${t.date}|${t.task}`;

async function leer(): Promise<TildePendiente[]> {
  try {
    if (Platform.OS === 'web') {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CLAVE_WEB) : null;
      return raw ? (JSON.parse(raw) as TildePendiente[]) : [];
    }
    if (!ARCHIVO) return [];
    const info = await FileSystem.getInfoAsync(ARCHIVO);
    if (!info.exists) return [];
    return JSON.parse(await FileSystem.readAsStringAsync(ARCHIVO)) as TildePendiente[];
  } catch {
    // Archivo corrupto: mejor una cola vacía que una app que no arranca.
    return [];
  }
}

async function guardar(): Promise<void> {
  const raw = JSON.stringify(cola);
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(CLAVE_WEB, raw);
      return;
    }
    if (ARCHIVO) await FileSystem.writeAsStringAsync(ARCHIVO, raw);
  } catch {
    // Sin espacio o sin permiso: queda en memoria hasta que se pueda mandar.
  }
}

async function asegurarCargada() {
  if (cargada) return;
  const enDisco = await leer();
  // Lo que se encoló antes de terminar de leer el disco gana (es más nuevo).
  const enMemoria = new Map(cola.map((t) => [clave(t), t]));
  cola = [...enDisco.filter((t) => !enMemoria.has(clave(t))), ...cola];
  cargada = true;
}

function avisar() {
  for (const f of oyentes) f();
}

/** Tildes que todavía no llegaron al servidor. */
export function pendientes(horseId?: string): TildePendiente[] {
  return horseId ? cola.filter((t) => t.horseId === horseId) : [...cola];
}

export function suscribirCola(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

export async function encolarTilde(t: Omit<TildePendiente, 'intentos'>): Promise<void> {
  await asegurarCargada();
  cola = [...cola.filter((x) => clave(x) !== clave(t)), { ...t, intentos: 0 }];
  await guardar();
  avisar();
}

/** Una tilde nueva de la misma tarea reemplaza a la pendiente: se saca de la cola. */
export async function descartarPendiente(t: Pick<TildePendiente, 'horseId' | 'date' | 'task'>): Promise<void> {
  await asegurarCargada();
  const antes = cola.length;
  cola = cola.filter((x) => clave(x) !== clave(t));
  if (cola.length !== antes) {
    await guardar();
    avisar();
  }
}

/** `true` si el error fue de red (no llegó respuesta del servidor). */
export function esErrorDeRed(err: unknown): boolean {
  const e = err as { response?: unknown; request?: unknown; code?: string };
  return !e?.response;
}

/**
 * Manda lo pendiente, en orden. Se corta en el primer error de red (sigue sin
 * señal). Un 4xx (sin permiso, fecha fuera de rango) no se va a arreglar
 * reintentando: esa tilde se descarta. Un 5xx se reintenta la próxima vez.
 */
export async function vaciarCola(qc?: QueryClient): Promise<void> {
  await asegurarCargada();
  if (enVuelo || cola.length === 0) return;
  enVuelo = true;
  const tocados = new Set<string>();
  try {
    for (const t of [...cola]) {
      try {
        await api.put(`/horses/${t.horseId}/routines/${t.date}/tasks/${t.task}`, { done: t.done, at: t.at });
        cola = cola.filter((x) => x !== t);
        tocados.add(t.horseId);
      } catch (err) {
        if (esErrorDeRed(err)) break;
        const status = (err as { response?: { status?: number } }).response?.status ?? 0;
        if ((status >= 400 && status < 500) || t.intentos + 1 >= MAX_INTENTOS) {
          cola = cola.filter((x) => x !== t);
          tocados.add(t.horseId);
        } else {
          t.intentos += 1;
        }
      }
    }
  } finally {
    enVuelo = false;
    await guardar();
    avisar();
    for (const horseId of tocados) {
      void qc?.invalidateQueries({ queryKey: ['routines', horseId] });
    }
    if (tocados.size) void qc?.invalidateQueries({ queryKey: ['routines-supervision'] });
  }
}

/**
 * Arranca los reintentos: al abrir la app, cuando vuelve la señal, cuando la
 * app vuelve al frente y cada minuto mientras haya algo pendiente.
 * Devuelve la función para apagarlos.
 */
export function iniciarColaRutina(qc: QueryClient): () => void {
  void vaciarCola(qc);
  const offRed = NetInfo.addEventListener((s) => {
    if (s.isConnected && s.isInternetReachable !== false) void vaciarCola(qc);
  });
  const subApp = AppState.addEventListener('change', (st) => {
    if (st === 'active') void vaciarCola(qc);
  });
  const timer = setInterval(() => {
    if (cola.length) void vaciarCola(qc);
  }, 60_000);
  return () => {
    offRed();
    subApp.remove();
    clearInterval(timer);
  };
}
