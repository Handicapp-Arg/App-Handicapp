import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { useRouter } from 'expo-router';

import api, { getToken } from './api';
import { setBadgeCount, usePushNotificationListeners, type PushPayload } from './push-notifications';
import type { NotificationItem } from '../../packages/shared/src';

// El aviso es el contrato compartido con web y backend (`horse`, `actor`,
// `horse_id`, `ref_id`): se re-exporta para que las pantallas sigan importando
// de acá y no dependan de la ruta del paquete.
export type { NotificationItem };

// El gateway del backend vive en el namespace `/notifications` (igual que la
// web). Antes el móvil se conectaba a la raíz: la conexión quedaba abierta pero
// en un namespace donde nadie emite, así que los avisos en vivo no llegaban
// nunca y la campana solo se enteraba por un push o al reabrir la app.
const WS_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://192.168.1.100:3001/api').replace(/\/api\/?$/, '') + '/notifications';

/** Antigüedad a partir de la cual abrir Avisos o volver a la app vuelve a pedir la lista. */
const VIEJO_MS = 5_000;

/**
 * Un aviso de la lista: el más nuevo de su grupo, con los ids de sus
 * repeticiones escondidas (se marcan y se borran todos juntos).
 */
export type Aviso = { item: NotificationItem; ids: string[]; sinLeer: boolean };

/**
 * Título sin los emojis que el backend ponía adelante ("✅ Solicitud
 * aceptada"): los avisos viejos los siguen trayendo.
 */
const EMOJIS_AL_INICIO = /^(?:[☀-➿⭐⏰️‍]|[\uD83C-\uD83E][\uDC00-\uDFFF])+\s*/;
export function limpiarTitulo(titulo: string): string {
  return titulo.replace(EMOJIS_AL_INICIO, '');
}

/**
 * Un aviso por caballo y por tema (SPEC, decisión 4). El backend todavía
 * puede mandar varios del mismo tema (tres fotos del mismo caballo): en la UI
 * se agrupan por caballo + tipo + registro y se muestra solo el más nuevo. Los
 * avisos viejos sin caballo se agrupan por tipo + título + registro.
 *
 * Vive acá y no en la pantalla porque el número de la campana tiene que contar
 * LO MISMO que se ve en la lista: antes la campana contaba filas crudas (3) y
 * la pantalla mostraba el grupo (1 sin leer).
 */
export function agrupar(lista: NotificationItem[]): Aviso[] {
  const ordenados = [...lista].sort((a, b) => (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at));
  const porClave = new Map<string, Aviso>();
  const salida: Aviso[] = [];
  for (const n of ordenados) {
    const clave = `${n.horse_id ?? limpiarTitulo(n.title)}|${n.type}|${n.ref_id ?? ''}|${n.event_id ?? ''}`;
    const previo = porClave.get(clave);
    if (previo) {
      previo.ids.push(n.id);
      if (!n.read) previo.sinLeer = true;
      continue;
    }
    const aviso: Aviso = { item: n, ids: [n.id], sinLeer: !n.read };
    porClave.set(clave, aviso);
    salida.push(aviso);
  }
  return salida;
}

interface NotificationsContextType {
  /** Avisos sin leer tal como se ven en la lista (agrupados). */
  unread: number;
  notifications: NotificationItem[];
  /** La lista ya agrupada, lista para dibujar. */
  avisos: Aviso[];
  /** Solo la primera carga (todavía no hay nada que mostrar). Los refrescos posteriores son silenciosos. */
  loading: boolean;
  isError: boolean;
  refresh: () => Promise<void>;
  /** Refresca en segundo plano si el último dato tiene más de `ms` (al abrir Avisos, al volver a la app). */
  refreshIfStale: (ms?: number) => void;
  markAllRead: () => Promise<void>;
  markOneRead: (id: string) => Promise<void>;
  /** Marca leídos varios avisos en UN pedido. Optimista. */
  markRead: (ids: string[]) => Promise<void>;
  /** Borra el aviso. Optimista: sale de la lista al instante y vuelve si el servidor falla. */
  removeOne: (id: string) => Promise<void>;
  /** Borra varios (un aviso y sus repeticiones) con un solo cambio de pantalla. */
  removeMany: (ids: string[]) => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextType>({
  unread: 0,
  notifications: [],
  avisos: [],
  loading: false,
  isError: false,
  refresh: async () => {},
  refreshIfStale: () => {},
  markAllRead: async () => {},
  markOneRead: async () => {},
  markRead: async () => {},
  removeOne: async () => {},
  removeMany: async () => {},
});

/** ¿El aviso que llegó es el mismo que ya se estaba mostrando? */
function mismoAviso(a: NotificationItem, b: NotificationItem): boolean {
  return a.read === b.read && a.type === b.type && a.title === b.title && a.message === b.message
    && a.created_at === b.created_at && a.updated_at === b.updated_at
    && a.horse_id === b.horse_id && a.ref_id === b.ref_id && a.event_id === b.event_id
    && a.horse?.name === b.horse?.name && a.horse?.image_url === b.horse?.image_url
    && a.actor?.name === b.actor?.name;
}

/**
 * Mezcla la respuesta del servidor con lo que hay en pantalla conservando los
 * objetos que no cambiaron. Si no cambió nada devuelve la MISMA lista: React
 * no re-renderiza y un refresco en segundo plano sale gratis (el contexto lo
 * usan la barra de pestañas y todas las pantallas con campana).
 */
function fusionar(prev: NotificationItem[], data: NotificationItem[]): NotificationItem[] {
  const porId = new Map(prev.map((n) => [n.id, n]));
  let igual = prev.length === data.length;
  const salida = data.map((n, i) => {
    const viejo = porId.get(n.id);
    const item = viejo && mismoAviso(viejo, n) ? viejo : n;
    if (item !== prev[i]) igual = false;
    return item;
  });
  return igual ? prev : salida;
}

/** Mapea un payload push a una ruta interna. Centralizado para test/maintenance. */
function deepLinkFor(payload: PushPayload): string | null {
  if (payload.deepLink && typeof payload.deepLink === 'string') return payload.deepLink;
  // Cubre los 17 tipos de `NotificationKind` (packages/shared). Un push trae
  // poco contexto (no viene `horse_id` ni `ref_id`), así que se abre la
  // sección; el detalle exacto se resuelve desde la lista de avisos.
  switch (payload.type) {
    case 'event_created':
      return '/eventos';
    case 'health_reminder':
      return '/(tabs)/caballos?atencion=1';
    case 'appointment_reminder':
      return '/(tabs)/agenda';
    case 'invitation_received':
      return payload.token ? `/invitacion/${payload.token}` : '/organizacion';
    case 'invitation_accepted':
    case 'join_request':
    case 'join_approved':
    case 'join_rejected':
      return '/organizacion';
    case 'boarding_request':
      // Solicitudes de pensión no está en la v1: el push abre Avisos.
      return '/notificaciones';
    case 'boarding_accepted':
    case 'boarding_rejected':
      return '/(tabs)/caballos';
    case 'contract_signed':
    case 'contract_rejected':
      return '/contratos';
    case 'bill_created':
    case 'bill_disputed':
      return '/facturacion';
    case 'activity_photo':
    case 'routine_filled':
      return '/supervision';
    default:
      return '/notificaciones';
  }
}

export function NotificationsProvider({ children, userId }: { children: React.ReactNode; userId?: string }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  /** Ya hubo una respuesta (buena o mala) para este usuario. */
  const [cargado, setCargado] = useState(false);
  const [isError, setIsError] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  // La lista y el usuario al día para los callbacks, sin que cambien de
  // identidad con cada aviso (si cambian, cambia el contexto entero).
  const listaRef = useRef(notifications);
  listaRef.current = notifications;
  const usuarioRef = useRef(userId);
  usuarioRef.current = userId;

  // Coordinación entre el refresco y los cambios optimistas (leer, borrar):
  const enVuelo = useRef<Promise<void> | null>(null); // un solo GET a la vez
  const ultimaCarga = useRef(0);
  const cambios = useRef(0);    // sube con cada cambio optimista
  const pendientes = useRef(0); // cambios optimistas todavía sin respuesta
  const repetir = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ─── Cargar la lista desde el backend ───
  // Silencioso: lo que hay en pantalla se sigue viendo mientras viaja. Varias
  // llamadas juntas (foco + push + socket) comparten el mismo pedido.
  const refresh = useCallback((): Promise<void> => {
    if (!userId) return Promise.resolve();
    if (enVuelo.current) return enVuelo.current;
    const pedido = (async () => {
      try {
        for (let intento = 0; intento < 3; intento++) {
          const version = cambios.current;
          const { data } = await api.get<NotificationItem[]>('/notifications');
          if (usuarioRef.current !== userId) return;
          // Hubo un "leído" o un borrado mientras viajaba: esta respuesta puede
          // ser anterior y lo desharía en pantalla (el aviso volvía a "sin leer"
          // y el número de la campana subía de nuevo). Se descarta y se repite.
          if (pendientes.current > 0) { repetir.current = true; return; }
          if (version !== cambios.current) continue;
          ultimaCarga.current = Date.now();
          setNotifications((prev) => fusionar(prev, data));
          setIsError(false);
          // El servidor corta el socket si el token venció; el GET de recién ya
          // lo renovó, así que se puede volver a conectar.
          const s = socketRef.current;
          if (s && !s.connected && AppState.currentState === 'active') s.connect();
          return;
        }
      } catch {
        if (usuarioRef.current === userId) setIsError(true);
      } finally {
        if (usuarioRef.current === userId) setCargado(true);
      }
    })().finally(() => { enVuelo.current = null; });
    enVuelo.current = pedido;
    return pedido;
  }, [userId]);

  const refreshIfStale = useCallback((ms: number = VIEJO_MS) => {
    if (Date.now() - ultimaCarga.current >= ms) void refresh();
  }, [refresh]);

  useEffect(() => {
    enVuelo.current = null;
    ultimaCarga.current = 0;
    setNotifications([]);
    setCargado(false);
    setIsError(false);
    if (userId) void refresh();
  }, [userId, refresh]);

  // ─── Socket.io: avisos en tiempo real cuando la app está abierta ───
  useEffect(() => {
    if (!userId) return;

    const s = io(WS_URL, {
      transports: ['websocket'],
      // Función y no valor fijo: cada reconexión manda el token vigente. Con el
      // token del arranque, al vencer (se renueva solo por la API) el servidor
      // rechazaba todas las reconexiones.
      auth: (cb) => { void getToken().then((token) => cb({ token: token ?? '' }), () => cb({ token: '' })); },
      reconnection: true,
      autoConnect: AppState.currentState === 'active',
    });

    s.on('notification', (n: NotificationItem) => {
      // Aparece ya (alta, o un aviso de tema que volvió a "sin leer")…
      setNotifications((prev) => {
        const previo = prev.find((x) => x.id === n.id);
        const item: NotificationItem = {
          ...previo,
          ...n,
          horse: n.horse ?? previo?.horse ?? null,
          actor: n.actor ?? previo?.actor ?? null,
        };
        return previo ? prev.map((x) => (x.id === n.id ? item : x)) : [item, ...prev];
      });
      // …y enseguida se pide la lista: el socket manda la fila cruda, sin el
      // caballo ni quién lo originó. Agrupado por si llegan varios juntos.
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => { void refresh(); }, 600);
    });

    socketRef.current = s;

    // El backend solo manda push si te ve desconectado del socket. Si la app
    // queda en segundo plano con el socket vivo, el servidor cree que estás
    // mirando y no manda nada: la notificación no llega nunca. Por eso soltamos
    // la conexión al salir de primer plano y la recuperamos al volver.
    // Al volver además se pide la lista: lo que llegó por push con la app
    // suspendida no pasó por acá y la campana quedaba con el número viejo.
    const onAppState = (estado: AppStateStatus) => {
      if (estado === 'active') {
        s.connect();
        refreshIfStale();
      } else {
        s.disconnect();
      }
    };
    const sub = AppState.addEventListener('change', onAppState);

    return () => {
      sub.remove();
      if (temporizador.current) clearTimeout(temporizador.current);
      s.off();
      s.disconnect();
      socketRef.current = null;
    };
  }, [userId, refresh, refreshIfStale]);

  // ─── Push notifications (FCM/APNS via Expo) ───
  usePushNotificationListeners({
    // Llega push con app abierta: refrescar la lista para que aparezca el unread
    onReceived: () => {
      void refresh();
    },
    // El usuario tapeó la notificación → deep-link.
    // No se limpia el badge acá: tocar UN push no deja leídos los demás. El
    // número del ícono sigue siempre al total sin leer (efecto de abajo) y
    // baja solo cuando un aviso se marca leído.
    onResponse: (payload) => {
      const target = deepLinkFor(payload);
      if (target) {
        // `navigate` y no `push`: si esa pantalla ya está abierta se vuelve a
        // ella en vez de apilar otra copia (y que "atrás" muestre lo mismo).
        router.navigate(target as never);
      }
      void refresh();
    },
  });

  /**
   * Cambio optimista: la pantalla cambia ya y el pedido viaja atrás. Si falla,
   * o si un refresco se descartó mientras tanto, al terminar se pide la lista
   * para quedar igual que el servidor.
   */
  const mutar = useCallback(async (
    optimista: (prev: NotificationItem[]) => NotificationItem[],
    pedido: () => Promise<unknown>,
  ) => {
    cambios.current += 1;
    pendientes.current += 1;
    setNotifications(optimista);
    try {
      await pedido();
    } catch {
      repetir.current = true;
    } finally {
      pendientes.current -= 1;
    }
    if (pendientes.current === 0 && repetir.current) {
      repetir.current = false;
      await refresh();
    }
  }, [refresh]);

  // ─── markRead: uno o varios avisos leídos en UN solo PATCH ───
  const markRead = useCallback(async (ids: string[]) => {
    const quiero = new Set(ids);
    const sinLeer = listaRef.current.filter((n) => quiero.has(n.id) && !n.read).map((n) => n.id);
    if (!sinLeer.length) return;
    const marcar = new Set(sinLeer);
    await mutar(
      (prev) => prev.map((n) => (marcar.has(n.id) && !n.read ? { ...n, read: true } : n)),
      () => api.patch('/notifications/read', { id: sinLeer }),
    );
  }, [mutar]);

  const markOneRead = useCallback((id: string) => markRead([id]), [markRead]);

  const markAllRead = useCallback(
    () => markRead(listaRef.current.map((n) => n.id)),
    [markRead],
  );

  // ─── removeMany: borrar un aviso y sus repeticiones (deslizar → Eliminar) ───
  const removeMany = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    const fuera = new Set(ids);
    await mutar(
      (prev) => prev.filter((n) => !fuera.has(n.id)),
      () => Promise.all(ids.map((id) => api.delete(`/notifications/${id}`))),
    );
  }, [mutar]);

  const removeOne = useCallback((id: string) => removeMany([id]), [removeMany]);

  const avisos = useMemo(() => agrupar(notifications), [notifications]);
  const unread = useMemo(() => avisos.filter((a) => a.sinLeer).length, [avisos]);

  // ─── Badge: el número del ícono sigue al total sin leer ───
  // El backend lo manda con cada push (para cuando la app está cerrada); acá lo
  // mantenemos al día mientras está abierta, para que baje al leer. Solo con
  // datos del servidor: sin sesión o si la carga falló no se pisa con un 0.
  useEffect(() => {
    if (!userId || !cargado || isError) return;
    void setBadgeCount(unread);
  }, [userId, cargado, isError, unread]);

  const loading = !!userId && !cargado && notifications.length === 0;

  // Valor estable: solo cambia cuando cambian los avisos, no en cada render
  // del provider (si no, todas las pantallas que lo usan se re-renderizan).
  const value = useMemo(
    () => ({
      unread, notifications, avisos, loading, isError,
      refresh, refreshIfStale, markAllRead, markOneRead, markRead, removeOne, removeMany,
    }),
    [unread, notifications, avisos, loading, isError,
      refresh, refreshIfStale, markAllRead, markOneRead, markRead, removeOne, removeMany],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationsContext);
}
