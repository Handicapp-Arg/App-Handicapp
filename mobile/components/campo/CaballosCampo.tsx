import { View } from 'react-native';
import { useTheme } from '../../lib/theme';

// TODO(cierre-v1): lista de caballos del peón (nativo-peon-caballos) y del jinete (nativo-jinete-caballos).
export function CaballosCampo() {
  const { c } = useTheme();
  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
