import { ScrollView } from 'react-native';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EmptyState } from '../../../components/EmptyState';

// TODO(cierre-v1): pantalla del superadmin según render nativo-admin-planes.png.
export default function AdminPlanes() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ flexGrow: 1 }}>
      <ScreenHeader title="Planes" large />
      <EmptyState icon="business-outline" title="Planes" message="Disponible en la web." />
    </ScrollView>
  );
}
