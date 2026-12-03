import { ScrollView } from 'react-native';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EmptyState } from '../../../components/EmptyState';

// TODO(cierre-v1): pantalla del superadmin según render nativo-admin-permisos.png.
export default function AdminPermisos() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ flexGrow: 1 }}>
      <ScreenHeader title="Permisos" large />
      <EmptyState icon="business-outline" title="Permisos" message="Disponible en la web." />
    </ScrollView>
  );
}
