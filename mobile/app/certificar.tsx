import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { SheetHeader } from '../components/ui';
import { useTheme } from '../lib/theme';

// TODO(cierre-v1): hoja "Certificar / cargar evento sanitario" (render nativo-vet-certificar.png).
export default function Certificar() {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader title="Certificar" onCancel={() => router.back()} />
    </View>
  );
}
