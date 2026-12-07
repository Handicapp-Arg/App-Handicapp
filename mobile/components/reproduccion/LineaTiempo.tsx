import { useState, type ReactNode } from 'react';
import { View, Text, StyleSheet, Pressable, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, MoreHorizontal } from 'lucide-react-native';

import { Button, ProgressBar, HorseGlyph, ios, ui } from '../ui';
import { ActionSheet, type Accion } from '../ActionSheet';
import { useToast } from '../Toast';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { fechaHumana } from '../../lib/fechas';
import { diaCorto } from '../hoy/formato';
import {
  useBorrarControl, useBorrarParto, useBorrarServicio, useCertificar, type TipoCertificable,
} from '../../hooks/use-reproduccion';
import { colorTono, enDias, Estado, SelloCertificado } from './piezas';
import {
  DIAS_GESTACION, ESTADO_SERVICIO_TEXTO, RESULTADO_CONTROL_TEXTO, RESULTADO_PARTO_TEXTO, TIPO_SERVICIO_CORTO,
  TONO_ESTADO_SERVICIO, type Ciclo, type ResultadoControl, type TonoEstado,
} from '../../../packages/shared/src';

const TONO_CONTROL: Record<ResultadoControl, TonoEstado> = {
  preñada: 'verde', vacia: 'gris', dudosa: 'naranja', reabsorcion: 'rojo',
};

const ABIERTOS = ['servida', 'en_control', 'preñada'];

const EMBRIONES: Record<number, string> = { 2: 'mellizos', 3: 'trillizos' };

type Nodo = {
  key: string;
  titulo: string;
  fecha?: string;
  lineas?: (string | null | undefined | false)[];
  /** Color del punto; sin tono = punto hueco (algo que todavía no pasó). */
  tono?: TonoEstado;
  /** Texto de la línea de abajo en naranja (control vencido). */
  aviso?: string;
  certificado?: boolean;
  certificar?: { tipo: TipoCertificable; id: string };
  extra?: ReactNode;
  onPress?: () => void;
};

/**
 * Línea de tiempo de UN ciclo reproductivo: servicio → controles (con días
 * post-servicio y resultado) → controles sugeridos que faltan → gestación
 * (fecha probable y ventana 320-360) → parto → potrillo (enlace a su ficha).
 * La usan la ficha reproductiva de la sección y la de la ficha del caballo.
 *
 * `puedeCargar`: muestra "Registrar control / parto". `puedeCertificar`:
 * veterinario con matrícula aprobada que atiende la yegua.
 */
export function LineaTiempo({
  ciclo, puedeCargar, puedeCertificar, titulo,
}: {
  ciclo: Ciclo;
  puedeCargar: boolean;
  puedeCertificar: boolean;
  /** Encabezado de la tarjeta (por defecto, "Servicio del 25 nov"). */
  titulo?: string;
}) {
  const router = useRouter();
  const { c } = useTheme();
  const toast = useToast();
  const certificar = useCertificar();
  const borrarServicio = useBorrarServicio();
  const borrarControl = useBorrarControl();
  const borrarParto = useBorrarParto();
  const [menu, setMenu] = useState(false);

  const abierto = ABIERTOS.includes(ciclo.status) && !ciclo.parto;
  const nodos: Nodo[] = [];

  // ─── Servicio ───
  nodos.push({
    key: 'servicio',
    titulo: 'Servicio',
    fecha: diaCorto(ciclo.service_date),
    lineas: [
      `${TIPO_SERVICIO_CORTO[ciclo.type]} · ${ciclo.stallion.name}`,
      ciclo.recipient ? `Receptora: ${ciclo.recipient.name}` : null,
      ciclo.vet_name ? `Veterinario: ${ciclo.vet_name}` : null,
      ciclo.notes,
    ],
    tono: 'azul',
    certificado: ciclo.certificado,
    certificar: { tipo: 'servicio', id: ciclo.id },
  });

  // ─── Controles hechos ───
  for (const k of ciclo.controles) {
    const detalle = [
      RESULTADO_CONTROL_TEXTO[k.result],
      k.embryos && k.embryos > 1 ? EMBRIONES[k.embryos] : null,
      k.heartbeat === true ? 'con latido' : k.heartbeat === false ? 'sin latido' : null,
    ].filter(Boolean).join(' · ');
    nodos.push({
      key: k.id,
      titulo: `Control · día ${k.dias_post_servicio}`,
      fecha: diaCorto(k.check_date),
      lineas: [detalle, k.vet_name ? `Veterinario: ${k.vet_name}` : null, k.notes],
      tono: TONO_CONTROL[k.result],
      certificado: k.certificado,
      certificar: { tipo: 'control', id: k.id },
    });
  }

  // ─── Controles sugeridos que faltan (puntos huecos) ───
  if (abierto) {
    for (const s of ciclo.controles_sugeridos.filter((x) => !x.hecho)) {
      nodos.push({
        key: s.clave,
        titulo: s.titulo,
        fecha: diaCorto(s.desde),
        lineas: [s.objetivo],
        aviso: s.vencido ? `Vencido el ${diaCorto(s.hasta)}` : undefined,
      });
    }
  }

  // ─── Gestación ───
  if (ciclo.status === 'preñada' && !ciclo.parto) {
    const dias = ciclo.dias_post_servicio;
    nodos.push({
      key: 'gestacion',
      titulo: `Gestación · día ${dias}`,
      lineas: [
        `Parto probable ${fechaHumana(ciclo.fecha_probable_parto).toLowerCase()} · ${enDias(ciclo.dias_para_parto)}`,
        `Ventana normal: ${diaCorto(ciclo.ventana_parto.desde)} al ${diaCorto(ciclo.ventana_parto.hasta)}`,
      ],
      tono: 'verde',
      extra: <ProgressBar value={dias / DIAS_GESTACION} height={6} style={{ marginTop: 8 }} />,
    });
  }

  // ─── Parto y potrillo ───
  if (ciclo.parto) {
    const p = ciclo.parto;
    nodos.push({
      key: 'parto',
      titulo: RESULTADO_PARTO_TEXTO[p.result],
      fecha: diaCorto(p.foaling_date),
      lineas: [
        [p.sex === 'macho' ? 'Macho' : p.sex === 'hembra' ? 'Hembra' : null, p.color].filter(Boolean).join(' · ') || null,
        p.notes,
      ],
      tono: p.result === 'vivo' ? 'verde' : 'rojo',
      certificado: p.certificado,
      certificar: { tipo: 'parto', id: p.id },
    });
    if (p.foal) {
      const foal = p.foal;
      nodos.push({
        key: 'potrillo',
        titulo: foal.name,
        lineas: [p.sex === 'hembra' ? 'Potranca' : 'Potrillo'],
        tono: 'verde',
        onPress: () => nav.push(router, Routes.caballo(foal.id)),
      });
    }
  }

  const hacerCertificar = (t: { tipo: TipoCertificable; id: string }) => {
    certificar.mutate(t, {
      onSuccess: () => { haptic.success(); toast.success('Certificado'); },
      onError: () => haptic.error(),
    });
  };

  const confirmar = (titulo: string, texto: string, accion: () => Promise<unknown>) => {
    Alert.alert(titulo, texto, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar', style: 'destructive',
        onPress: () => { accion().then(() => { haptic.success(); toast.success('Borrado'); }).catch(() => haptic.error()); },
      },
    ]);
  };

  const ultimoControl = ciclo.controles[ciclo.controles.length - 1];
  const acciones: Accion[] = ciclo.puede_modificar ? [
    ...(ciclo.parto ? [{
      label: 'Borrar parto', destructiva: true,
      onPress: () => confirmar('Borrar parto', ciclo.parto?.foal ? `El potrillo ${ciclo.parto.foal.name} queda en Caballos.` : '¿Borrás el parto?', () => borrarParto.mutateAsync(ciclo.parto!.id)),
    }] : []),
    ...(!ciclo.parto && ultimoControl ? [{
      label: `Borrar control del día ${ultimoControl.dias_post_servicio}`, destructiva: true,
      onPress: () => confirmar('Borrar control', '¿Borrás este control?', () => borrarControl.mutateAsync(ultimoControl.id)),
    }] : []),
    {
      label: 'Borrar servicio', destructiva: true,
      onPress: () => confirmar('Borrar servicio', 'Se borra el ciclo completo: controles y parto.', () => borrarServicio.mutateAsync(ciclo.id)),
    },
  ] : [];

  return (
    <View style={[st.tarjeta, { backgroundColor: c.surface }]}>
      <View style={st.cabecera}>
        <Text style={[ios.headline, { color: c.text, flex: 1 }]} numberOfLines={1}>
          {titulo ?? `Servicio del ${diaCorto(ciclo.service_date)}`}
        </Text>
        <Estado texto={ESTADO_SERVICIO_TEXTO[ciclo.status]} tono={TONO_ESTADO_SERVICIO[ciclo.status]} />
        {acciones.length ? (
          <Pressable
            onPress={() => { haptic.selection(); setMenu(true); }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Más acciones del ciclo"
            style={{ marginLeft: 10 }}
          >
            <MoreHorizontal size={20} color={c.textMuted} strokeWidth={2.4} />
          </Pressable>
        ) : null}
      </View>

      {nodos.map((n, i) => {
        const ultimo = i === nodos.length - 1;
        const cuerpo = (
          <View style={st.nodo}>
            <View style={st.riel}>
              {n.key === 'potrillo' ? (
                <View style={[st.puntoGrande, { backgroundColor: c.brandSoft }]}>
                  <HorseGlyph size={13} color={c.brand} />
                </View>
              ) : (
                <View
                  style={[
                    st.punto,
                    n.tono
                      ? { backgroundColor: colorTono(c, n.tono) }
                      : { borderWidth: 2, borderColor: n.aviso ? c.sys.orange : c.borderStrong, backgroundColor: c.surface },
                  ]}
                />
              )}
              {!ultimo ? <View style={[st.linea, { backgroundColor: c.border }]} /> : null}
            </View>
            <View style={[st.contenido, !ultimo && { paddingBottom: 18 }]}>
              <View style={st.filaTitulo}>
                <Text
                  style={[ios.body, { color: n.tono ? c.text : c.textMuted, fontWeight: n.tono ? '600' : '400', flex: 1 }]}
                  numberOfLines={2}
                >
                  {n.titulo}
                </Text>
                {n.fecha ? <Text style={[ios.subhead, { color: c.textMuted }]}>{n.fecha}</Text> : null}
                {n.onPress ? <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} style={{ marginLeft: 4 }} /> : null}
              </View>
              {(n.lineas ?? []).filter(Boolean).map((l, j) => (
                <Text key={j} style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>{l as string}</Text>
              ))}
              {n.aviso ? <Text style={[ios.subhead, { color: c.warning, marginTop: 2, fontWeight: '600' }]}>{n.aviso}</Text> : null}
              {n.extra}
              {n.certificado ? <View style={{ marginTop: 6 }}><SelloCertificado /></View> : null}
              {!n.certificado && n.certificar && puedeCertificar ? (
                <Button
                  small
                  kind="secondary"
                  title="Certificar"
                  onPress={() => hacerCertificar(n.certificar!)}
                  loading={certificar.isPending && certificar.variables?.id === n.certificar.id}
                  style={{ alignSelf: 'flex-start', marginTop: 8 }}
                  accessibilityLabel={`Certificar ${n.titulo.toLowerCase()}`}
                />
              ) : null}
            </View>
          </View>
        );
        return n.onPress ? (
          <Pressable
            key={n.key}
            onPress={() => { haptic.selection(); n.onPress!(); }}
            accessibilityRole="link"
            accessibilityLabel={`Ver la ficha de ${n.titulo}`}
            style={({ pressed }) => pressed && { opacity: 0.6 }}
          >
            {cuerpo}
          </Pressable>
        ) : <View key={n.key}>{cuerpo}</View>;
      })}

      {puedeCargar && abierto ? (
        <View style={st.acciones}>
          <Button
            small
            kind="secondary"
            title="Registrar control"
            onPress={() => nav.push(router, Routes.controlNuevo(ciclo.id))}
            style={{ flex: 1 }}
          />
          {ciclo.status === 'preñada' ? (
            <Button
              small
              kind="secondary"
              title="Registrar parto"
              onPress={() => nav.push(router, Routes.partoNuevo(ciclo.id))}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      ) : null}

      {acciones.length ? <ActionSheet visible={menu} onClose={() => setMenu(false)} acciones={acciones} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  tarjeta: { marginHorizontal: ui.inset, borderRadius: ui.groupRadius, padding: 16 },
  cabecera: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  nodo: { flexDirection: 'row' },
  riel: { width: 22, alignItems: 'center' },
  punto: { width: 12, height: 12, borderRadius: 6, marginTop: 5 },
  puntoGrande: { width: 22, height: 22, borderRadius: 11, marginTop: 0, alignItems: 'center', justifyContent: 'center' },
  linea: { position: 'absolute', top: 21, bottom: -3, width: 2, borderRadius: 1 },
  contenido: { flex: 1, minWidth: 0, marginLeft: 10 },
  filaTitulo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  acciones: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
