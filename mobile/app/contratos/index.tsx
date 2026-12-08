import { useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { FileSignature, Check, X, Plus, FilePen } from 'lucide-react-native';
import { useContracts, type Contract } from '../../hooks/use-contracts';
import { useAuth } from '../../lib/auth';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Routes } from '../../lib/routes';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { haptic } from '../../lib/haptics';
import { fechaHumana } from '../../lib/fechas';
import { useTheme } from '../../lib/theme';
import { usePieConBarra } from '../../lib/barra';
import { Section, Row, IconTile, Pill, Separator, ios, ui } from '../../components/ui';
import { SoloParaRol } from '../../components/SoloParaRol';

/** Fecha corta "3 sep" (sin el día de la semana ni "Hoy"). */
const fechaCorta = (iso: string | null | undefined) => {
  const f = fechaHumana(iso);
  // "vie 5 sep" -> "5 sep"; "Hoy"/"Ayer" quedan como están.
  const partes = f.split(' ');
  return partes.length >= 3 && !/\d/.test(partes[0]) ? partes.slice(1).join(' ') : f;
};

/** Paso de firma: círculo verde con tilde (firmó) o aro naranja punteado (falta). */
function PasoFirma({ firmo, quien, detalle, conLinea }: {
  firmo: boolean; quien: string; detalle: string; conLinea?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View style={st.paso}>
      <View style={st.pasoIcono}>
        {firmo ? (
          <View style={[st.circulo, { backgroundColor: c.sys.green }]}>
            <Check size={14} color="#FFFFFF" strokeWidth={3} />
          </View>
        ) : (
          <View style={[st.circulo, st.punteado, { borderColor: c.sys.orange }]}>
            <View style={[st.puntoCentro, { backgroundColor: c.sys.orange }]} />
          </View>
        )}
        {conLinea ? <View style={[st.linea, { backgroundColor: c.borderStrong }]} /> : null}
      </View>
      <Text style={[ios.body, { color: c.text, flex: 1 }]} numberOfLines={1}>{quien}</Text>
      <Text style={[ios.subhead, { color: firmo ? c.textMuted : c.warning, fontWeight: firmo ? '400' : '600' }]}>{detalle}</Text>
    </View>
  );
}

/** Tarjeta de un contrato pendiente: encabezado, pasos de firma y "Ver contrato". */
function Pendiente({ ct, esPropietario, onPress }: { ct: Contract; esPropietario: boolean; onPress: (id: string) => void }) {
  const { c } = useTheme();
  const contraparte = (esPropietario ? ct.establishment?.name : ct.owner?.name) ?? (esPropietario ? 'La caballeriza' : 'El propietario');
  const yoFirme = esPropietario ? !!ct.signed_at : !!ct.establishment_signed_at;
  const yoCuando = esPropietario ? ct.signed_at : ct.establishment_signed_at;
  const otraFirmo = esPropietario ? !!ct.establishment_signed_at : !!ct.signed_at;
  const otraCuando = esPropietario ? ct.establishment_signed_at : ct.signed_at;

  return (
    <View>
      <View style={st.cabecera}>
        <IconTile color={c.sys.orange} size={40} radius={10}>
          <FileSignature size={20} color="#FFFFFF" strokeWidth={2.2} />
        </IconTile>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[ios.headline, { color: c.text }]} numberOfLines={1}>{ct.title}</Text>
          <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>
            {contraparte} · {fechaCorta(ct.created_at)}
          </Text>
        </View>
        <Pill label="Pendiente" color={c.warning} bg={c.warningSoft} />
      </View>
      <View style={st.pasos}>
        <PasoFirma firmo={yoFirme} quien="Tu firma" detalle={yoFirme ? fechaCorta(yoCuando) : 'Falta firmar'} conLinea />
        <PasoFirma firmo={otraFirmo} quien={contraparte} detalle={otraFirmo ? fechaCorta(otraCuando) : 'Falta firmar'} />
      </View>
      <Separator />
      <Row title="Ver contrato" tinted chevron onPress={() => onPress(ct.id)} />
    </View>
  );
}

function ContratosScreenPantalla() {
  const router = useRouter();
  const pie = usePieConBarra();
  const { user } = useAuth();
  const { c } = useTheme();
  const { data: contracts, isLoading, isError, refetch, isRefetching } = useContracts();

  const isEstab = user?.role === 'establecimiento' || user?.role === 'admin';
  const esPropietario = !isEstab;

  const pendientes = useMemo(() => contracts?.filter((ct) => ct.status === 'pending') ?? [], [contracts]);
  const historial = useMemo(() => contracts?.filter((ct) => ct.status !== 'pending') ?? [], [contracts]);

  const abrirContrato = useCallback((id: string) => {
    router.push(Routes.contrato(id) as never);
  }, [router]);

  /** Texto de ayuda del primer pendiente, según quién falta. */
  const ayuda = (() => {
    const ct = pendientes[0];
    if (!ct) return undefined;
    const contraparte = esPropietario ? ct.establishment?.name : ct.owner?.name;
    const yoFirme = esPropietario ? !!ct.signed_at : !!ct.establishment_signed_at;
    if (yoFirme) return `Ya firmaste. Cuando ${contraparte ?? 'la otra parte'} firme, te avisamos y el contrato queda cerrado.`;
    return 'Abrí el contrato para leerlo y firmarlo con el dedo.';
  })();

  const right = isEstab ? (
    <Pressable
      onPress={() => { haptic.medium(); router.push(Routes.contratoNuevo as never); }}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Nuevo contrato"
    >
      <Plus size={24} color={c.brand} strokeWidth={2.4} />
    </Pressable>
  ) : undefined;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
    >
      <ScreenHeader large title="Contratos" right={right} backTo="/(tabs)/perfil" />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 16, gap: 20 }}>
          <Skeleton width="100%" height={220} borderRadius={ui.groupRadius} />
          <Skeleton width="100%" height={66} borderRadius={ui.groupRadius} />
        </View>
      ) : isError && !contracts?.length ? (
        <ErrorState onRetry={refetch} />
      ) : !contracts?.length ? (
        <EmptyState
          icon={FilePen}
          title="Sin contratos"
          message={isEstab ? 'Creá un contrato para que el propietario lo firme desde la app.' : 'No tenés contratos pendientes.'}
          actionLabel={isEstab ? 'Nuevo contrato' : undefined}
          onAction={isEstab ? () => router.push(Routes.contratoNuevo as never) : undefined}
        />
      ) : (
        <>
          {pendientes.length > 0 ? (
            <Section header={pendientes.length === 1 ? 'Pendiente' : 'Pendientes'} footer={ayuda} separatorIndent={0}>
              {pendientes.map((ct) => (
                <Pendiente key={ct.id} ct={ct} esPropietario={esPropietario} onPress={abrirContrato} />
              ))}
            </Section>
          ) : null}

          {historial.length > 0 ? (
            <Section
              header={historial.some((ct) => ct.status === 'signed') ? 'Firmados' : 'Cerrados'}
              separatorIndent={58}
            >
              {historial.map((ct) => {
                const firmado = ct.status === 'signed';
                const contraparte = esPropietario ? ct.establishment?.name : ct.owner?.name;
                const detalle = firmado
                  ? `firmado el ${fechaCorta(ct.signed_at ?? ct.establishment_signed_at ?? ct.created_at)}`
                  : ct.rejection_reason ? `rechazado: ${ct.rejection_reason}` : 'rechazado';
                return (
                  <Row
                    key={ct.id}
                    title={ct.title}
                    subtitle={contraparte ? `${contraparte} · ${detalle}` : detalle.charAt(0).toUpperCase() + detalle.slice(1)}
                    titleStyle={firmado ? undefined : { color: c.textMuted }}
                    left={
                      <IconTile color={firmado ? c.sys.green : c.sys.gray}>
                        {firmado
                          ? <Check size={18} color="#FFFFFF" strokeWidth={2.8} />
                          : <X size={18} color="#FFFFFF" strokeWidth={2.8} />}
                      </IconTile>
                    }
                    chevron
                    onPress={() => abrirContrato(ct.id)}
                  />
                );
              })}
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  pasos: { paddingHorizontal: 16, paddingBottom: 8 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  pasoIcono: { width: 28, alignItems: 'center' },
  circulo: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  punteado: { borderWidth: 2, borderStyle: 'dashed' },
  puntoCentro: { width: 8, height: 8, borderRadius: 4 },
  linea: { position: 'absolute', top: 34, width: 2, height: 18, borderRadius: 1 },
});

export default function ContratosScreen() {
  return <SoloParaRol seccion="contratos"><ContratosScreenPantalla /></SoloParaRol>;
}
