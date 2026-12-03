import { useState, useEffect, useMemo, useRef, forwardRef, type ReactNode } from 'react';
import {
  View, Text, StyleSheet, TextInput, Modal,
  KeyboardAvoidingView, Platform, ActivityIndicator,
  ScrollView, useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import {
  Plus, Pencil, ShieldCheck, Info, File,
  Network, CheckCircle2, AlertTriangle, XCircle, Circle,
} from 'lucide-react-native';
import { FormSheet } from './FormSheet';
import { Skeleton } from './Skeleton';
import { useToast } from './Toast';
import { Button, IconTile, Row, Section, Separator, SheetHeader, ios, ui } from './ui';
import { haptic } from '../lib/haptics';
import { usePieConBarra } from '../lib/barra';
import { useTheme, type ThemeColors } from '../lib/theme';
import { space, text, radius, weight, shadow } from '../styles/tokens';
import { duration, easing } from '../styles/motion';
import {
  usePedigree, usePedigreeValidations, useUpsertPedigree,
  useValidatePedigree, useSearchHorsesForPedigree, type CreatePedigreeDto,
} from '../hooks/use-pedigree';
import type { PedigreeValidation } from '../../packages/shared/src';

/** Alto del árbol. Fijo porque los conectores se dibujan en porcentaje: si la
 *  columna creciera con el contenido, las curvas dejarían de tocar las tarjetas. */
const ALTO = 448;
/** Ancho de las dos columnas de conectores entre generaciones. */
const CONECTOR = 22;

interface NodeData {
  name: string;
  reg?: string | null;
  status?: string | null;
}

const statusColor = (st: string, c: ThemeColors): string => (({
  verified:   c.success,
  partial:    c.warning,
  disputed:   c.danger,
  unverified: c.textFaint,
  pending:    c.info,
} as Record<string, string>)[st] ?? c.textFaint);

const statusBg = (st: string, c: ThemeColors): string => (({
  verified:   c.successSoft,
  partial:    c.warningSoft,
  disputed:   c.dangerSoft,
  unverified: c.surfaceAlt,
  pending:    c.infoSoft,
} as Record<string, string>)[st] ?? c.surfaceAlt);

/**
 * Una llave que se abre: sube a la tarjeta de arriba y baja a la de abajo.
 * Es un borde en L con esquina redondeada, no una línea recta, porque el trazo
 * curvo es lo que lee como "árbol" y no como tabla.
 */
function Llave({ c }: { c: ThemeColors }) {
  return (
    <View style={{ width: CONECTOR, justifyContent: 'center' }}>
      <View style={{ height: '50%', borderRightWidth: 2, borderTopWidth: 2, borderColor: c.borderStrong, borderTopRightRadius: radius.md, marginRight: 10 }} />
      <View style={{ height: '50%', borderRightWidth: 2, borderBottomWidth: 2, borderColor: c.borderStrong, borderBottomRightRadius: radius.md, marginRight: 10 }} />
    </View>
  );
}

/** Las cuatro llaves de padres a abuelos, más finas porque están un paso atrás. */
function LlavesAbuelos({ c }: { c: ThemeColors }) {
  const base = { borderRightWidth: 2, borderColor: c.border, marginRight: 10 } as const;
  return (
    <View style={{ width: CONECTOR, justifyContent: 'space-around' }}>
      <View style={[base, { height: '22%', borderTopWidth: 2, borderTopRightRadius: radius.md }]} />
      <View style={[base, { height: '22%', borderBottomWidth: 2, borderBottomRightRadius: radius.md, marginBottom: space[4] }]} />
      <View style={[base, { height: '22%', borderTopWidth: 2, borderTopRightRadius: radius.md, marginTop: space[4] }]} />
      <View style={[base, { height: '22%', borderBottomWidth: 2, borderBottomRightRadius: radius.md }]} />
    </View>
  );
}

/** Tarjeta de un padre: el rol lo dice la etiqueta y lo confirma la barra lateral.
 *  El punto de estado solo aparece cuando hay algo que decir (validado, disputado...). */
function Progenitor({ rol, nodo, acento, c, n }: {
  rol: string; nodo: NodeData | null; acento: string; c: ThemeColors; n: TreeStyles;
}) {
  const st = nodo?.status ?? 'unverified';
  return (
    <View style={[n.padre, { borderLeftColor: acento }]}>
      {nodo?.status && nodo.status !== 'unverified' && (
        <View style={[n.punto, { backgroundColor: statusColor(st, c) }]} />
      )}
      <Text style={n.rol}>{rol}</Text>
      <Text style={n.padreNombre} numberOfLines={2}>{nodo?.name ?? 'Sin dato'}</Text>
      {nodo?.reg ? <Text style={n.meta} numberOfLines={1}>#{nodo.reg}</Text> : null}
    </View>
  );
}

/** Tarjeta de abuelo. Si no hay dato la tarjeta igual ocupa su lugar: el hueco
 *  también es información (dice hasta dónde llega lo cargado). */
function Abuelo({ nombre, n }: { nombre: string | null; n: TreeStyles }) {
  if (!nombre) {
    return (
      <View style={[n.abuelo, n.abueloVacio]}>
        <Text style={n.abueloVacioTexto}>Sin dato</Text>
      </View>
    );
  }
  return (
    <View style={n.abuelo}>
      <Text style={n.abueloNombre} numberOfLines={2}>{nombre}</Text>
    </View>
  );
}

function PedigreeTree({ horseName, pedigree }: {
  horseName: string;
  pedigree: {
    sire_name?: string | null;
    dam_name?: string | null;
    sire_registration_number?: string | null;
    dam_registration_number?: string | null;
    paternal_grandsire_name?: string | null;
    paternal_granddam_name?: string | null;
    maternal_grandsire_name?: string | null;
    maternal_granddam_name?: string | null;
    sire?: { name: string; pedigree_status?: string } | null;
    dam?: { name: string; pedigree_status?: string } | null;
    pedigree_status?: string | null;
  };
}) {
  const { c } = useTheme();
  const n = useMemo(() => makeN(c), [c]);
  const { width } = useWindowDimensions();

  // Tres columnas iguales dentro del margen de pantalla, descontando las dos
  // columnas de conectores. Se calcula con el ancho real y no con un número
  // fijo para que un teléfono chico o una tablet no rompan la grilla.
  const ancho = Math.max(72, (width - space[4] * 2 - CONECTOR * 2) / 3);

  const sireName = pedigree.sire?.name ?? pedigree.sire_name;
  const damName  = pedigree.dam?.name  ?? pedigree.dam_name;

  const sire: NodeData | null = sireName ? {
    name: sireName,
    reg: pedigree.sire_registration_number,
    status: pedigree.sire?.pedigree_status ?? 'unverified',
  } : null;

  const dam: NodeData | null = damName ? {
    name: damName,
    reg: pedigree.dam_registration_number,
    status: pedigree.dam?.pedigree_status ?? 'unverified',
  } : null;

  return (
    <View style={[n.arbol, { height: ALTO }]}>
      <View style={{ width: ancho, justifyContent: 'center' }}>
        <View style={n.raiz}>
          <Text style={n.raizRol}>El caballo</Text>
          <Text style={n.raizNombre} numberOfLines={2}>{horseName}</Text>
        </View>
      </View>

      <Llave c={c} />

      <View style={{ width: ancho, justifyContent: 'space-around' }}>
        <Progenitor rol="Padre" nodo={sire} acento={c.info} c={c} n={n} />
        <Progenitor rol="Madre" nodo={dam} acento={c.dam} c={c} n={n} />
      </View>

      <LlavesAbuelos c={c} />

      <View style={{ width: ancho, justifyContent: 'space-between' }}>
        <Abuelo nombre={pedigree.paternal_grandsire_name ?? null} n={n} />
        <Abuelo nombre={pedigree.paternal_granddam_name ?? null} n={n} />
        <Abuelo nombre={pedigree.maternal_grandsire_name ?? null} n={n} />
        <Abuelo nombre={pedigree.maternal_granddam_name ?? null} n={n} />
      </View>
    </View>
  );
}

/** Esqueleto con la silueta del árbol: tres columnas, 1 + 2 + 4 tarjetas. */
export function PedigreeTreeSkeleton() {
  const { width } = useWindowDimensions();
  const ancho = Math.max(72, (width - space[4] * 2 - CONECTOR * 2) / 3);
  return (
    <View style={{ flexDirection: 'row', height: ALTO, paddingHorizontal: space[4], paddingTop: space[2] }}>
      <View style={{ width: ancho, justifyContent: 'center' }}>
        <Skeleton height={86} borderRadius={radius.button} />
      </View>
      <View style={{ width: CONECTOR }} />
      <View style={{ width: ancho, justifyContent: 'space-around' }}>
        <Skeleton height={92} borderRadius={radius.field} />
        <Skeleton height={92} borderRadius={radius.field} />
      </View>
      <View style={{ width: CONECTOR }} />
      <View style={{ width: ancho, justifyContent: 'space-between' }}>
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} height={64} borderRadius={radius.thumb} />)}
      </View>
    </View>
  );
}

type TreeStyles = ReturnType<typeof makeN>;

const makeN = (c: ThemeColors) => StyleSheet.create({
  arbol: { flexDirection: 'row', paddingHorizontal: space[4], paddingTop: space[2] },

  // El caballo va en la superficie invertida: es el único nodo que no se compara
  // con otro, así que se distingue por contraste y no por color.
  raiz: { backgroundColor: c.text, borderRadius: radius.button, paddingVertical: space[4], paddingHorizontal: space[3] },
  raizRol: { fontSize: text.xs - 1, color: c.textMuted },
  raizNombre: { fontSize: text.base, fontWeight: weight.semibold, color: c.bg, marginTop: 3 },

  padre: {
    backgroundColor: c.surface,
    borderRadius: radius.field,
    padding: space[3],
    borderLeftWidth: 3,
    ...(c.isDark ? {} : shadow.sm),
  },
  punto: { position: 'absolute', top: space[2], right: space[2], width: 7, height: 7, borderRadius: 4 },
  rol: { fontSize: text.xs - 1, color: c.textFaint },
  padreNombre: { fontSize: text.sm + 1, fontWeight: weight.semibold, color: c.text, marginTop: 2 },
  meta: { fontSize: text.xs - 1, color: c.textFaint, marginTop: 2 },

  abuelo: {
    backgroundColor: c.surface,
    borderRadius: radius.thumb,
    padding: space[2] + 2,
    ...(c.isDark ? {} : shadow.sm),
  },
  abueloVacio: { backgroundColor: c.surfaceAlt, shadowOpacity: 0, elevation: 0 },
  abueloNombre: { fontSize: text.xs + 1, fontWeight: weight.semibold, color: c.text },
  abueloVacioTexto: { fontSize: text.xs + 1, fontWeight: weight.medium, color: c.textFaint },
});

// ──────────────────────────────────────────────
// Campos del formulario (estilo Ajustes)
// ──────────────────────────────────────────────

/** Fila de campo: etiqueta 17 a la izquierda y el texto a la derecha, alto 52. */
const CampoFila = forwardRef<TextInput, {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  returnKeyType?: 'next' | 'done';
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  autoCapitalize?: 'words' | 'characters' | 'none';
}>(function CampoFila({ label, value, onChange, placeholder, returnKeyType, onSubmitEditing, onFocus, onBlur, autoCapitalize = 'words' }, ref) {
  const { c } = useTheme();
  return (
    <View style={f.fila}>
      <Text style={[ios.body, { color: c.text }]} numberOfLines={1}>{label}</Text>
      <TextInput
        ref={ref}
        style={[ios.body, f.input, { color: c.text }]}
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        autoCapitalize={autoCapitalize}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        accessibilityLabel={label}
      />
    </View>
  );
});

/** Nombre con sugerencias de caballos de HandicApp debajo (se elige uno o se tipea libre). */
const HorseSearchField = forwardRef<TextInput, {
  label: string; value: string;
  onChange: (v: string) => void;
  onSelect: (id: string, name: string) => void;
  returnKeyType?: 'next' | 'done';
  onSubmitEditing?: () => void;
}>(function HorseSearchField({ label, value, onChange, onSelect, returnKeyType, onSubmitEditing }, ref) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const { data: results = [] } = useSearchHorsesForPedigree(value);

  return (
    <View>
      <CampoFila
        ref={ref}
        label={label}
        value={value}
        onChange={(v) => { onChange(v); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Buscar en HandicApp"
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
      />
      {open && results.length > 0 ? results.slice(0, 5).map((r) => (
        <View key={r.id}>
          <Separator indent={16} />
          <Row
            title={r.name}
            value={r.registration_number ? `#${r.registration_number}` : undefined}
            tinted
            onPress={() => { haptic.selection(); onSelect(r.id, r.name); onChange(r.name); setOpen(false); }}
            accessibilityLabel={`Elegir ${r.name}`}
          />
        </View>
      )) : null}
    </View>
  );
});

// ──────────────────────────────────────────────
// Formulario edición (hoja)
// ──────────────────────────────────────────────

function PedigreeFormModal({ horseId, onClose }: { horseId: string; onClose: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const { data: existing } = usePedigree(horseId);
  const upsert = useUpsertPedigree(horseId);
  const validate = useValidatePedigree(horseId);
  const [validationResult, setValidationResult] = useState<{ status: string } | null>(null);
  const [initialized, setInitialized] = useState(false);

  const refSireReg = useRef<TextInput>(null);
  const refDamName = useRef<TextInput>(null);
  const refDamReg = useRef<TextInput>(null);
  const refPatSire = useRef<TextInput>(null);
  const refPatDam = useRef<TextInput>(null);
  const refMatSire = useRef<TextInput>(null);
  const refMatDam = useRef<TextInput>(null);

  const [form, setForm] = useState<CreatePedigreeDto>({
    sire_id: undefined, sire_name: '', sire_registration_number: '',
    dam_id: undefined, dam_name: '', dam_registration_number: '',
    paternal_grandsire_name: '', paternal_granddam_name: '',
    maternal_grandsire_name: '', maternal_granddam_name: '',
  });

  // Carga los datos existentes una sola vez, cuando la query resuelve.
  useEffect(() => {
    if (existing && !initialized) {
      setForm({
        sire_id: existing.sire_id ?? undefined,
        sire_name: existing.sire_name ?? existing.sire?.name ?? '',
        sire_registration_number: existing.sire_registration_number ?? '',
        dam_id: existing.dam_id ?? undefined,
        dam_name: existing.dam_name ?? existing.dam?.name ?? '',
        dam_registration_number: existing.dam_registration_number ?? '',
        paternal_grandsire_name: existing.paternal_grandsire_name ?? '',
        paternal_granddam_name: existing.paternal_granddam_name ?? '',
        maternal_grandsire_name: existing.maternal_grandsire_name ?? '',
        maternal_granddam_name: existing.maternal_granddam_name ?? '',
      });
      setInitialized(true);
    }
  }, [existing, initialized]);

  const isPending = upsert.isPending || validate.isPending;

  const handleSave = async (andValidate: boolean) => {
    const dto: CreatePedigreeDto = {
      sire_id: form.sire_id || undefined,
      sire_name: form.sire_name || undefined,
      sire_registration_number: form.sire_registration_number || undefined,
      dam_id: form.dam_id || undefined,
      dam_name: form.dam_name || undefined,
      dam_registration_number: form.dam_registration_number || undefined,
      paternal_grandsire_name: form.paternal_grandsire_name || undefined,
      paternal_granddam_name: form.paternal_granddam_name || undefined,
      maternal_grandsire_name: form.maternal_grandsire_name || undefined,
      maternal_granddam_name: form.maternal_granddam_name || undefined,
    };
    try {
      await upsert.mutateAsync(dto);
      if (andValidate) {
        const result = await validate.mutateAsync();
        setValidationResult(result);
      } else {
        haptic.success();
        toast.success('Pedigrí guardado');
        onClose();
      }
    } catch {
      haptic.error();
      toast.error('No se pudo guardar el pedigrí. Probá de nuevo.');
    }
  };

  const resultMap: Record<string, { Icon: typeof CheckCircle2; title: string; msg: string; color: string }> = {
    verified: { Icon: CheckCircle2,  title: 'Pedigrí verificado',   msg: 'Los datos coinciden con registros oficiales.', color: c.success },
    partial:  { Icon: AlertTriangle, title: 'Validación parcial',   msg: 'Algunos datos coinciden. Revisá y corregí para mejorar el resultado.', color: c.warning },
    failed:   { Icon: XCircle,       title: 'Sin coincidencias',    msg: 'No se encontró en ningún registro oficial. Revisá cómo está escrito el nombre.', color: c.danger },
    disputed: { Icon: AlertTriangle, title: 'Datos inconsistentes', msg: 'Distintas fuentes muestran información contradictoria.', color: c.danger },
  };
  const resultCfg = validationResult
    ? (resultMap[validationResult.status] ?? { Icon: Info, title: validationResult.status, msg: '', color: c.textMuted })
    : null;
  const ResultIcon = resultCfg?.Icon;

  const closeResult = () => { setValidationResult(null); onClose(); };
  const set = (k: keyof CreatePedigreeDto) => (v: string) => setForm((x) => ({ ...x, [k]: v }));

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.isDark ? c.elevated : c.bg }}>
        <SheetHeader
          title="Editar pedigrí"
          onCancel={onClose}
          onDone={() => { haptic.light(); handleSave(false); }}
          saving={upsert.isPending && !validate.isPending}
          doneDisabled={isPending}
        />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            <Section header="Padre">
              <HorseSearchField
                label="Nombre"
                value={form.sire_name ?? ''}
                onChange={(v) => setForm((x) => ({ ...x, sire_name: v, sire_id: undefined }))}
                onSelect={(id, name) => setForm((x) => ({ ...x, sire_id: id, sire_name: name }))}
                returnKeyType="next"
                onSubmitEditing={() => refSireReg.current?.focus()}
              />
              <CampoFila ref={refSireReg} label="Registro" value={form.sire_registration_number ?? ''}
                onChange={set('sire_registration_number')} placeholder="Opcional" autoCapitalize="characters"
                returnKeyType="next" onSubmitEditing={() => refDamName.current?.focus()} />
            </Section>

            <Section header="Madre">
              <HorseSearchField
                ref={refDamName}
                label="Nombre"
                value={form.dam_name ?? ''}
                onChange={(v) => setForm((x) => ({ ...x, dam_name: v, dam_id: undefined }))}
                onSelect={(id, name) => setForm((x) => ({ ...x, dam_id: id, dam_name: name }))}
                returnKeyType="next"
                onSubmitEditing={() => refDamReg.current?.focus()}
              />
              <CampoFila ref={refDamReg} label="Registro" value={form.dam_registration_number ?? ''}
                onChange={set('dam_registration_number')} placeholder="Opcional" autoCapitalize="characters"
                returnKeyType="next" onSubmitEditing={() => refPatSire.current?.focus()} />
            </Section>

            <Section header="Abuelos" footer="Opcional. Completá los que sepas.">
              <CampoFila ref={refPatSire} label="Abuelo paterno" value={form.paternal_grandsire_name ?? ''}
                onChange={set('paternal_grandsire_name')} placeholder="Nombre"
                returnKeyType="next" onSubmitEditing={() => refPatDam.current?.focus()} />
              <CampoFila ref={refPatDam} label="Abuela paterna" value={form.paternal_granddam_name ?? ''}
                onChange={set('paternal_granddam_name')} placeholder="Nombre"
                returnKeyType="next" onSubmitEditing={() => refMatSire.current?.focus()} />
              <CampoFila ref={refMatSire} label="Abuelo materno" value={form.maternal_grandsire_name ?? ''}
                onChange={set('maternal_grandsire_name')} placeholder="Nombre"
                returnKeyType="next" onSubmitEditing={() => refMatDam.current?.focus()} />
              <CampoFila ref={refMatDam} label="Abuela materna" value={form.maternal_granddam_name ?? ''}
                onChange={set('maternal_granddam_name')} placeholder="Nombre" returnKeyType="done" />
            </Section>

            {(upsert.isError || validate.isError) ? (
              <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, marginTop: 12 }]}>
                No se pudo guardar. Probá de nuevo.
              </Text>
            ) : null}

            <View style={{ paddingHorizontal: ui.inset, marginTop: 28, gap: 8 }}>
              <Button
                title="Guardar y verificar"
                kind="secondary"
                loading={validate.isPending}
                disabled={isPending}
                icon={<ShieldCheck size={18} color={c.brand} strokeWidth={2.2} />}
                onPress={() => handleSave(true)}
              />
              <Text style={[ios.footnote, { color: c.textMuted, paddingHorizontal: 20, textAlign: 'center' }]}>
                Verificar consulta Stud Book Argentino, SRA y PedigreeQuery.
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>

      {/* ─── Resultado de la validación ─── */}
      <FormSheet visible={!!validationResult} onClose={closeResult} title={resultCfg?.title ?? 'Verificación'}>
        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
          {ResultIcon && resultCfg ? (
            <View style={{ marginBottom: 16 }}>
              <ResultIcon size={48} color={resultCfg.color} strokeWidth={2} />
            </View>
          ) : null}
          {resultCfg?.msg ? <Text style={[ios.body, { color: c.textMuted, textAlign: 'center' }]}>{resultCfg.msg}</Text> : null}
          <Button title="Listo" onPress={closeResult} style={{ marginTop: 24, alignSelf: 'stretch' }} />
        </View>
      </FormSheet>
    </Modal>
  );
}

// ──────────────────────────────────────────────
// Estado de la verificación
// ──────────────────────────────────────────────

const FUENTES: Record<string, string> = { studbook_ar: 'Stud Book', sra: 'SRA', pedigreequery: 'PedigreeQuery', manual_admin: 'Admin' };

/** Resume las validaciones (la última por fuente) en un estado, un texto y las fuentes. */
function resumenValidacion(validations: PedigreeValidation[], c: ThemeColors) {
  if (!validations.length) return null;
  const bySource: Record<string, PedigreeValidation> = {};
  for (const v of validations) if (!bySource[v.source]) bySource[v.source] = v;
  const latest = Object.values(bySource);
  const fuentes = latest.map((v) => FUENTES[v.source] ?? v.source).join(', ');
  if (latest.some((v) => v.status === 'validated')) return { title: 'Verificado', msg: 'Los datos coinciden con registros oficiales.', color: c.success, Icon: CheckCircle2, fuentes };
  if (latest.some((v) => v.status === 'partial')) return { title: 'Parcial', msg: 'Algunos datos coinciden. Editá y volvé a verificar.', color: c.warning, Icon: AlertTriangle, fuentes };
  if (latest.some((v) => v.status === 'disputed')) return { title: 'Inconsistente', msg: 'Las fuentes se contradicen. Requiere revisión manual.', color: c.danger, Icon: XCircle, fuentes };
  if (latest.every((v) => v.status === 'failed')) return { title: 'No encontrado', msg: 'Sin coincidencias en los registros. Revisá nombres y números.', color: c.textMuted, Icon: Circle, fuentes };
  return null;
}

// ──────────────────────────────────────────────
// Pantalla principal
// ──────────────────────────────────────────────

/**
 * Genealogía del caballo: árbol (caballo → padres → abuelos), estado de la
 * verificación contra registros oficiales, acciones y documentos adjuntos.
 * Es el contenido scrolleable de la pantalla: `header` va arriba de todo
 * (p. ej. las pestañas del padrón y los vitales del caballo).
 */
export function PedigreeTab({ horseId, horseName, canEdit, header }: {
  horseId: string;
  horseName?: string;
  canEdit: boolean;
  header?: ReactNode;
}) {
  const { c } = useTheme();
  const pie = usePieConBarra();
  const [showForm, setShowForm] = useState(false);
  const { data: pedigree, isLoading } = usePedigree(horseId);
  const { data: validations = [] } = usePedigreeValidations(horseId);
  const validate = useValidatePedigree(horseId);

  const contenido = () => {
    if (isLoading) {
      return <View style={{ marginTop: 20 }}><PedigreeTreeSkeleton /></View>;
    }

    if (!pedigree) {
      return (
        <View style={{ alignItems: 'center', paddingHorizontal: 32, paddingTop: 48, gap: 8 }}>
          <Network size={48} color={c.textFaint} strokeWidth={1.75} />
          <Text style={[ios.title3, { color: c.text, marginTop: 8 }]}>Sin pedigrí</Text>
          <Text style={[ios.subhead, { color: c.textMuted, textAlign: 'center' }]}>
            Cargá el padre y la madre para armar el árbol y verificarlo con los registros oficiales.
          </Text>
          {canEdit ? (
            <Button
              small
              title="Agregar pedigrí"
              icon={<Plus size={16} color={c.onBrand} strokeWidth={2.4} />}
              onPress={() => setShowForm(true)}
              style={{ marginTop: 8 }}
            />
          ) : null}
        </View>
      );
    }

    const hasSire = !!(pedigree.sire?.name ?? pedigree.sire_name);
    const hasDam = !!(pedigree.dam?.name ?? pedigree.dam_name);
    const hasData = hasSire || hasDam;
    const estado = resumenValidacion(validations, c);
    const EstadoIcon = estado?.Icon;

    return (
      <>
        <Section header="Árbol genealógico" style={{ marginHorizontal: 0 }} inset={false}>
          {hasData ? (
            // El árbol entra entero: es UNA figura, no una lista.
            <Animated.View entering={FadeIn.duration(duration.enter).easing(easing.outQuart.factory())} style={{ backgroundColor: c.bg, paddingBottom: 4 }}>
              <PedigreeTree horseName={horseName ?? 'Caballo'} pedigree={pedigree as any} />
            </Animated.View>
          ) : (
            <View style={{ backgroundColor: c.bg, paddingHorizontal: 20 }}>
              <Text style={[ios.subhead, { color: c.textMuted }]}>Todavía no se cargó el padre ni la madre.</Text>
            </View>
          )}
        </Section>

        <Section
          header="Verificación"
          footer={estado ? estado.msg : hasData ? 'Datos guardados. Verificalos con los registros oficiales.' : undefined}
        >
          <Row
            title="Estado"
            subtitle={estado?.fuentes || undefined}
            value={estado ? estado.title : 'Sin verificar'}
            valueStyle={estado ? { color: estado.color, fontWeight: '600' } : undefined}
            right={EstadoIcon && estado ? <EstadoIcon size={18} color={estado.color} strokeWidth={2.2} style={{ marginLeft: 6 }} /> : undefined}
          />
          {canEdit ? (
            <Row
              title={hasData ? 'Editar pedigrí' : 'Agregar padre y madre'}
              tinted
              left={<IconTile color={c.sys.gray}><Pencil size={16} color="#fff" strokeWidth={2.4} /></IconTile>}
              onPress={() => setShowForm(true)}
            />
          ) : null}
          {canEdit && hasData ? (
            <Row
              title={validate.isPending ? 'Verificando…' : 'Verificar con registros oficiales'}
              tinted
              disabled={validate.isPending}
              left={<IconTile color={c.sys.green}><ShieldCheck size={16} color="#fff" strokeWidth={2.4} /></IconTile>}
              right={validate.isPending ? <ActivityIndicator color={c.brand} /> : undefined}
              onPress={() => validate.mutate()}
            />
          ) : null}
        </Section>

        {(pedigree.documents?.length ?? 0) > 0 ? (
          <Section header="Documentos adjuntos" separatorIndent={58}>
            {pedigree.documents!.map((doc) => (
              <Row
                key={doc.id}
                title={doc.file_name}
                left={<IconTile color={c.sys.gray}><File size={16} color="#fff" strokeWidth={2.4} /></IconTile>}
              />
            ))}
          </Section>
        ) : null}
      </>
    );
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
      >
        {header}
        {contenido()}
      </ScrollView>
      {showForm ? <PedigreeFormModal horseId={horseId} onClose={() => setShowForm(false)} /> : null}
    </>
  );
}

const f = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16, gap: 12 },
  input: { flex: 1, textAlign: 'right', paddingVertical: 14 },
});
