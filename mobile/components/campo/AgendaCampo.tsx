import { View } from 'react-native';
import { useTheme } from '../../lib/theme';

// TODO(cierre-v1): agenda del jinete (nativo-jinete-agenda) y del peón.
export function AgendaCampo() {
  const { c } = useTheme();
  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
