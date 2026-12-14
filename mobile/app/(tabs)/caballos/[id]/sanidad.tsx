import { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, RefreshControl, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Shield, ShieldAlert, ShieldCheck, Lock, Syringe, Ban, ScanText,
} from 'lucide-react-native';
import { tipoMedico } from '../../../../components/sanidad/tipos';
import { EmptyState } from '../../../../components/EmptyState';
import Svg, { Path, Circle } from 'react-native-svg';

import {
  useMedicalRecords, useAnularMedicalRecord, usePermisosMedicos, useDownloadMedicalPdf, useDownloadHealthCertificate,
  MEDICAL_TYPE_LABELS, ETIQUETA_RESULTADO, resolverLibreta, healthStatusFromNextDue, type FilaLibreta,
} from '../../../../hooks/use-medical';
import { useWeightRecords, useAddWeightRecord } from '../../../../hooks/use-horses';
import { useLibretaFotoDisponible } from '../../../../hooks/use-libreta-foto';
import { usePlanStatus, tieneFeature } from '../../../../hooks/use-plan';
import { useAuth } from '../../../../lib/auth';
import { haptic } from '../../../../lib/haptics';
import { DatePicker } from '../../../../components/DatePicker';
import { useToast } from '../../../../components/Toast';
import { vence } from '../../../../lib/fechas';
import { useTheme, type ThemeColors } from '../../../../lib/theme';
import { VENDE_PLANES } from '../../../../lib/tienda';
import { usePieConBarra } from '../../../../lib/barra';
import { FormSheet } from '../../../../components/FormSheet';
import { SwipeableRow } from '../../../../components/SwipeableRow';
import { todayISO } from '../../../../hooks/use-routines';
import { Routes, nav } from '../../../../lib/routes';
import { CabeceraFicha } from '../../../../components/caballo/CabeceraFicha';
import { useCaballoFicha } from '../../../../components/caballo/useCaballoFicha';
import { DetalleRegistroMedico } from '../../../../components/caballo/DetalleRegistroMedico';
import { FichaCargando, FichaNoEncontrada } from '../../../../components/caballo/EstadosFicha';
import { diaCorto, fechaCorta } from '../../../../components/caballo/fechasFicha';
import { esFechaReal } from '../../../../components/caballo/fechas';
import { Button, Card, IconTile, Row, Section, SectionTitle, ios } from '../../../../components/ui';
import { mensajeDelServidor } from '../../../../lib/errores';


/** "Vence en 12 días" solo con una fecha real ('' ante null o época 0). */
function venceSeguro(iso: string | null | undefined): string {
  return esFechaReal(iso) ? vence(iso) : '';
}

/** Texto de estado de una fila de la libreta. */
function estadoFila(f: FilaLibreta): string {
  if (f.status === 'sin_datos') return 'Nunca se cargó';
  // Un análisis positivo (AIE) es rojo siempre: no es un vencimiento.
  if (f.last?.result === 'positivo') {
    const cuando = fechaCorta(f.last.date as string);
    return cuando ? `Positivo el ${cuando}` : 'Resultado positivo';
  }
  const fecha = fechaCorta(f.next_due);
  if (!fecha) return f.status === 'rojo' ? 'Vencida · falta la fecha' : 'Falta la fecha de vencimiento';
  if (f.status === 'rojo') return `Vencida el ${fecha}`;
  if (f.status === 'amarillo') return venceSeguro(f.next_due) || `Vence el ${fecha}`;
  return `Al día · vence el ${fecha}`;
}

/* ─── Curva de peso: área suave con el último punto marcado ─── */
const CURVA_W = 128;
const CURVA_H = 52;
function CurvaPeso({ valores, c }: { valores: number[]; c: ThemeColors }) {
  if (valores.length < 2) return null;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min || 1;
  const pad = 5;
  const pts = valores.map((v, i) => ({
    x: pad + (i / (valores.length - 1)) * (CURVA_W - pad * 2),
    y: CURVA_H - pad - ((v - min) / rango) * (CURVA_H - pad * 2),
  }));
  const linea = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${linea} L${pts[pts.length - 1].x.toFixed(1)},${CURVA_H} L${pts[0].x.toFixed(1)},${CURVA_H} Z`;
  const ult = pts[pts.length - 1];
  return (
    <Svg width={CURVA_W} height={CURVA_H} accessibilityElementsHidden>
      <Path d={area} fill={c.brandSoft} />
      <Path d={linea} fill="none" stroke={c.brand} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={pts[0].x} cy={pts[0].y} r={3.5} fill={c.surface} stroke={c.brand} strokeWidth={2} />
      <Circle cx={ult.x} cy={ult.y} r={4} fill={c.brand} />
    </Svg>
  );
}

export default function SanidadScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const pie = usePieConBarra();
  const { can, user } = useAuth();
  const { c } = useTheme();
  const toast = useToast();

  const { horse, isLoading, refetch, isRefetching } = useCaballoFicha(id);
  const { data: medicalRecords, refetch: refetchMedical } = useMedicalRecords(id);
  const anularMedical = useAnularMedicalRecord(id);
  const [aAnular, setAAnular] = useState<{ id: string; name: string } | null>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const { download: downloadPdf, loading: pdfLoading } = useDownloadMedicalPdf(id, horse?.name ?? '');
  const { download: downloadCert, loading: certLoading } = useDownloadHealthCertificate(id, horse?.name ?? '');
  const { data: planStatus } = usePlanStatus();
  const fotoDisponible = useLibretaFotoDisponible();
  const isApprovedVet = user?.role === 'veterinario' && user?.vet_license_status === 'approved';
  const canCertify = isApprovedVet && tieneFeature(planStatus, 'libreta_digital');

  // Quién carga, corrige y anula en el historial médico: regla única (use-medical).
  const permisos = usePermisosMedicos(user, horse);

  const { data: weightRecords } = useWeightRecords(id);
  const addWeight = useAddWeightRecord(id);

  const today = todayISO();
  const [showAddWeight, setShowAddWeight] = useState(false);
  const [newWeight, setNewWeight] = useState('');
  const [newWeightDate, setNewWeightDate] = useState(today);
  const [verPesos, setVerPesos] = useState(false);

  /**
   * La libreta se resuelve con el MISMO módulo que usa el backend para el
   * listado: distingue vencida de nunca cargada. De acá salen las filas y los
   * contadores, así nunca se contradicen.
   */
  const libreta = useMemo(() => resolverLibreta(medicalRecords), [medicalRecords]);
  const conteo = useMemo(() => ({
    vencidas: libreta.filter((l) => l.status === 'rojo').length,
    porVencer: libreta.filter((l) => l.status === 'amarillo').length,
    alDia: libreta.filter((l) => l.status === 'verde').length,
    sinCargar: libreta.filter((l) => l.status === 'sin_datos').length,
  }), [libreta]);

  const seriePeso = useMemo(
    () => [...(weightRecords ?? [])].slice(0, 7).reverse().map((w) => Number(w.weight_kg)),
    [weightRecords],
  );

  useEffect(() => {
    if (!showAddWeight) return;
    setNewWeight('');
    setNewWeightDate(today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAddWeight]);

  if (isLoading) return <FichaCargando />;
  if (!horse) return <FichaNoEncontrada onRetry={refetch} />;

  // Historial médico y libreta: Agregar, Certificar y Cargar desde foto.
  const puedeEditar = permisos.puedeCargar;
  // Certificar es del veterinario; el resto (propietario, caballeriza) carga.
  const verboCarga = user?.role === 'veterinario' ? 'Certificar' : 'Cargar';
  // El peso es operativo, pero el encargado no carga nada en Sanidad.
  const puedePesar = can('horses', 'update') && user?.role !== 'encargado';

  // El registro médico es una pantalla empujada (./sanidad-nuevo.tsx).
  const irANuevoRegistro = (prefill?: { type: string; name: string }) => {
    const base = Routes.caballoSanidadNuevo(id);
    nav.push(router, prefill
      ? `${base}?type=${encodeURIComponent(prefill.type)}&name=${encodeURIComponent(prefill.name)}`
      : base);
  };

  const descargarPdf = async () => {
    try { await downloadPdf(); } catch { haptic.error(); toast.error('No se pudo descargar la libreta.'); }
  };

  // Los registros no se borran: se anulan con motivo y quedan tachados.
  const pedirAnulacion = (rec: { id: string; name: string }) => {
    haptic.medium();
    setMotivo('');
    setAAnular(rec);
  };
  const confirmarAnulacion = async () => {
    if (!aAnular || motivo.trim().length < 3) return;
    try {
      await anularMedical.mutateAsync({ id: aAnular.id, motivo: motivo.trim() });
      haptic.success();
      toast.success('Registro anulado');
      setAAnular(null);
    } catch (err) {
      haptic.error();
      toast.error(mensajeDelServidor(err, 'No se pudo anular el registro.'));
    }
  };
  // Detalle del registro: se busca por id para que se refresque solo.
  const detalle = detalleId ? (medicalRecords ?? []).find((r) => r.id === detalleId) ?? null : null;
  // Dos modales no pueden presentarse a la vez en iOS: se espera a que cierre el detalle.
  const trasCerrarDetalle = (accion: () => void) => {
    setDetalleId(null);
    setTimeout(accion, 320);
  };
  const corregirRegistro = (rid: string) => {
    nav.push(router, `${Routes.caballoSanidadNuevo(id)}?editar=${encodeURIComponent(rid)}`);
  };
  const algunoAnulable = (medicalRecords ?? []).some((r) => permisos.puedeModificar(r));

  const ultimo = weightRecords?.[0];
  const primero = weightRecords && weightRecords.length > 1 ? weightRecords[Math.min(weightRecords.length, 7) - 1] : undefined;
  const delta = ultimo && primero ? Math.round(Number(ultimo.weight_kg) - Number(primero.weight_kg)) : null;

  // Los cuatro estados de la libreta; "Por vencer" solo aparece si hay alguna.
  // Un contador en 0 queda gris: el color se reserva para lo que pasa.
  const contadores = [
    { n: conteo.vencidas, label: conteo.vencidas === 1 ? 'Vencida' : 'Vencidas', color: conteo.vencidas ? c.danger : c.textMuted },
    ...(conteo.porVencer ? [{ n: conteo.porVencer, label: 'Por vencer', color: c.warning }] : []),
    { n: conteo.alDia, label: 'Al día', color: conteo.alDia ? c.success : c.textMuted },
    { n: conteo.sinCargar, label: 'Sin cargar', color: c.textMuted },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); refetchMedical(); }} tintColor={c.brand} />
        )}
      >
        <CabeceraFicha horse={horse} seccion="sanidad" />

        {/* ─── Contadores ─── */}
        <View style={st.contadores}>
          {contadores.map((k) => (
            <Card key={k.label} style={st.contador}>
              <Text style={[ios.bigNumber, { color: k.color }]}>{k.n}</Text>
              <Text style={[ios.footnote, { color: c.text, fontWeight: '600', marginTop: 4 }]} numberOfLines={1}>{k.label}</Text>
            </Card>
          ))}
        </View>

        {/* ─── Libreta sanitaria ─── */}
        <SectionTitle
          title="Libreta sanitaria"
          action={pdfLoading ? 'Bajando…' : 'PDF'}
          onAction={pdfLoading ? undefined : descargarPdf}
        />
        <Section style={{ marginTop: 0 }} separatorIndent={64}>
          {libreta.map((f) => {
            const tile = f.status === 'rojo' ? c.sys.red : f.status === 'amarillo' ? c.sys.orange : f.status === 'verde' ? c.sys.green : c.sys.gray;
            const Icono = f.status === 'rojo' || f.status === 'amarillo' ? ShieldAlert : f.status === 'verde' ? ShieldCheck : Shield;
            const pide = puedeEditar && (f.status === 'rojo' || f.status === 'sin_datos' || f.status === 'amarillo');
            const abrir = () => irANuevoRegistro({ type: 'sanidad', name: f.name });
            return (
              <Row
                key={f.key}
                title={f.name}
                titleStyle={{ fontWeight: '600' }}
                subtitle={estadoFila(f)}
                subtitleStyle={{ color: f.status === 'rojo' ? c.danger : f.status === 'amarillo' ? c.warning : c.textMuted }}
                left={<IconTile color={tile} size={36} radius={10}><Icono size={19} color="#fff" strokeWidth={2.3} /></IconTile>}
                right={pide ? (
                  <Button
                    small
                    title={verboCarga}
                    kind={f.status === 'rojo' ? 'primary' : 'secondary'}
                    onPress={abrir}
                    accessibilityLabel={`${verboCarga} ${f.name}`}
                  />
                ) : undefined}
                chevron={!pide && puedeEditar}
                onPress={puedeEditar ? abrir : undefined}
                accessibilityLabel={`${f.name}, ${estadoFila(f)}`}
              />
            );
          })}
        </Section>

        {fotoDisponible && puedeEditar ? (
          <Section footer="Sacale una foto a la libreta en papel o a un certificado: la app propone los registros y vos los revisás.">
            <Row
              title="Cargar desde foto"
              tinted
              left={<IconTile color={c.sys.blue}><ScanText size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
              chevron
              onPress={() => nav.push(router, Routes.caballoSanidadFoto(id))}
            />
          </Section>
        ) : null}

        {isApprovedVet ? (
          <Section
            footer={canCertify ? undefined : (VENDE_PLANES
              ? 'Requiere plan Pro y matrícula aprobada.'
              : 'No disponible con tu plan o tu matrícula.')}
          >
            <Row
              title={certLoading ? 'Emitiendo…' : 'Emitir certificado sanitario'}
              tinted={canCertify}
              left={(
                <IconTile color={canCertify ? c.brand : c.sys.gray}>
                  {canCertify ? <ShieldCheck size={17} color={c.onBrand} strokeWidth={2.3} /> : <Lock size={16} color="#fff" strokeWidth={2.3} />}
                </IconTile>
              )}
              right={certLoading ? <ActivityIndicator color={c.brand} /> : undefined}
              disabled={certLoading}
              onPress={() => {
                if (!canCertify) {
                  toast.error(VENDE_PLANES ? 'Certificado no disponible. Requiere plan Pro + matrícula aprobada.' : 'Certificado no disponible con tu plan o tu matrícula.');
                  return;
                }
                downloadCert().catch(() => { haptic.error(); toast.error('No se pudo emitir el certificado.'); });
              }}
            />
          </Section>
        ) : null}

        {/* ─── Peso ─── */}
        <SectionTitle
          title="Peso"
          action={puedePesar ? 'Agregar' : undefined}
          onAction={() => setShowAddWeight(true)}
        />
        <Section style={{ marginTop: 0 }}>
          {ultimo ? (
            <View style={st.pesoCard}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[ios.footnote, { color: c.textMuted, fontWeight: '600' }]} numberOfLines={1}>
                  Último registro · {diaCorto(ultimo.date)}
                </Text>
                <View style={st.pesoValorFila}>
                  <Text style={[ios.bigNumber, { color: c.text }]}>{Number(ultimo.weight_kg)}</Text>
                  <Text style={[ios.title3, { color: c.textMuted }]}> kg</Text>
                </View>
                {delta != null && primero ? (
                  <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={1}>
                    {delta > 0 ? '+' : ''}{delta} kg desde el {fechaCorta(primero.date)}
                    {ultimo.body_condition ? ` · CC ${ultimo.body_condition}/9` : ''}
                  </Text>
                ) : ultimo.body_condition ? (
                  <Text style={[ios.footnote, { color: c.textMuted }]}>CC {ultimo.body_condition}/9</Text>
                ) : null}
              </View>
              <CurvaPeso valores={seriePeso} c={c} />
            </View>
          ) : (
            <Row title="Sin registros de peso" subtitle="Registrá el primero para seguir su condición." />
          )}
          {weightRecords && weightRecords.length > 0 ? (
            <Row
              title="Historial de peso"
              value={`${weightRecords.length} ${weightRecords.length === 1 ? 'registro' : 'registros'}`}
              chevron={weightRecords.length > 1}
              onPress={weightRecords.length > 1 ? () => setVerPesos((v) => !v) : undefined}
              accessibilityLabel={verPesos ? 'Ocultar historial de peso' : 'Ver historial de peso'}
            />
          ) : null}
          {verPesos ? weightRecords!.slice(1).map((r) => (
            <Row
              key={r.id}
              title={`${Number(r.weight_kg)} kg`}
              value={diaCorto(r.date)}
              titleStyle={{ fontVariant: ['tabular-nums'] }}
            />
          )) : null}
        </Section>

        {/* ─── Historial médico ─── */}
        <SectionTitle
          title="Historial médico"
          action={puedeEditar ? 'Agregar' : undefined}
          onAction={() => irANuevoRegistro()}
        />
        <Section
          style={{ marginTop: 0 }}
          separatorIndent={58}
          footer={algunoAnulable ? 'Tocá un registro para corregirlo. Deslizalo para anularlo.' : undefined}
        >
          {(medicalRecords ?? []).length === 0 ? (
            <EmptyState compact icon={Syringe} title="Sin registros médicos" message="Vacunas, desparasitaciones y tratamientos aparecen acá." />
          ) : (medicalRecords ?? []).map((rec) => {
            const anulado = !!rec.voided_at;
            const t = tipoMedico(rec.type, c);
            const dueStatus = esFechaReal(rec.next_due) && !anulado ? healthStatusFromNextDue(rec.next_due) : null;
            const sub = anulado
              ? `Anulado${rec.voider?.name ? ` por ${rec.voider.name}` : ''} el ${diaCorto(rec.voided_at as string)}${rec.void_reason ? `: ${rec.void_reason}` : ''}`
              : [
                MEDICAL_TYPE_LABELS[rec.type] ?? rec.type,
                rec.notes,
                diaCorto(rec.date),
              ].filter(Boolean).join(' · ');
            const anulable = permisos.puedeModificar(rec);
            // Un análisis con resultado lo muestra a la derecha, en color del sistema.
            const resultado = !anulado && rec.type === 'analisis' ? rec.result ?? null : null;
            const colorValor = anulado ? c.textMuted
              : resultado ? (resultado === 'positivo' ? c.danger : resultado === 'negativo' ? c.success : c.warning)
              : dueStatus === 'rojo' ? c.danger : c.warning;
            return (
              <View key={rec.id} style={{ backgroundColor: c.surface }}>
                <SwipeableRow
                  acciones={anulable ? [{
                    label: 'Anular', Icon: Ban, color: c.sys.red, onPress: () => pedirAnulacion(rec),
                  }] : []}
                >
                  <View style={{ backgroundColor: c.surface }}>
                    <Row
                      title={rec.name}
                      titleStyle={anulado ? { textDecorationLine: 'line-through', color: c.textMuted } : undefined}
                      subtitle={sub}
                      subtitleStyle={[ios.footnote, anulado ? { color: c.danger } : null]}
                      left={<IconTile color={anulado ? c.sys.gray : t.color}><t.Icon size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
                      value={anulado ? 'Anulado' : resultado ? ETIQUETA_RESULTADO[resultado] : dueStatus && dueStatus !== 'verde' ? venceSeguro(rec.next_due) || undefined : undefined}
                      valueStyle={[ios.footnote, { color: colorValor }]}
                      chevron
                      onPress={() => setDetalleId(rec.id)}
                      accessibilityLabel={anulado ? `${rec.name}, anulado` : undefined}
                    />
                  </View>
                </SwipeableRow>
              </View>
            );
          })}
        </Section>
      </ScrollView>

      {/* ─── Hoja de detalle: datos, historial de cambios, Corregir y Anular ─── */}
      <DetalleRegistroMedico
        rec={detalle}
        horseId={id}
        puedeModificar={!!detalle && permisos.puedeModificar(detalle)}
        onClose={() => setDetalleId(null)}
        onCorregir={(rec) => trasCerrarDetalle(() => corregirRegistro(rec.id))}
        onAnular={(rec) => trasCerrarDetalle(() => pedirAnulacion(rec))}
      />

      {/* ─── Hoja anular registro (motivo obligatorio) ─── */}
      <FormSheet
        visible={!!aAnular}
        onClose={() => setAAnular(null)}
        title="Anular registro"
        footer={(
          <Button
            title="Anular"
            kind="destructive"
            style={{ flex: 1 }}
            disabled={motivo.trim().length < 3}
            loading={anularMedical.isPending}
            onPress={confirmarAnulacion}
          />
        )}
      >
        <Text style={[ios.subhead, { color: c.textMuted, paddingHorizontal: 4, marginBottom: 8 }]}>
          {aAnular?.name}. Queda tachado en el historial y deja de contar para la libreta.
        </Text>
        <Section style={{ marginHorizontal: 0, marginTop: 0 }}>
          <TextInput
            style={[ios.body, st.motivo, { color: c.text }]}
            value={motivo}
            onChangeText={setMotivo}
            placeholder="Motivo (ej.: cargado en el caballo equivocado)"
            placeholderTextColor={c.textFaint}
            multiline
            maxLength={500}
            autoFocus
          />
        </Section>
      </FormSheet>

      {/* ─── Hoja registrar peso ─── */}
      <FormSheet
        visible={showAddWeight}
        onClose={() => setShowAddWeight(false)}
        title="Agregar peso"
        footer={(
          <Button
            title="Guardar"
            style={{ flex: 1 }}
            disabled={!newWeight}
            loading={addWeight.isPending}
            onPress={async () => {
              try {
                await addWeight.mutateAsync({ weight_kg: newWeight.replace(',', '.'), date: newWeightDate });
                setShowAddWeight(false);
                haptic.success();
                toast.success('Peso registrado');
              } catch {
                haptic.error();
                toast.error('No se pudo registrar el peso.');
              }
            }}
          />
        )}
      >
        <Section style={{ marginHorizontal: 0, marginTop: 0 }}>
          <View style={st.campo}>
            <Text style={[ios.body, { color: c.text }]}>Peso</Text>
            <TextInput
              style={[ios.body, st.campoInput, { color: c.text }]}
              value={newWeight}
              onChangeText={setNewWeight}
              placeholder="kg, ej: 450"
              placeholderTextColor={c.textFaint}
              keyboardType="decimal-pad"
              returnKeyType="done"
              autoFocus
            />
          </View>
          <DatePicker label="Fecha" value={newWeightDate} onChange={setNewWeightDate} maxDate={new Date()} />
        </Section>
      </FormSheet>
    </View>
  );
}

const st = StyleSheet.create({
  contadores: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: 20 },
  contador: { flex: 1, paddingVertical: 14, paddingHorizontal: 14 },
  pesoCard: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, padding: 16 },
  pesoValorFila: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4, marginBottom: 2 },
  campo: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 16, gap: 12 },
  campoInput: { flex: 1, textAlign: 'right', paddingVertical: 12 },
  motivo: { minHeight: 96, paddingHorizontal: 16, paddingVertical: 12, textAlignVertical: 'top' },
});
