import { ICONO_CABALLO as I } from '../../../../packages/shared/src/icono-caballo';

/** Dibujo del caballo de HandicApp ("crin al viento"), para meter dentro de un <svg viewBox="0 0 24 24">. */
export function TrazosCaballo() {
  const { cx, cy, rx, ry, rotacion } = I.ojo;
  return (
    <>
      {I.crin.map((d) => <path key={d} d={d} fill="currentColor" />)}
      <path d={I.cabeza} fill="none" stroke="currentColor" strokeWidth={I.grosorCabeza} strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${rotacion} ${cx} ${cy})`} fill="currentColor" />
      <path d={I.ollar} fill="none" stroke="currentColor" strokeWidth={I.grosorOllar} strokeLinecap="round" />
    </>
  );
}
