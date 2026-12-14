import { useEffect } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { HorseshoeH } from '../../components/icons/equine';
import { BotonAcceso, MarcaDeAgua, titulo } from '../../components/auth-dark';
import { abrirLegal } from '../../lib/legal';
import { biometriaDisponible, hayCredencialesGuardadas } from '../../lib/biometria';

/** Entrada escalonada: cada bloque sube y aparece un poco después del anterior. */
const entra = (orden: number) => FadeIn.delay(40 + orden * 40).duration(260);

/**
 * Bienvenida: la cara de la marca para quien no tiene sesión. Negro pleno,
 * el titular y dos caminos. Quien ya dejó guardada su contraseña con Face ID
 * no la ve: pasa directo a Ingresar, que lee la cara solo.
 */
export default function BienvenidaScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      if (!(await biometriaDisponible())) return;
      if (await hayCredencialesGuardadas()) router.replace('/(auth)/login');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={s.root}>
      <LinearGradient
        colors={['#232326', '#000000']}
        start={{ x: 0.85, y: 0 }}
        end={{ x: 0.3, y: 0.62 }}
        style={StyleSheet.absoluteFill}
      />
      <MarcaDeAgua />

      <View style={[s.marca, { top: insets.top + 12 }]}>
        <HorseshoeH size={30} color="#FFFFFF" />
        <Text style={titulo.marca}>HandicApp</Text>
      </View>

      <View style={[s.pie, { paddingBottom: insets.bottom + 16 }]}>
        <Animated.Text entering={entra(1)} style={[titulo.hero, { marginTop: 20 }]} accessibilityRole="header">
          Tus{'\n'}caballos{'\n'}al día
        </Animated.Text>
        <Animated.View entering={entra(2)} style={s.botones}>
          <BotonAcceso title="Ingresar" onPress={() => router.push('/(auth)/login')} />
          <BotonAcceso title="Crear cuenta" contorno onPress={() => router.push('/(auth)/registro')} />
          {/* Texto chico pero toque de 44 pt: cada link es su propio botón. */}
          <View style={s.legal}>
            <Pressable onPress={() => abrirLegal('terminos')} hitSlop={{ top: 8, bottom: 8, left: 12, right: 6 }} style={s.legalLink} accessibilityRole="link">
              <Text style={s.legalTexto}>Términos</Text>
            </Pressable>
            <Text style={s.legalTexto} accessibilityElementsHidden importantForAccessibility="no">·</Text>
            <Pressable onPress={() => abrirLegal('privacidad')} hitSlop={{ top: 8, bottom: 8, left: 6, right: 12 }} style={s.legalLink} accessibilityRole="link">
              <Text style={s.legalTexto}>Privacidad</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000', overflow: 'hidden' },
  marca: { position: 'absolute', left: 24, flexDirection: 'row', alignItems: 'center', gap: 9 },
  pie: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 24 },
  botones: { marginTop: 40, gap: 12 },
  legal: { marginTop: 4, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  legalLink: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 6 },
  legalTexto: { fontSize: 13, lineHeight: 16, color: '#8E8E93' },
});
