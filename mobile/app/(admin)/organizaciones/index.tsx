import { ScrollView } from 'react-native';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EmptyState } from '../../../components/EmptyState';

// TODO(cierre-v1): pantalla del superadmin según render nativo-admin-organizaciones.png.
export default function AdminOrganizaciones() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ flexGrow: 1 }}>
      <ScreenHeader title="Organizaciones" large />
      <EmptyState icon="business-outline" title="Organizaciones" message="Disponible en la web." />
    </ScrollView>
  );
}
