import { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, RefreshControl, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Search, XCircle, Building2, KeyRound } from 'lucide-react-native';
import api from '../lib/api';
import { useHorses } from '../hooks/use-horses';
import { useAuth } from '../lib/auth';
import { useBoardingRequests, useCreateBoardingRequest } from '../hooks/use-boarding-requests';
import { ScreenHeader } from '../components/ScreenHeader';
import { Routes } from '../lib/routes';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { useToast } from '../components/Toast';
import { Skeleton } from '../components/Skeleton';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { usePieConBarra } from '../lib/barra';
import { Section, Row, Separator, Button, IconTile, ios, ui } from '../components/ui';
import { OpcionFila, Grupo } from '../components/gestion/Campos';
import { FormSheet } from '../components/FormSheet';
import { conFeature } from '../components/Proximamente';

interface DirectorioItem {
  id: string;
  name: string;
  horse_count: number;
}

function useDirectorio(search: string) {
  return useQuery<DirectorioItem[]>({
    queryKey: ['directorio', search],
    queryFn: async () => {
      const url = search ? `/auth/directorio?search=${encodeURIComponent(search)}` : '/auth/directorio';
      return (await api.get(url)).data;
    },
    staleTime: 60_000,
  });
}

function RequestModal({
  visible,
  establishment,
  onClose,
}: {
  visible: boolean;
  establishment: DirectorioItem | null;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const { data: horses } = useHorses();
  const { data: requests } = useBoardingRequests();
  const create = useCreateBoardingRequest();
  const toast = useToast();
  const [horseId, setHorseId] = useState('');
  const [message, setMessage] = useState('');

  // El FormSheet ya no se destruye al cerrarse: limpiamos el formulario al abrir.
  useEffect(() => {
    if (!visible) return;
    setHorseId(''); setMessage('');
  }, [visible]);

  const alreadyRequested = (hId: string) =>
    establishment && requests?.some((r) => r.horse_id === hId && r.establishment_id === establishment.id && r.status === 'pending');

  const available = (horses ?? []).filter((h) => h.establishment_id !== establishment?.id);

  const handleSubmit = async () => {
    if (!horseId || !establishment) return;
    try {
      await create.mutateAsync({
        horse_id: horseId,
        establishment_id: establishment.id,
        message: message.trim() || undefined,
      });
    } catch {
      haptic.error();
      toast.error('No se pudo enviar el pedido');
      return;
    }
    haptic.success();
    toast.success(`Pedido enviado a ${establishment.name}`);
    onClose();
  };

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Pedir lugar"
      footer={
        <Button
          title="Enviar el pedido"
          onPress={handleSubmit}
          disabled={!horseId || !available.length}
          loading={create.isPending}
          style={{ flex: 1 }}
        />
      }
    >
      {establishment ? (
        <Text style={[ios.subhead, { color: c.textMuted, paddingHorizontal: 4 }]}>
          Le pedís lugar a <Text style={{ fontWeight: '600', color: c.text }}>{establishment.name}</Text> para uno de tus caballos.
        </Text>
      ) : null}

      <View>
        <Text style={[ios.subhead, { color: c.text, fontWeight: '600', paddingLeft: 20, marginBottom: 8 }]}>Caballo</Text>
        {!available.length ? (
          <Text style={[ios.subhead, { color: c.textMuted, paddingHorizontal: 20 }]}>No tenés caballos para alojar en esta caballeriza.</Text>
        ) : (
          <Grupo>
            {available.map((h, i) => {
              const pending = !!alreadyRequested(h.id);
              return (
                <View key={h.id} style={pending ? { opacity: 0.45 } : undefined} pointerEvents={pending ? 'none' : 'auto'}>
                  {i > 0 ? <Separator /> : null}
                  <OpcionFila
                    title={h.name}
                    subtitle={pending ? 'Pedido pendiente' : undefined}
                    selected={horseId === h.id}
                    onPress={() => setHorseId(h.id)}
                  />
                </View>
              );
            })}
          </Grupo>
        )}
      </View>

      <Grupo>
        <TextInput
          style={[ios.body, { color: c.text, minHeight: 88, paddingHorizontal: 16, paddingVertical: 14, textAlignVertical: 'top' }]}
          value={message}
          onChangeText={setMessage}
          placeholder="Mensaje (opcional): presentate"
          placeholderTextColor={c.textFaint}
          selectionColor={c.brand}
          multiline
          accessibilityLabel="Mensaje para la caballeriza"
        />
      </Grupo>
    </FormSheet>
  );
}

function DirectorioScreen() {
  const pie = usePieConBarra();
  const router = useRouter();
  const { user } = useAuth();
  const { c } = useTheme();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [requesting, setRequesting] = useState<DirectorioItem | null>(null);
  const { data, isLoading, isError, refetch, isRefetching } = useDirectorio(debouncedSearch);
  const { data: myRequests } = useBoardingRequests();
  const { data: horses } = useHorses();

  const isPropietario = user?.role === 'propietario';

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearch = (v: string) => {
    setSearch(v);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedSearch(v), 400);
  };
  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  const pendingForEstab = (estabId: string) =>
    myRequests?.some((r) => r.establishment_id === estabId && r.status === 'pending');

  // "La tuya": la caballeriza donde ya están tus caballos. Sale de los caballos
  // propios, no de un campo del directorio (el backend no manda esa relación).
  const { miEstab, otras, misCaballos } = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const h of horses ?? []) {
      if (h.establishment_id) conteo.set(h.establishment_id, (conteo.get(h.establishment_id) ?? 0) + 1);
    }
    const lista = data ?? [];
    const mia = lista.find((e) => conteo.has(e.id)) ?? null;
    return {
      miEstab: mia,
      otras: mia ? lista.filter((e) => e.id !== mia.id) : lista,
      misCaballos: mia ? (conteo.get(mia.id) ?? 0) : 0,
    };
  }, [data, horses]);

  const pendientes = myRequests?.filter((r) => r.status === 'pending') ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
      >
        <ScreenHeader title="Caballerizas" backTo={Routes.mas} />

        {/* Campo de búsqueda de iOS */}
        <View style={[s.buscador, { backgroundColor: c.surfaceAlt }]}>
          <Search size={18} color={c.textMuted} strokeWidth={2.2} />
          <TextInput
            style={[ios.body, s.buscadorInput, { color: c.text }]}
            value={search}
            onChangeText={handleSearch}
            placeholder="Buscar por nombre"
            placeholderTextColor={c.textFaint}
            selectionColor={c.brand}
            autoCapitalize="none"
            accessibilityLabel="Buscar caballerizas"
          />
          {search.length > 0 ? (
            <Pressable
              onPress={() => { setSearch(''); setDebouncedSearch(''); haptic.selection(); }}
              accessibilityRole="button"
              accessibilityLabel="Limpiar búsqueda"
              hitSlop={8}
            >
              <XCircle size={17} color={c.textMuted} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>

        {isPropietario && pendientes.length > 0 ? (
          <Text style={[ios.footnote, s.aviso, { color: c.warning }]}>
            {pendientes.length === 1 ? 'Tenés un pedido esperando respuesta' : `Tenés ${pendientes.length} pedidos esperando respuesta`}
          </Text>
        ) : null}

        {isError && !data ? (
          <ErrorState onRetry={() => refetch()} />
        ) : isLoading ? (
          <View style={[s.esqueleto, { backgroundColor: c.surface }]}>
            {Array.from({ length: 4 }).map((_, i) => (
              <View key={i} style={s.esqueletoFila}>
                <Skeleton width={30} height={30} borderRadius={8} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton width="55%" height={15} />
                  <Skeleton width="35%" height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : !data?.length ? (
          <EmptyState
            icon="business-outline"
            title={search ? 'Sin resultados' : 'Sin caballerizas'}
            message={search ? `No encontramos nada para "${search}".` : 'Todavía no hay caballerizas registradas.'}
          />
        ) : (
          <>
            {miEstab ? (
              <Section header="La tuya">
                <Row
                  title={miEstab.name}
                  subtitle={`${misCaballos} ${misCaballos === 1 ? 'caballo tuyo' : 'caballos tuyos'} · ${miEstab.horse_count} en total`}
                  left={<IconTile color={c.brand}><Building2 size={17} color={c.onBrand} strokeWidth={2.4} /></IconTile>}
                />
              </Section>
            ) : null}

            {otras.length > 0 ? (
              <Section header={miEstab ? 'Otras caballerizas' : 'Caballerizas'} separatorIndent={58}>
                {otras.map((item) => {
                  const hasPending = pendingForEstab(item.id);
                  return (
                    <Row
                      key={item.id}
                      title={item.name}
                      subtitle={item.horse_count === 0
                        ? 'Sin caballos alojados'
                        : `${item.horse_count} caballo${item.horse_count !== 1 ? 's' : ''} en pensión`}
                      left={<IconTile color={c.sys.gray}><Building2 size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
                      right={isPropietario ? (
                        hasPending
                          ? <Text style={[ios.subhead, { color: c.textMuted }]}>Pedido enviado</Text>
                          : <Button title="Pedir lugar" kind="secondary" small onPress={() => setRequesting(item)} accessibilityLabel={`Pedir lugar en ${item.name}`} />
                      ) : undefined}
                    />
                  );
                })}
              </Section>
            ) : null}
          </>
        )}

        {/* Atajo al código de invitación: es la otra forma de entrar. */}
        <Section>
          <Row
            title="¿Te invitaron con un código?"
            subtitle="Sumate directo a esa caballeriza"
            left={<IconTile color={c.brand}><KeyRound size={17} color={c.onBrand} strokeWidth={2.4} /></IconTile>}
            chevron
            onPress={() => router.push(Routes.unirme as never)}
          />
        </Section>
      </ScrollView>

      <RequestModal visible={!!requesting} establishment={requesting} onClose={() => setRequesting(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 40, paddingHorizontal: 12, borderRadius: 999,
    marginHorizontal: ui.inset, marginTop: 4,
  },
  buscadorInput: { flex: 1, height: '100%' },
  aviso: { paddingHorizontal: 36, marginTop: 10 },
  esqueleto: { marginHorizontal: ui.inset, marginTop: 20, borderRadius: ui.groupRadius, overflow: 'hidden' },
  esqueletoFila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
});

// Sección "próximamente" (ver lib/features.ts): apagada, muestra Proximamente.
export default conFeature('directorio', DirectorioScreen);
