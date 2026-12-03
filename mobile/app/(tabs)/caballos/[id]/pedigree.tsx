import { View, Text, ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { useHorse, labelSexo } from '../../../../hooks/use-horses';
import { useAuth } from '../../../../lib/auth';
import { useTheme } from '../../../../lib/theme';
import { ScreenHeader } from '../../../../components/ScreenHeader';
import { PedigreeTab, PedigreeTreeSkeleton } from '../../../../components/PedigreeTab';
import { ios } from '../../../../components/ui';
import { PadronTabs } from '../../../padron/[id]/index';

export default function PedigreeScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const { can, user } = useAuth();
  const { c } = useTheme();

  const { data: horse, isLoading } = useHorse(id);

  // Mientras carga: misma barra y misma silueta de árbol que después.
  if (isLoading || !horse) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
        <ScreenHeader title="Genealogía" />
        <View style={{ marginTop: 20 }}><PedigreeTreeSkeleton /></View>
      </ScrollView>
    );
  }

  const canEdit = can('horses', 'update') || (user?.role === 'propietario' && horse.owner_id === user.id) || user?.role === 'admin';

  // "2021 · macho · sangre pura de carrera": descripción corrida, en minúscula.
  const vitales = [
    horse.birth_date ? horse.birth_date.slice(0, 4) : null,
    labelSexo(horse.sex)?.toLowerCase() ?? null,
    horse.breed?.name ? horse.breed.name.toLowerCase() : null,
  ].filter(Boolean).join(' · ');

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title="Genealogía" />
      <PedigreeTab
        horseId={horse.id}
        horseName={horse.name}
        canEdit={canEdit}
        header={(
          <View style={{ paddingTop: 8 }}>
            <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
              <Text style={[ios.title2, { color: c.text }]} numberOfLines={1}>{horse.name}</Text>
              {vitales ? <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>{vitales}</Text> : null}
            </View>
            {/* Las tres caras del registro (Pedigrí / Hijos / Datos) viven en el
                padrón: solo si el caballo está vinculado. */}
            {horse.horse_record_id ? <PadronTabs id={horse.horse_record_id} active="pedigree" /> : null}
          </View>
        )}
      />
    </View>
  );
}
