import { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Alert, KeyboardAvoidingView, Platform, Keyboard, Pressable } from 'react-native';
import SignatureScreen, { type SignatureViewRef } from 'react-native-signature-canvas';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, ShieldCheck } from 'lucide-react-native';
import { useContracts, useSignContract } from '../../../hooks/use-contracts';
import { useAuth } from '../../../lib/auth';
import { SoloParaRol } from '../../../components/SoloParaRol';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { Skeleton } from '../../../components/Skeleton';
import { haptic } from '../../../lib/haptics';
import { fechaHumana } from '../../../lib/fechas';
import { useTheme } from '../../../lib/theme';
import { useToast } from '../../../components/Toast';
import { Card, Button, ios, ui } from '../../../components/ui';

function FirmarContratoScreenPantalla() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { c } = useTheme();
  const { data: contracts, isLoading } = useContracts();
  const signContract = useSignContract();
  const toast = useToast();

  const contract = contracts?.find((ct) => ct.id === id) ?? null;

  const [signedName, setSignedName] = useState(user?.name ?? '');
  // El texto entra recortado (el contrato completo tapa el pad) y se despliega
  // acá mismo: ir a otra pantalla en medio de la firma haría perder el trazo.
  const [textoAbierto, setTextoAbierto] = useState(false);
  const signatureRef = useRef<SignatureViewRef>(null);

  const submitSignature = async (signature: string) => {
    if (!contract) return;
    if (!signature || signature === 'data:,') {
      Alert.alert('Falta la firma', 'Dibujá tu firma en el recuadro antes de confirmar.');
      return;
    }
    try {
      await signContract.mutateAsync({ id: contract.id, signature, signed_name: signedName.trim() });
      haptic.success();
      toast.success('Contrato firmado');
      router.back();
    } catch {
      haptic.error();
      toast.error('No se pudo firmar el contrato. Intentá de nuevo.');
    }
  };

  const signatureWebStyle = useMemo(() => `
    .m-signature-pad { box-shadow: none; border: none; margin: 0; background-color: ${c.surface}; }
    .m-signature-pad--body { border: none; }
    .m-signature-pad--body canvas { background-color: ${c.surface}; }
    .m-signature-pad--footer { display: none; margin: 0; }
    body, html { margin: 0; height: 100%; background-color: ${c.surface}; }
  `, [c]);

  if (isLoading || !contract) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: ui.inset, paddingTop: 16, gap: 20 }}>
        <ScreenHeader title="Firmar" />
        <Skeleton width="100%" height={150} borderRadius={ui.groupRadius} />
        <Skeleton width="100%" height={200} borderRadius={ui.groupRadius} />
      </View>
    );
  }

  const estabFirmo = !!contract.establishment_signed_at;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title="Firmar" />

      <View style={st.body}>
        {/* Qué estás por firmar */}
        <Card>
          <Text style={[ios.headline, { color: c.text }]} numberOfLines={1}>{contract.title}</Text>
          <Text style={[ios.subhead, { color: c.textMuted, marginTop: 6, lineHeight: 21 }]} numberOfLines={textoAbierto ? undefined : 4}>
            {contract.body}
          </Text>
          {!textoAbierto ? (
            <Pressable
              onPress={() => { haptic.selection(); setTextoAbierto(true); }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Leer todo el contrato"
              style={{ marginTop: 8 }}
            >
              <Text style={[ios.body, { color: c.brand }]}>Leer todo</Text>
            </Pressable>
          ) : null}
        </Card>

        <View style={st.estados}>
          <View style={st.estado}>
            <Check size={16} color={estabFirmo ? c.success : c.textFaint} strokeWidth={2.6} />
            <Text style={[ios.footnote, { color: c.textMuted, flex: 1 }]}>
              {estabFirmo ? `Firmó la caballeriza · ${fechaHumana(contract.establishment_signed_at)}` : 'La caballeriza todavía no firmó'}
            </Text>
          </View>
          {contract.body_hash ? (
            <View style={st.estado}>
              <ShieldCheck size={16} color={c.success} strokeWidth={2.4} />
              <Text style={[ios.footnote, { color: c.textMuted, flex: 1 }]}>Texto protegido: no se puede cambiar</Text>
            </View>
          ) : null}
        </View>

        <View style={st.padHeader}>
          <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]}>Firmá con el dedo</Text>
          <Pressable
            onPress={() => { haptic.light(); signatureRef.current?.clearSignature(); }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Borrar la firma"
          >
            <Text style={[ios.body, { color: c.brand }]}>Borrar</Text>
          </Pressable>
        </View>

        {/* Sin ScrollView alrededor: el pad captura el trazo completo. */}
        <View style={[st.signPad, { backgroundColor: c.surface }]} onTouchStart={() => Keyboard.dismiss()}>
          <SignatureScreen
            ref={signatureRef}
            onOK={submitSignature}
            onEmpty={() => Alert.alert('Falta la firma', 'Dibujá tu firma en el recuadro antes de confirmar.')}
            webStyle={signatureWebStyle}
            penColor={c.text}
            backgroundColor="transparent"
            autoClear={false}
            descriptionText=""
          />
          <View style={[st.padLinea, { backgroundColor: c.border }]} />
          {/* El nombre es lo que se guarda como firmante: se puede corregir. */}
          <TextInput
            style={[ios.subhead, st.padNombre, { color: c.textMuted }]}
            value={signedName}
            onChangeText={setSignedName}
            placeholder="Tu nombre completo"
            placeholderTextColor={c.textFaint}
            autoCapitalize="words"
            textContentType="name"
            returnKeyType="done"
          />
        </View>
      </View>

      <View style={{ paddingHorizontal: ui.inset, paddingTop: 10, paddingBottom: insets.bottom + 12 }}>
        <Button
          title="Firmar el contrato"
          onPress={() => { haptic.medium(); signatureRef.current?.readSignature(); }}
          disabled={!signedName.trim()}
          loading={signContract.isPending}
        />
        <Text style={[ios.footnote, { color: c.textMuted, textAlign: 'center', marginTop: 8 }]}>
          Al firmar queda cerrado para las dos partes.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: ui.inset, paddingTop: 8 },
  estados: { paddingHorizontal: 4, paddingTop: 10, gap: 6 },
  estado: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  padHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 18, marginBottom: 8 },
  signPad: { flex: 1, borderRadius: ui.groupRadius, overflow: 'hidden', minHeight: 200 },
  padLinea: { height: StyleSheet.hairlineWidth, marginHorizontal: 24 },
  padNombre: { height: 44, marginHorizontal: 12, paddingHorizontal: 12 },
});

/** Contratos: solo propietario, establecimiento y admin (lib/menu-rol). */
export default function FirmarContratoScreen() {
  return <SoloParaRol seccion="contratos"><FirmarContratoScreenPantalla /></SoloParaRol>;
}
