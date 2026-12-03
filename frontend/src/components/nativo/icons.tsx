/**
 * Íconos del sistema "Nativo": rellenos, estilo SF Symbols, viewBox 24×24.
 * Se usan en la barra de pestañas, el menú lateral y los tiles de color.
 * Todos toman `currentColor` y son decorativos (aria-hidden).
 */

type P = { size?: number; className?: string; strokeWidth?: number; 'aria-hidden'?: boolean };

function Svg({ size = 24, className, children }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}

/** Cabeza de caballo de HandicApp (propia, rellena). Path de caballo-icono.txt. */
export const CABALLO_PATH =
  'M13.8 1.4 15.2 3.9 16.8 2.1 17.2 5C19.5 6.7 20.7 9.7 20.9 13.6L21 22H13.6C13.5 18.6 12.6 16.4 11.4 14.6 10.6 15.6 9.4 16.3 8 16.6L5.4 17.8C3.8 18.4 2.4 17.2 2.6 15.6 2.7 14.8 3.1 14.2 3.6 13.6L7.4 8.6C8.8 6.8 10.5 5.2 12.5 4.5Z M10.9 8.3a.95.95 0 1 0 0 .01Z M4.5 15.7a.6.6 0 1 0 0 .01Z';

export function IconCaballo(p: P) {
  return <Svg {...p}><path fillRule="evenodd" clipRule="evenodd" d={CABALLO_PATH} /></Svg>;
}

/** sun.max.fill */
export function IconHoy(p: P) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="4.6" />
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 2.2v2.1M12 19.7v2.1M2.2 12h2.1M19.7 12h2.1M5.07 5.07l1.49 1.49M17.44 17.44l1.49 1.49M5.07 18.93l1.49-1.49M17.44 6.56l1.49-1.49" />
      </g>
    </Svg>
  );
}

/** calendar (relleno con grilla) */
export function IconAgenda(p: P) {
  return (
    <Svg {...p}>
      <path fillRule="evenodd" clipRule="evenodd" d="M7 2.5a1 1 0 0 1 1 1V4h8v-.5a1 1 0 1 1 2 0V4h.5A3.5 3.5 0 0 1 22 7.5v11a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 18.5v-11A3.5 3.5 0 0 1 5.5 4H6v-.5a1 1 0 0 1 1-1ZM4 9.5v9A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-9H4Zm3 2h2v2H7v-2Zm4 0h2v2h-2v-2Zm4 0h2v2h-2v-2Zm-8 4h2v2H7v-2Zm4 0h2v2h-2v-2Z" />
    </Svg>
  );
}

/** person.crop.circle.fill */
export function IconPerfil(p: P) {
  return (
    <Svg {...p}>
      <path fillRule="evenodd" clipRule="evenodd" d="M12 1.8C6.37 1.8 1.8 6.37 1.8 12S6.37 22.2 12 22.2 22.2 17.63 22.2 12 17.63 1.8 12 1.8Zm0 4.4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2Zm0 14.1a8.27 8.27 0 0 1-6.3-2.9c1.2-1.8 3.6-2.9 6.3-2.9s5.1 1.1 6.3 2.9a8.27 8.27 0 0 1-6.3 2.9Z" />
    </Svg>
  );
}

export function IconPlus(p: P) {
  return (
    <Svg {...p}>
      <path d="M12 4.5v15M4.5 12h15" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/** bell.fill */
export function IconCampana(p: P) {
  return (
    <Svg {...p}>
      <path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5v3.6l-1.7 2.9A1 1 0 0 0 4.7 17h14.6a1 1 0 0 0 .9-1.5l-1.7-2.9V9A6.5 6.5 0 0 0 12 2.5Zm-2.8 16a2.9 2.9 0 0 0 5.6 0H9.2Z" />
    </Svg>
  );
}

/** gauge.with.needle.fill (Panel superadmin) */
export function IconPanel(p: P) {
  return (
    <Svg {...p}>
      <path fillRule="evenodd" clipRule="evenodd" d="M12 2.5A9.5 9.5 0 0 0 2.5 12a9.4 9.4 0 0 0 2.2 6.1 1 1 0 0 0 .77.36h13.06a1 1 0 0 0 .77-.36A9.4 9.4 0 0 0 21.5 12 9.5 9.5 0 0 0 12 2.5Zm4.36 5.9-3.2 4.73a1.6 1.6 0 1 1-2.13-1.8l4.62-3.6a.5.5 0 0 1 .71.67ZM6 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm2-5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm5-2a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm7 7a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z" />
    </Svg>
  );
}

/** building.2.fill (Organizaciones) */
export function IconOrganizaciones(p: P) {
  return (
    <Svg {...p}>
      <path fillRule="evenodd" clipRule="evenodd" d="M4.5 2.5h8A1.5 1.5 0 0 1 14 4v17.5H3V4a1.5 1.5 0 0 1 1.5-1.5Zm1.5 4v2h2v-2H6Zm3.5 0v2h2v-2h-2ZM6 10.5v2h2v-2H6Zm3.5 0v2h2v-2h-2ZM6 14.5v2h2v-2H6Zm3.5 0v2h2v-2h-2ZM15.5 8h4A1.5 1.5 0 0 1 21 9.5v12h-5.5V8Zm1.5 3v2h2v-2h-2Zm0 4v2h2v-2h-2Z" />
    </Svg>
  );
}

/** creditcard.fill (Planes) */
export function IconPlanes(p: P) {
  return (
    <Svg {...p}>
      <path fillRule="evenodd" clipRule="evenodd" d="M2 7.5A3 3 0 0 1 5 4.5h14a3 3 0 0 1 3 3V8H2v-.5ZM2 10.5h20v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-6Zm3 4.5a1 1 0 0 1 1-1h4a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1Z" />
    </Svg>
  );
}

/** lock.shield.fill (Permisos) */
export function IconPermisos(p: P) {
  return (
    <Svg {...p}>
      <path fillRule="evenodd" clipRule="evenodd" d="M12 1.8 4 4.8v6.1c0 5 3.4 9.4 8 11.3 4.6-1.9 8-6.3 8-11.3V4.8l-8-3Zm-2 8.2V9a2 2 0 1 1 4 0v1h.2a.8.8 0 0 1 .8.8v4.4a.8.8 0 0 1-.8.8H9.8a.8.8 0 0 1-.8-.8v-4.4a.8.8 0 0 1 .8-.8h.2Zm1.2 0h1.6V9a.8.8 0 1 0-1.6 0v1Z" />
    </Svg>
  );
}

/** chevron.right (9×15) para filas de lista */
export function Chevron({ className }: { className?: string }) {
  return (
    <svg width="9" height="15" viewBox="0 0 9 15" fill="none" className={className} aria-hidden="true">
      <path d="M1.5 1.5 7.5 7.5l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** chevron.left para el botón atrás */
export function ChevronAtras({ className }: { className?: string }) {
  return (
    <svg width="11" height="19" viewBox="0 0 11 19" fill="none" className={className} aria-hidden="true">
      <path d="M9 2 2 9.5 9 17" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** ellipsis (menú "Más") */
export function IconMas(p: P) {
  return (
    <Svg {...p}>
      <circle cx="5.5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="18.5" cy="12" r="2" />
    </Svg>
  );
}

/** pencil (Editar) */
export function IconLapiz(p: P) {
  return (
    <Svg {...p}>
      <path d="M16.6 3.3a2.3 2.3 0 0 1 3.2 0l.9.9a2.3 2.3 0 0 1 0 3.2L9.4 18.7l-5 1.3a.5.5 0 0 1-.6-.6l1.3-5L16.6 3.3Z" />
    </Svg>
  );
}

/** checkmark (tilde) */
export function IconTilde({ size = 24, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5 12.5 10 17.5 19 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
