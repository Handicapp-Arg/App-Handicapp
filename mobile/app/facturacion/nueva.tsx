import { useState, useMemo, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, Pressable } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus, Check, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react-native';
import { useCreateBill } from '../../hooks/use-billing';
import { useHorses } from '../../hooks/use-horses';
import { formatMoney, numeroAR } from '../../lib/currency';
import { ScreenHeader } from '../../components/ScreenHeader';
import { FormSheet } from '../../components/FormSheet';
import { BottomSheet } from '../../components/BottomSheet';
import { ActionSheet, type Accion } from '../../components/ActionSheet';
import { SwipeableRow } from '../../components/SwipeableRow';
import { Routes } from '../../lib/routes';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { useToast } from '../../components/Toast';
import { Section, Row, Button, IconTile, ios, ui } from '../../components/ui';
import { SoloParaRol } from '../../components/SoloParaRol';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const CURRENCY_LABELS: Record<'ARS' | 'USD', string> = {
  ARS: 'Pesos ($)',
  USD: 'Dólares (US$)',
};

interface DraftItem { description: string; quantity: number; unit_price: number }

/** Hoja de período: flechas de año arriba y grilla de meses con tilde en el elegido. */
function PeriodoSheet({ visible, onClose, month, year, onChangeMonth, onChangeYear }: {
  visible: boolean;
  onClose: () => void;
  month: number;
  year: number;
  onChangeMonth: (m: number) => void;
  onChangeYear: (y: number) => void;
}) {
  const { c } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Período">
      <View style={st.yearRow}>
        <Pressable
          style={st.yearBtn}
          onPress={() => { haptic.selection(); onChangeYear(year - 1); }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Año anterior"
        >
          <ChevronLeft size={22} color={c.brand} strokeWidth={2.4} />
        </Pressable>
        <Text style={[ios.headline, { color: c.text, minWidth: 64, textAlign: 'center', fontVariant: ['tabular-nums'] }]}>{year}</Text>
        <Pressable
          style={st.yearBtn}
          onPress={() => { haptic.selection(); onChangeYear(year + 1); }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Año siguiente"
        >
          <ChevronRight size={22} color={c.brand} strokeWidth={2.4} />
        </Pressable>
      </View>
      <View style={st.mesGrid}>
        {MESES.map((m, idx) => {
          const activo = idx + 1 === month;
          return (
            <Pressable
              key={m}
              style={st.mesCelda}
              onPress={() => { haptic.selection(); onChangeMonth(idx + 1); onClose(); }}
              accessibilityRole="button"
              accessibilityState={{ selected: activo }}
              accessibilityLabel={m}
            >
              <View style={[st.mesPill, activo && { backgroundColor: c.brandSoft }]}>
                {activo ? <Check size={15} color={c.brand} strokeWidth={2.6} /> : null}
                <Text style={[ios.body, { color: activo ? c.brand : c.text, fontWeight: activo ? '600' : '400' }]}>{m.slice(0, 3)}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

/** Hoja chica para agregar un ítem: campos dentro de una lista agrupada. */
function AddItemSheet({ visible, onClose, onAdd }: {
  visible: boolean;
  onClose: () => void;
  onAdd: (item: DraftItem) => void;
}) {
  const { c } = useTheme();
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const cantidadRef = useRef<TextInput>(null);
  const precioRef = useRef<TextInput>(null);

  const reset = () => { setDescription(''); setQuantity('1'); setUnitPrice(''); };
  const canAdd = description.trim().length > 0 && numeroAR(unitPrice) > 0 && (numeroAR(quantity || '1') > 0);

  const handleAdd = () => {
    if (!canAdd) return;
    haptic.light();
    onAdd({ description: description.trim(), quantity: numeroAR(quantity || '1'), unit_price: numeroAR(unitPrice) });
    reset();
    onClose();
  };

  const campo = [ios.body, st.campoInput, { color: c.text }];

  return (
    <FormSheet
      visible={visible}
      onClose={() => { reset(); onClose(); }}
      title="Agregar ítem"
      footer={<Button title="Agregar" onPress={handleAdd} disabled={!canAdd} style={{ flex: 1 }} />}
    >
      <View style={[st.grupoHoja, { backgroundColor: c.surface }]}>
        <TextInput
          style={campo}
          value={description}
          onChangeText={setDescription}
          placeholder="Concepto (ej: pensión mensual)"
          placeholderTextColor={c.textFaint}
          returnKeyType="next"
          onSubmitEditing={() => cantidadRef.current?.focus()}
          blurOnSubmit={false}
          autoFocus
        />
        <View style={[st.sep, { backgroundColor: c.border }]} />
        <View style={st.campoFila}>
          <Text style={[ios.body, { color: c.text }]}>Cantidad</Text>
          <TextInput
            ref={cantidadRef}
            style={[ios.body, st.campoDerecha, { color: c.text }]}
            value={quantity}
            onChangeText={setQuantity}
            placeholder="1"
            placeholderTextColor={c.textFaint}
            keyboardType="decimal-pad"
            returnKeyType="next"
            onSubmitEditing={() => precioRef.current?.focus()}
            blurOnSubmit={false}
          />
        </View>
        <View style={[st.sep, { backgroundColor: c.border }]} />
        <View style={st.campoFila}>
          <Text style={[ios.body, { color: c.text }]}>Precio unitario</Text>
          <TextInput
            ref={precioRef}
            style={[ios.body, st.campoDerecha, { color: c.text }]}
            value={unitPrice}
            onChangeText={setUnitPrice}
            placeholder="0"
            placeholderTextColor={c.textFaint}
            keyboardType="decimal-pad"
            returnKeyType="done"
            onSubmitEditing={handleAdd}
          />
        </View>
      </View>
    </FormSheet>
  );
}

function NuevaFacturaScreenPantalla() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { user } = useAuth();
  const { data: horses } = useHorses();
  const createBill = useCreateBill();
  const toast = useToast();

  // Facturables: caballos ajenos que están en la caballeriza, sea como
  // establecimiento o por pertenecer a una de sus organizaciones (el mismo
  // criterio que valida el backend en `assertRelacionComercial`).
  const boardedHorses = useMemo(
    () => (horses ?? []).filter((h) => h.owner_id !== user?.id && (h.establishment_id || h.organization_id)),
    [horses, user?.id],
  );

  const [horseId, setHorseId] = useState('');
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [currency, setCurrency] = useState<'ARS' | 'USD'>('ARS');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [notes, setNotes] = useState('');
  const [addingItem, setAddingItem] = useState(false);
  const [sheet, setSheet] = useState<'caballo' | 'periodo' | 'moneda' | null>(null);

  const selectedHorse = boardedHorses.find((h) => h.id === horseId);
  const ownerId = selectedHorse?.owner_id ?? '';

  const removeItem = (i: number) => { haptic.light(); setItems((prev) => prev.filter((_, idx) => idx !== i)); };

  const total = items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
  const canSubmit = !!horseId && !!ownerId && items.length > 0 && !createBill.isPending;
  const isDirty = !!horseId || items.length > 0 || !!notes.trim();

  // Confirma al salir (atrás, gesto o botón físico) solo si hay cambios.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!isDirty) return;
      e.preventDefault();
      Alert.alert('¿Descartar cambios?', 'Vas a perder lo que cargaste.', [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty]);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    haptic.medium();
    try {
      const bill = await createBill.mutateAsync({
        horse_id: horseId,
        owner_id: ownerId,
        month,
        year,
        currency,
        items,
        notes: notes.trim() || undefined,
      });
      haptic.success();
      router.replace(Routes.factura(bill.id) as never);
    } catch {
      haptic.error();
      toast.error('No se pudo crear la factura. Intentá de nuevo.');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader title="Nueva factura" />

        <Section style={{ marginTop: 8 }}>
          <Row
            title="Caballo"
            value={selectedHorse?.name ?? (boardedHorses.length === 0 ? 'Ninguno en pensión' : 'Elegir')}
            valueStyle={selectedHorse ? { color: c.textMuted } : { color: c.textFaint }}
            chevron
            onPress={() => { if (boardedHorses.length > 0) setSheet('caballo'); }}
          />
          <Row title="Período" value={`${MESES[month - 1]} ${year}`} chevron onPress={() => setSheet('periodo')} />
          <Row title="Moneda" value={CURRENCY_LABELS[currency]} chevron onPress={() => setSheet('moneda')} />
          <Row
            title="Propietario"
            value={selectedHorse?.owner?.name ?? 'Sale del caballo'}
            valueStyle={selectedHorse?.owner?.name ? undefined : { color: c.textFaint }}
          />
        </Section>

        <Section header="Ítems" footer={items.length ? 'Deslizá un ítem para quitarlo.' : undefined}>
          {[
            ...items.map((item, i) => (
              <SwipeableRow
                key={`i${i}`}
                acciones={[{
                  label: 'Quitar', Icon: Trash2, color: c.sys.red,
                  onPress: () => removeItem(i),
                  accessibilityLabel: `Quitar ${item.description}`,
                }]}
              >
                <Row
                  title={item.description}
                  subtitle={`${item.quantity} × ${formatMoney(item.unit_price, currency)}`}
                  value={formatMoney(item.quantity * item.unit_price, currency)}
                  valueStyle={{ color: c.text, fontVariant: ['tabular-nums'] }}
                  style={{ backgroundColor: c.surface }}
                />
              </SwipeableRow>
            )),
            <Row
              key="agregar"
              title="Agregar ítem"
              tinted
              left={
                <IconTile color={c.brand} size={24} radius={12}>
                  <Plus size={16} color={c.onBrand} strokeWidth={2.8} />
                </IconTile>
              }
              onPress={() => { haptic.light(); setAddingItem(true); }}
            />,
          ]}
        </Section>

        <Section header="Notas">
          <TextInput
            style={[ios.body, st.notas, { color: c.text }]}
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="Notas para el propietario (opcional)"
            placeholderTextColor={c.textFaint}
          />
        </Section>
      </ScrollView>

      {/* El total vive pegado al botón para leerlo antes de confirmar. */}
      <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={st.totalFila}>
          <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Total</Text>
          <Text style={[ios.title2, { color: c.text, fontVariant: ['tabular-nums'] }]}>{formatMoney(total, currency)}</Text>
        </View>
        <Button title="Crear borrador" onPress={() => { void handleSubmit(); }} disabled={!canSubmit} loading={createBill.isPending} />
      </View>

      <AddItemSheet
        visible={addingItem}
        onClose={() => setAddingItem(false)}
        onAdd={(item) => setItems((prev) => [...prev, item])}
      />

      <ActionSheet
        visible={sheet === 'caballo'}
        onClose={() => setSheet(null)}
        title="Caballo"
        acciones={boardedHorses.map((h): Accion => ({ label: h.name, onPress: () => setHorseId(h.id) }))}
      />
      <ActionSheet
        visible={sheet === 'moneda'}
        onClose={() => setSheet(null)}
        title="Moneda"
        acciones={(['ARS', 'USD'] as const).map((cur): Accion => ({
          label: CURRENCY_LABELS[cur],
          onPress: () => setCurrency(cur),
        }))}
      />
      <PeriodoSheet
        visible={sheet === 'periodo'}
        onClose={() => setSheet(null)}
        month={month}
        year={year}
        onChangeMonth={setMonth}
        onChangeYear={setYear}
      />
    </View>
  );
}

const st = StyleSheet.create({
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 4 },
  yearBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mesGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 8 },
  mesCelda: { width: '25%', height: 52, alignItems: 'center', justifyContent: 'center' },
  mesPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 36, borderRadius: 18 },
  grupoHoja: { borderRadius: ui.groupRadius, overflow: 'hidden' },
  campoInput: { minHeight: ui.rowMin, paddingHorizontal: 16 },
  campoFila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingLeft: 16 },
  campoDerecha: { flex: 1, textAlign: 'right', paddingHorizontal: 16, minHeight: ui.rowMin },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  notas: { minHeight: 100, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 13, textAlignVertical: 'top' },
  footer: { paddingHorizontal: ui.inset, paddingTop: 10, gap: 10 },
  totalFila: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 },
});

export default function NuevaFacturaScreen() {
  return <SoloParaRol seccion="facturacion"><NuevaFacturaScreenPantalla /></SoloParaRol>;
}
