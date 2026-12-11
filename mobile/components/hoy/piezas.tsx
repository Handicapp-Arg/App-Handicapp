import { useMemo, type ReactElement, type ReactNode } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Bell, FileText, Syringe, Check, ArrowUpRight } from 'lucide-react-native';

import { Row, Card, GlassButton, CountBadge, PhotoChip, IconTile, Button, HorseGlyph, ios, ui } from '../ui';
import { AppImage } from '../AppImage';
import { Avatar } from '../Avatar';
import { PressableScale } from '../PressableScale';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { diaLargo, textoEdad } from '../../lib/fechas';
import { formatMoney } from '../../lib/currency';
import { useRutinasDelDia, CATEGORIAS, type CategoriaTarea, type RutinaDelDia } from '../../hooks/use-rutina';
import { BarrasRutina } from '../gestion/BarrasRutina';
import { TileTipo, useRotuloTipo } from './tipos';
import { diaCorto, hojaCalendario, mayuscula } from './formato';
import type { Horse, Event, HoyAtencion, HoyAtencionFila } from '../../../packages/shared/src';

/* ───────────────────────── Barra propia + título ───────────────────────── */

/**
 * Barra de Hoy (sin header nativo): campana de vidrio con el número de avisos
 * y el avatar con iniciales que lleva a Perfil. A la izquierda la fecha, chica,
 * y debajo el saludo en Archivo grande ("Hola, Alejo").
 */
export function HoyBarra({ nombre, unread, subtitulo, nombreCompleto = false }: {
  nombre?: string | null;
  unread: number;
  subtitulo?: string;
  /** Saludar con el nombre entero (un establecimiento no tiene "primer nombre"). */
  nombreCompleto?: boolean;
}) {
  const router = useRouter();
  const { c } = useTheme();
  const fecha = mayuscula(diaLargo(new Date().toISOString()));
  const saludo = textoSaludo(nombre, nombreCompleto);
  return (
    <View>
      <View style={st.barra}>
        <View>
          <GlassButton
            onPress={() => nav.abrir(router, Routes.notificaciones)}
            accessibilityLabel={unread > 0 ? `Avisos, ${unread} sin leer` : 'Avisos'}
          >
            <Bell size={21} color={c.text} strokeWidth={2.2} fill={c.text} />
          </GlassButton>
          <CountBadge count={unread} style={[st.badgeCampana, { borderColor: c.bg }]} />
        </View>
        <Pressable
          onPress={() => { haptic.selection(); router.navigate('/(tabs)/perfil' as never); }}
          accessibilityRole="button"
          accessibilityLabel="Tu perfil"
          hitSlop={4}
        >
          <Avatar name={nombre} size={44} />
        </Pressable>
      </View>
      {/* La fecha, chica, a la altura de los botones de la barra. */}
      <View style={st.fecha} pointerEvents="none">
        <Text style={[ios.footnote, st.fechaTexto, { color: c.textMuted }]} numberOfLines={1}>
          {subtitulo ? `${fecha} · ${subtitulo}` : fecha}
        </Text>
      </View>
      <View style={st.titulo}>
        <Text
          style={[ios.largeTitle, { color: c.text }]}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {saludo}
        </Text>
      </View>
    </View>
  );
}

/** "Hola, Alejo": el primer nombre; el establecimiento va con el nombre entero. */
function textoSaludo(nombre: string | null | undefined, completo: boolean): string {
  const limpio = nombre?.trim();
  if (!limpio) return 'Hola';
  if (completo) return `Hola, ${limpio}`;
  // "Dr. Pablo Díaz" saluda "Hola, Pablo": el tratamiento no es un nombre.
  const partes = limpio.split(/\s+/).filter((p) => !/^(dr|dra|ing|lic|sr|sra|mv)\.?$/i.test(p));
  return `Hola, ${partes[0] ?? limpio}`;
}

/* ───────────────────────── Tarjeta de estado ───────────────────────── */

export type DatoEstado = { label: string; valor: string; onPress?: () => void };

/**
 * La tarjeta principal de Hoy: UNA por pantalla, invertida (negra con texto
 * blanco; en oscuro, blanca con texto negro: `c.brand` / `c.onBrand`), con lo
 * más importante del día para ese rol. Un número grande o una frase corta,
 * y abajo hasta tres datos chicos. El marrón es solo el punto del rótulo.
 */
export function TarjetaEstado({
  rotulo, numero, sufijo, titulo, datos, children, onPress, accessibilityLabel,
}: {
  rotulo: string;
  /** Número hero ("2", "10"). Sin número, `titulo` pasa a ser el hero ("Todo al día"). */
  numero?: string;
  /** Al lado del número, más chico: "de 21". */
  sufijo?: string;
  titulo?: string;
  datos?: DatoEstado[];
  /** Contenido propio debajo del hero (las barras de la rutina). */
  children?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const fg = c.onBrand;
  const cuerpo = (
    <>
      <View style={st.estadoRotulo}>
        <View style={[st.estadoPunto, { backgroundColor: c.sel }]} />
        <Text style={[ios.footnote, st.estadoRotuloTexto, { color: fg }]} numberOfLines={1}>{rotulo}</Text>
        {onPress ? <ArrowUpRight size={20} color={fg} strokeWidth={2.2} style={st.tenue} /> : null}
      </View>

      {numero != null ? (
        <View>
          <Text style={[ios.largeTitle, st.estadoNumero, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>
            {numero}
            {sufijo ? <Text style={[ios.title2, st.estadoSufijo, { color: fg }]}> {sufijo}</Text> : null}
          </Text>
          {titulo ? <Text style={[ios.headline, { color: fg }]} numberOfLines={1}>{titulo}</Text> : null}
        </View>
      ) : titulo ? (
        <Text style={[ios.largeTitle, st.estadoFrase, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>{titulo}</Text>
      ) : null}

      {children ? <View style={st.estadoExtra}>{children}</View> : null}

      {datos && datos.length > 0 ? (
        <View style={st.estadoDatos}>
          <View style={[st.estadoLinea, { backgroundColor: fg }]} />
          {datos.map((d) => {
            const dato = (
              <>
                <Text style={[ios.title3, st.estadoValor, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>{d.valor}</Text>
                <Text style={[ios.footnote, st.tenue, { color: fg }]} numberOfLines={1}>{d.label}</Text>
              </>
            );
            return d.onPress ? (
              <Pressable
                key={d.label}
                style={st.estadoDato}
                hitSlop={6}
                onPress={() => { haptic.selection(); d.onPress?.(); }}
                accessibilityRole="button"
                accessibilityLabel={`${d.label}: ${d.valor}`}
              >
                {dato}
              </Pressable>
            ) : (
              <View key={d.label} style={st.estadoDato} accessible accessibilityLabel={`${d.label}: ${d.valor}`}>{dato}</View>
            );
          })}
        </View>
      ) : null}
    </>
  );
  const base = [st.estado, { backgroundColor: c.brand }];
  if (!onPress) return <View style={base} accessibilityLabel={accessibilityLabel}>{cuerpo}</View>;
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={() => { haptic.selection(); onPress(); }}
      style={base}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {cuerpo}
    </PressableScale>
  );
}

/** Tile neutro de ícono: fondo gris del sistema e ícono del color del texto. Un solo color en todo Hoy. */
export function TileMono({ children, size = 44, radius }: { children: ReactNode; size?: number; radius?: number }) {
  const { c } = useTheme();
  return <IconTile color={c.surfaceAlt} size={size} radius={radius ?? Math.round(size * 0.27)}>{children}</IconTile>;
}

/* ───────────────────────── Atención ───────────────────────── */

/** Foto redonda del caballo con el badge rojo "!" abajo a la derecha. */
export function FotoConAlerta({ uri, size = 44 }: { uri: string | null | undefined; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size }}>
      {uri ? (
        <AppImage source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          <HorseGlyph size={size * 0.5} color={c.textFaint} />
        </View>
      )}
      <View style={[st.bang, { backgroundColor: c.sys.red, borderColor: c.surface }]}>
        <Text style={st.bangText}>!</Text>
      </View>
    </View>
  );
}

/** "Influenza vencida desde el 15 sep" a partir de la fila que arma el backend. */
export function textoVencimiento(fila: HoyAtencionFila): string {
  const prefijo = fila.horse_name ? `${fila.horse_name}, ` : '';
  const que = prefijo && fila.titulo.startsWith(prefijo) ? fila.titulo.slice(prefijo.length) : fila.titulo;
  if (fila.next_due) return `${que} desde el ${diaCorto(fila.next_due)}`;
  return [que, fila.detalle].filter(Boolean).join(' · ');
}

/** A dónde lleva una fila de Atención (factura → la factura; vacuna → sanidad). */
export function abrirFilaAtencion(router: ReturnType<typeof useRouter>, fila: HoyAtencionFila) {
  if (fila.kind === 'factura' && fila.bill_id) nav.push(router, Routes.factura(fila.bill_id));
  else if (fila.horse_id) nav.push(router, Routes.caballoSanidad(fila.horse_id));
}

/**
 * Filas de "Requiere atención" para meter dentro de un `Section`: vacunas
 * vencidas con la foto del caballo, facturas, "y N más" y la fila de vacunas
 * sin cargar (tiles neutros). `derecha` permite cambiar el chevron por
 * una acción (el veterinario certifica desde acá).
 */
/**
 * El backend arma "Invasor · $ 1.000" (con espacio); en el resto de la app el
 * monto va pegado ("$1.000", `formatMoney`). Se unifica al mostrar.
 */
function montoPegado(texto: string): string {
  return texto.replace(/(US)?\$\s+(?=\d)/g, (_m, us?: string) => `${us ?? ''}$`);
}

export function filasAtencion({
  atencion, router, c, derecha, mostrarSinCargar = true,
}: {
  atencion: HoyAtencion;
  router: ReturnType<typeof useRouter>;
  c: ThemeColors;
  derecha?: (fila: HoyAtencionFila) => ReactNode | undefined;
  mostrarSinCargar?: boolean;
}): ReactElement[] {
  const filas: ReactElement[] = atencion.filas.map((fila) => {
    const esVacuna = fila.kind === 'vacuna';
    const accion = derecha?.(fila);
    return (
      <Row
        key={fila.id}
        title={esVacuna ? (fila.horse_name ?? fila.titulo) : fila.titulo}
        subtitle={esVacuna ? textoVencimiento(fila) : montoPegado(fila.detalle)}
        titleStyle={{ fontWeight: '600' }}
        subtitleStyle={esVacuna ? { color: c.danger } : undefined}
        left={esVacuna
          ? <FotoConAlerta uri={fila.photo_url} />
          : <TileMono><FileText size={22} color={c.text} strokeWidth={2.2} /></TileMono>}
        right={accion}
        chevron={!accion}
        onPress={() => abrirFilaAtencion(router, fila)}
        accessibilityLabel={`${fila.titulo}. ${fila.detalle}`}
      />
    );
  });
  if (atencion.mas > 0) {
    filas.push(
      <Row
        key="mas"
        title={`y ${atencion.mas} más`}
        tinted
        chevron
        onPress={() => nav.push(router, Routes.caballosAtencion)}
      />,
    );
  }
  if (mostrarSinCargar && atencion.sin_cargar_caballos > 0) {
    const n = atencion.sin_cargar_caballos;
    filas.push(
      <Row
        key="sin-cargar"
        title="Vacunas sin cargar"
        subtitle={n === 1 ? 'Falta en 1 caballo' : `Faltan en ${n} caballos`}
        titleStyle={{ fontWeight: '600' }}
        left={<TileMono><Syringe size={22} color={c.text} strokeWidth={2.2} /></TileMono>}
        chevron
        onPress={() => nav.push(router, Routes.caballosSinCargar)}
      />,
    );
  }
  return filas;
}

/** Fila afirmativa cuando no hay nada que atender (no es un vacío: es buena noticia). */
export function FilaAlDia({ texto = 'Sin vacunas vencidas ni facturas pendientes.' }: { texto?: string }) {
  const { c } = useTheme();
  return (
    <Row
      title="Está todo al día"
      subtitle={texto}
      titleStyle={{ fontWeight: '600' }}
      left={<TileMono><Check size={22} color={c.text} strokeWidth={2.6} /></TileMono>}
    />
  );
}

/* ───────────────────────── Tarjetas de caballo ───────────────────────── */

const ANCHO_TARJETA = 172;
const ALTO_TARJETA = 228;

function chipDeSalud(h: Horse): { label: string; tone: 'ok' | 'danger' | 'warn' } | null {
  const s = h.health;
  if (!s) return null;
  if (s.status === 'verde') return { label: 'Al día', tone: 'ok' };
  if (s.status === 'rojo') return { label: s.name ?? 'Vencida', tone: 'danger' };
  if (s.status === 'amarillo') return { label: s.name ?? 'Por vencer', tone: 'warn' };
  return { label: 'Sin cargar', tone: 'warn' };
}

const SEXO_CORTO: Record<string, string> = { hembra: 'Yegua', macho: 'Macho', castrado: 'Castrado' };

function datoCaballo(h: Horse): string {
  const edad = textoEdad(h.birth_date);
  const partes = [
    h.sex ? SEXO_CORTO[h.sex] : null,
    edad ?? h.color,
  ].filter(Boolean);
  return partes.join(' · ');
}

/** Tarjeta foto del caballo: radio 28, degradé abajo, chip de vidrio con el estado. */
export function TarjetaCaballo({ horse, onPress }: { horse: Horse; onPress: () => void }) {
  const { c } = useTheme();
  const chip = chipDeSalud(horse);
  const dato = datoCaballo(horse);
  return (
    <PressableScale
      scaleTo={0.97}
      onPress={() => { haptic.selection(); onPress(); }}
      style={[st.tarjeta, { backgroundColor: c.surfaceAlt }]}
      accessibilityRole="button"
      accessibilityLabel={[horse.name, chip?.label, dato].filter(Boolean).join(', ')}
    >
      {horse.image_url ? (
        <AppImage source={{ uri: horse.image_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#2C2C2E', alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ opacity: 0.35 }}><HorseGlyph size={72} color="#FFFFFF" /></View>
        </View>
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']}
        locations={[0.5, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {chip ? <PhotoChip label={chip.label} tone={chip.tone} style={st.tarjetaChip} /> : null}
      <View style={st.tarjetaPie}>
        <Text style={[ios.title2, { color: '#FFFFFF' }]} numberOfLines={1}>{horse.name}</Text>
        {dato ? <Text style={[ios.footnote, { color: 'rgba(255,255,255,0.85)' }]} numberOfLines={1}>{dato}</Text> : null}
      </View>
    </PressableScale>
  );
}

/** Carrusel horizontal de tarjetas de caballo. */
export function CarruselCaballos({ horses }: { horses: Horse[] }) {
  const router = useRouter();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={st.carrusel}
      decelerationRate="fast"
      snapToInterval={ANCHO_TARJETA + 12}
      snapToAlignment="start"
    >
      {horses.map((h) => (
        <TarjetaCaballo key={h.id} horse={h} onPress={() => nav.push(router, Routes.caballo(h.id))} />
      ))}
    </ScrollView>
  );
}

/* ───────────────────────── Contadores ───────────────────────── */

/** Anillo simple de avance (uso del plan). */
export function Anillo({ valor, color, size = 40, grosor = 6 }: { valor: number; color: string; size?: number; grosor?: number }) {
  const { c } = useTheme();
  const r = (size - grosor) / 2;
  const largo = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, valor));
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surfaceAlt} strokeWidth={grosor} fill="none" />
      {pct > 0 ? (
        <Circle
          cx={size / 2} cy={size / 2} r={r}
          stroke={color} strokeWidth={grosor} fill="none" strokeLinecap="round"
          strokeDasharray={`${largo * pct} ${largo}`}
        />
      ) : null}
    </Svg>
  );
}

/**
 * Tarjeta de contador (Caballos, Gasto, Alertas, Agenda): rótulo + ícono
 * neutro arriba y el número grande abajo. `numeroColor` solo para un estado
 * (alertas en rojo). La bajada es opcional y de una línea.
 */
export function Contador({
  rotulo, icono, numero, sufijo, bajada, numeroColor, onPress, accessibilityLabel,
}: {
  rotulo: string;
  icono?: ReactNode;
  numero: string;
  sufijo?: string;
  bajada?: ReactNode;
  numeroColor?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  return (
    <Card style={st.contador} onPress={onPress}>
      <View style={st.contadorHead} accessibilityLabel={accessibilityLabel}>
        <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600', flex: 1 }]} numberOfLines={1}>{rotulo}</Text>
        {icono}
      </View>
      <View>
        <Text style={[ios.bigNumber, { color: numeroColor ?? c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {numero}
          {sufijo ? <Text style={{ fontSize: 17, fontWeight: '600', letterSpacing: -0.4, color: c.textFaint }}> {sufijo}</Text> : null}
        </Text>
        {bajada ? (typeof bajada === 'string'
          ? <Text style={[ios.footnote, { color: c.textMuted, marginTop: 2 }]} numberOfLines={1}>{bajada}</Text>
          : bajada) : null}
      </View>
    </Card>
  );
}

/** Ícono neutro de 36 para los contadores (gris del sistema, ícono del color del texto). */
export function IconoMono({ children }: { children: ReactNode }) {
  return <TileMono size={36} radius={18}>{children}</TileMono>;
}

/** Monto completo, sin abreviar: "$15.100", "$1.490.000" (el contador lo achica si no entra). */
export function montoCompleto(n: number | null | undefined): string {
  return formatMoney(n ?? 0, 'ARS');
}

/* ───────────────────────── Agenda ───────────────────────── */

/** Mini hoja de calendario (JUE / 3) del renglón "Agenda de hoy". */
export function HojaCalendario({ size = 44 }: { size?: number }) {
  const { c } = useTheme();
  const { dia, numero } = hojaCalendario();
  return (
    <View style={[st.hoja, { width: size, height: size, borderColor: c.border, backgroundColor: c.isDark ? c.elevated : c.surface }]}>
      <Text style={[st.hojaDia, { color: c.textMuted }]}>{dia}</Text>
      <Text style={[st.hojaNumero, { color: c.text }]}>{numero}</Text>
    </View>
  );
}

/** Tarjeta "Agenda de hoy" cuando no hay turnos: hoja de calendario + "Agendar". */
export function AgendaVacia({ puedeAgendar = true }: { puedeAgendar?: boolean }) {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <Card style={st.agenda} onPress={() => nav.push(router, Routes.inicioAgenda)}>
      <HojaCalendario />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[ios.headline, { color: c.text }]} numberOfLines={1}>Sin turnos hoy</Text>
      </View>
      {puedeAgendar ? (
        <Button small kind="secondary" title="Agendar" onPress={() => nav.push(router, Routes.agendaNuevo)} />
      ) : null}
    </Card>
  );
}

/* ───────────────────────── Actividad ───────────────────────── */

/** Fila de evento con tile de categoría: título, "Tipo · Caballo" y fecha (o monto + fecha). */
export function FilaEvento({ e, onPress, extra }: { e: Event; onPress: () => void; extra?: string }) {
  const { c } = useTheme();
  const rotulo = useRotuloTipo();
  const bajada = [rotulo(e.type), e.horse?.name, extra].filter(Boolean).join(' · ');
  const fecha = diaCorto(e.date);
  return (
    <Row
      title={e.description || rotulo(e.type)}
      subtitle={bajada}
      subtitleStyle={ios.footnote}
      minHeight={60}
      left={<TileTipo tipo={e.type} mono />}
      right={e.amount != null ? (
        <View style={st.montoCol}>
          <Text style={[ios.subhead, st.monto, { color: c.text }]}>{formatMoney(e.amount, e.currency ?? 'ARS')}</Text>
          <Text style={[ios.footnote, { color: c.textMuted }]}>{fecha}</Text>
        </View>
      ) : (
        <Text style={[ios.subhead, { color: c.textMuted, marginLeft: 8 }]}>{fecha}</Text>
      )}
      onPress={onPress}
      accessibilityLabel={`${bajada}. ${e.description}. ${fecha}`}
    />
  );
}

/* ───────────────────────── Rutinas (barras) ───────────────────────── */

export type ResumenRutinas = {
  hechas: number;
  total: number;
  porCategoria: Record<CategoriaTarea, { hechas: number; total: number }>;
  porCaballo: { horse: Horse; rutina: RutinaDelDia | undefined }[];
  cargando: boolean;
};

/** Suma las rutinas de hoy de varios caballos (mismo hook que el peón y Supervisión). */
export function useResumenRutinas(horses: Horse[] | undefined): ResumenRutinas {
  const lista = horses ?? [];
  const ids = useMemo(() => lista.map((h) => h.id), [lista]);
  const consultas = useRutinasDelDia(ids);
  return useMemo(() => {
    const porCategoria = {
      comida: { hechas: 0, total: 0 },
      cuidados: { hechas: 0, total: 0 },
      trabajo: { hechas: 0, total: 0 },
    } as ResumenRutinas['porCategoria'];
    let hechas = 0;
    let total = 0;
    const porCaballo = lista.map((horse, i) => {
      const rutina = consultas[i]?.data;
      for (const t of rutina?.tareas ?? []) {
        porCategoria[t.categoria].total += 1;
        total += 1;
        if (t.hecha) { porCategoria[t.categoria].hechas += 1; hechas += 1; }
      }
      return { horse, rutina };
    });
    return { hechas, total, porCategoria, porCaballo, cargando: consultas.some((q) => q.isLoading) };
  }, [lista, consultas]);
}

/**
 * Tarjeta "Rutina de hoy": la tarjeta de estado (negra) con "10 de 21" y las
 * tres barras rotuladas (Comida 8 de 12…). Mientras cargan las rutinas se ve
 * la misma silueta con "—", sin saltos.
 */
export function TarjetaRutinas({ resumen, onPress }: { resumen: ResumenRutinas; onPress?: () => void }) {
  const { c } = useTheme();
  const sinDatos = resumen.cargando && resumen.total === 0;
  const valores = CATEGORIAS
    .map((cat) => ({ key: cat.key, label: cat.label, ...resumen.porCategoria[cat.key] }))
    .filter((v) => sinDatos || v.total > 0);
  return (
    <TarjetaEstado
      rotulo="Rutina de hoy"
      numero={sinDatos ? '—' : String(resumen.hechas)}
      sufijo={sinDatos ? undefined : `de ${resumen.total}`}
      onPress={onPress}
      accessibilityLabel={sinDatos ? 'Rutina de hoy' : `Rutina de hoy: ${resumen.hechas} de ${resumen.total} tareas hechas`}
    >
      <BarrasRutina valores={valores} color={c.onBrand} cargando={sinDatos} />
    </TarjetaEstado>
  );
}


const st = StyleSheet.create({
  barra: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10, paddingHorizontal: ui.inset },
  badgeCampana: { position: 'absolute', top: 2, right: 1, borderWidth: 2, minWidth: 20, height: 20, borderRadius: 10 },
  // La fecha comparte renglón con la campana y el avatar (2 × 44 + separación + margen).
  fecha: { position: 'absolute', left: 20, right: 132, top: 0, height: 52, justifyContent: 'center' },
  fechaTexto: { fontWeight: '600' },
  titulo: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 16 },
  estado: { borderRadius: ui.groupRadius, padding: 20, gap: 14 },
  estadoRotulo: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 20 },
  estadoPunto: { width: 8, height: 8, borderRadius: 4 },
  estadoRotuloTexto: { flex: 1, fontWeight: '600', opacity: 0.72 },
  estadoNumero: { fontSize: 56, lineHeight: 60, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  estadoSufijo: { fontWeight: '600', opacity: 0.6 },
  estadoFrase: { paddingVertical: 4 },
  estadoExtra: { marginTop: 2 },
  estadoDatos: { flexDirection: 'row', gap: 16, paddingTop: 14 },
  estadoLinea: { position: 'absolute', left: 0, right: 0, top: 0, height: StyleSheet.hairlineWidth, opacity: 0.28 },
  estadoDato: { flex: 1, minWidth: 0 },
  estadoValor: { fontVariant: ['tabular-nums'] },
  tenue: { opacity: 0.6 },
  bang: {
    position: 'absolute', right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  bangText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', lineHeight: 12 },
  tarjeta: { width: ANCHO_TARJETA, height: ALTO_TARJETA, borderRadius: 28, overflow: 'hidden' },
  tarjetaChip: { position: 'absolute', top: 10, left: 10 },
  tarjetaPie: { position: 'absolute', left: 16, right: 16, bottom: 14 },
  carrusel: { gap: 12, paddingHorizontal: ui.inset },
  contador: { flex: 1, gap: 14, justifyContent: 'space-between' },
  contadorHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 36 },
  hoja: { borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  hojaDia: { fontSize: 9, lineHeight: 11, fontWeight: '700', letterSpacing: 0.4 },
  hojaNumero: { fontSize: 20, lineHeight: 22, fontWeight: '600', letterSpacing: -0.4 },
  agenda: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 14 },
  montoCol: { alignItems: 'flex-end', marginLeft: 8 },
  monto: { fontWeight: '600', fontVariant: ['tabular-nums'] },
});
