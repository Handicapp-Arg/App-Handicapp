import { View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Baby, HeartPulse, ShieldCheck, Stethoscope, type LucideIcon } from 'lucide-react-native';

import { SheetHeader, Section, Row, IconTile } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { Routes } from '../lib/routes';
import { useScrollHoja } from '../hooks/use-scroll-hoja';

/**
 * Lo que abre el "+" para quien carga reproducción (haras o veterinario de
 * yeguas): lo de siempre de su rol y, aparte, Servicio, Control o Parto. Al
 * elegir, esta hoja se reemplaza por la del alta.
 */
export default function NuevoRegistroSheet() {
  const scrollHoja = useScrollHoja();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { user } = useAuth();
  const esVet = user?.role === 'veterinario';

  const ir = (path: string) => router.replace(path as never);
  const tile = (Icon: LucideIcon, color: string) => (
    <IconTile color={color}><Icon size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView {...scrollHoja} stickyHeaderIndices={[0]} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        {/* Encabezado fijo dentro de la lista: en iOS 26 la lista de una hoja se
            dibujaba encima de un encabezado hermano (Cancelar / ✓ tapados). */}
        <SheetHeader title="Agregar" onCancel={() => router.back()} />
        <Section style={{ marginTop: 8 }} separatorIndent={58}>
          {esVet ? (
            <Row title="Evento sanitario" subtitle="Vacuna, análisis, tratamiento" left={tile(ShieldCheck, c.sys.pink)} chevron onPress={() => ir('/certificar')} />
          ) : (
            <Row title="Evento" subtitle="Salud, entrenamiento, gasto, nota" left={tile(Activity, c.sys.green)} chevron onPress={() => ir('/nuevo-evento')} />
          )}
        </Section>
        <Section header="Reproducción" separatorIndent={58}>
          <Row title="Servicio" subtitle="Monta, inseminación o transferencia" left={tile(HeartPulse, c.sys.blue)} chevron onPress={() => ir(Routes.servicioNuevo())} />
          <Row title="Control" subtitle="Ecografía de preñez" left={tile(Stethoscope, c.sys.orange)} chevron onPress={() => ir(Routes.controlNuevo())} />
          <Row title="Parto" subtitle="Nacimiento o pérdida" left={tile(Baby, c.brand)} chevron onPress={() => ir(Routes.partoNuevo())} />
        </Section>
      </ScrollView>
    </View>
  );
}
