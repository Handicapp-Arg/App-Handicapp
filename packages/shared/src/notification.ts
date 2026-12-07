/** Espejo de `NotificationType` en `backend/src/notifications/notification.entity.ts`. */
export type NotificationKind =
  | 'event_created'
  | 'health_reminder'
  | 'appointment_reminder'
  | 'bill_created'
  | 'bill_disputed'
  | 'boarding_request'
  | 'boarding_accepted'
  | 'boarding_rejected'
  | 'invitation_received'
  | 'invitation_accepted'
  | 'join_request'
  | 'join_approved'
  | 'join_rejected'
  | 'contract_signed'
  | 'contract_rejected'
  | 'activity_photo'
  | 'routine_filled'
  /** Módulo reproductivo del haras: servicio, control, parto, avisos de parto. */
  | 'reproduccion';

/** Un aviso como lo devuelve `GET /notifications`. Espejo de `NotificationRow` en el backend. */
export interface NotificationItem {
  id: string;
  type: NotificationKind | string;
  title: string;
  message: string;
  read: boolean;
  recipient_id: string;
  event_id: string | null;
  actor_id: string | null;
  /** El caballo del que habla el aviso, para mostrar su foto y abrir su ficha. */
  horse_id: string | null;
  /** Lo que el aviso pide resolver (factura, solicitud, invitación, contrato). Qué es lo dice `type`. */
  ref_id: string | null;
  created_at: string;
  /**
   * Último cambio relevante. Los avisos de tema (salud, vencimientos, rutina)
   * son uno por caballo y se actualizan: mostrar esta fecha, no `created_at`.
   */
  updated_at?: string;
  horse: { id: string; name: string; image_url: string | null } | null;
  actor: { id: string; name: string } | null;
}
