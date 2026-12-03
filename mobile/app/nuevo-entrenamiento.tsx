import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { SheetHeader } from '../components/ui';
import { useTheme } from '../lib/theme';

// TODO(cierre-v1): hoja "Nuevo entrenamiento" (render nativo-jinete-entrenamiento.png).
export default function NuevoEntrenamiento() {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader title="Nuevo entrenamiento" onCancel={() => router.back()} cancelAsIcon />
    </View>
  );
}
