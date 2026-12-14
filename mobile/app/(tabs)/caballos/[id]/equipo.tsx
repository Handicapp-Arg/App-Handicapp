import { useState, type ReactNode } from 'react';
import { View, Text, ScrollView, Alert, Linking, Pressable, RefreshControl } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Home, Phone, UserMinus, ArrowLeftRight } from 'lucide-react-native';

import {
  useHorse, useHorseVets, useRemoveVet,
  useHorseAssignees, useRemoveMember, useHorseMovements,
} from '../../../../hooks/use-horses';
import { useAuth } from '../../../../lib/auth';
import { haptic } from '../../../../lib/haptics';
import { useToast } from '../../../../components/Toast';
import { fechaHumana } from '../../../../lib/fechas';
import { useTheme } from '../../../../lib/theme';
import { usePieConBarra } from '../../../../lib/barra';
import { ScreenHeader } from '../../../../components/ScreenHeader';
import { Avatar } from '../../../../components/Avatar';
import { ErrorState } from '../../../../components/ErrorState';
import { Skeleton } from '../../../../components/Skeleton';
import { SwipeableRow } from '../../../../components/SwipeableRow';
import { VetVerifiedBadge, isVetVerified } from '../../../../components/VerifiedBadge';
import { HojaAsignarVet, HojaAsignarGente, HojaTransferir, ROL_EQUIPO } from '../../../../components/caballo/HojasEquipo';
import { IconTile, Row, Section, ios, ui } from '../../../../components/ui';
import { esDuenioOAdmin, gestionaEquipo } from '../../../../components/caballo/permisos';
import { FichaNoEncontrada } from '../../../../components/caballo/EstadosFicha';

export default function EquipoScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const pie = usePieConBarra();
  const { can, user } = useAuth();
  const { c } = useTheme();
  const toast = useToast();

  const { data: horse, isLoading, isError, refetch, isRefetching } = useHorse(id);
  const { data: horseVets, refetch: refetchVets } = useHorseVets(id);
  const removeVet = useRemoveVet(id);
  // El equipo de trabajo lo arma la caballeriza; los veterinarios, solo el dueño (o el admin).
  const canManageTeam = can('horses', 'update') && gestionaEquipo(user);
  const titulo = gestionaEquipo(user) ? 'Equipo' : 'Movimientos y propiedad';
  const { data: assignees, refetch: refetchAssignees } = useHorseAssignees(id);
  const removeMember = useRemoveMember(id);
  const { data: movements } = useHorseMovements(id);

  const [hoja, setHoja] = useState<'vet' | 'gente' | 'transferir' | null>(null);

  /** Marcar desde la ficha: el teléfono es el dato que se usa, no el mail. */
  const llamar = (phone: string) => {
    haptic.light();
    Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {
      toast.error('No se pudo abrir el teléfono.');
    });
  };

  const handleRemoveVet = (vetUserId: string, vetName: string) => {
    Alert.alert('Quitar veterinario', `¿Quitás a ${vetName} del acceso a ${horse?.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar', style: 'destructive',
        onPress: () => {
          haptic.medium();
          removeVet.mutate(vetUserId, {
            onSuccess: () => haptic.success(),
            onError: () => { haptic.error(); toast.error('No se pudo quitar. Probá de nuevo.'); },
          });
        },
      },
    ]);
  };

  const handleRemoveMember = (memberUserId: string, memberName: string) => {
    Alert.alert('Quitar del equipo', `¿Quitás a ${memberName} del acceso a ${horse?.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar', style: 'destructive',
        onPress: () => {
          haptic.medium();
          removeMember.mutate(memberUserId, {
            onSuccess: () => haptic.success(),
            onError: () => { haptic.error(); toast.error('No se pudo quitar. Probá de nuevo.'); },
          });
        },
      },
    ]);
  };

  if (isError && !horse) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScreenHeader title={titulo} />
        <ErrorState onRetry={refetch} />
      </View>
    );
  }

  if (isLoading) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
        <ScreenHeader title={titulo} />
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 20, gap: 20 }}>
          <Skeleton height={66} borderRadius={ui.groupRadius} />
          <Skeleton height={66 * 3} borderRadius={ui.groupRadius} />
        </View>
      </ScrollView>
    );
  }
  // No llegó (eliminado, sin acceso o sin conexión): no quedarse cargando para siempre.
  if (!horse) return <FichaNoEncontrada onRetry={refetch} />;

  const esPropietario = user?.role === 'propietario' && horse.owner_id === user.id;
  const puedeVets = esDuenioOAdmin(user, horse);

  /** Fila deslizable para quitar (solo si puede gestionar); fondo de superficie para que no se vea la acción debajo. */
  const deslizable = (key: string, nombre: string, quitar: () => void, fila: ReactNode, puede: boolean) => (
    puede ? (
      <SwipeableRow
        key={key}
        acciones={[{ label: 'Quitar', Icon: UserMinus, color: c.sys.red, onPress: quitar, accessibilityLabel: `Quitar a ${nombre}` }]}
      >
        <View style={{ backgroundColor: c.surface }}>{fila}</View>
      </SwipeableRow>
    ) : <View key={key}>{fila}</View>
  );

  const asignar = (label: string, onPress: () => void) => (
    <Pressable onPress={() => { haptic.selection(); onPress(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>Asignar</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title={titulo} />
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => { refetch(); refetchVets(); refetchAssignees(); }}
            tintColor={c.brand}
          />
        )}
      >
        {/* ─── Veterinarios ─── */}
        <Section
          header="Veterinarios"
          headerRight={puedeVets ? asignar('Asignar un veterinario', () => setHoja('vet')) : undefined}
          separatorIndent={64}
          footer={!horseVets?.length ? `${horse.name} no tiene veterinarios asignados.` : undefined}
        >
          {horseVets?.length ? horseVets.map((v) => deslizable(
            v.id, v.user.name, () => handleRemoveVet(v.user_id, v.user.name),
            <Row
              title={v.user.name}
              subtitle={v.user.vet_license_number ? `Mat. ${v.user.vet_license_number}` : 'Sin matrícula cargada'}
              left={<Avatar name={v.user.name} size={36} />}
              right={(
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {isVetVerified(v.user) ? <VetVerifiedBadge /> : null}
                  {v.user.phone ? (
                    <Pressable
                      onPress={() => llamar(v.user.phone as string)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Llamar a ${v.user.name}`}
                      style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Phone size={16} color={c.brand} strokeWidth={2.2} />
                    </Pressable>
                  ) : null}
                </View>
              )}
            />,
            puedeVets,
          )) : (
            <Row
              title={puedeVets ? 'Asignar veterinario' : 'Sin veterinarios'}
              tinted={puedeVets}
              onPress={puedeVets ? () => setHoja('vet') : undefined}
            />
          )}
        </Section>

        {/* ─── Gente a cargo ─── Solo para quien arma el equipo (la caballeriza). */}
        {gestionaEquipo(user) ? (
        <Section
          header="Gente a cargo"
          headerRight={canManageTeam ? asignar('Asignar gente al caballo', () => setHoja('gente')) : undefined}
          separatorIndent={64}
          footer={assignees?.length
            ? (canManageTeam ? 'Deslizá a una persona para quitarla.' : undefined)
            : 'Jinetes y peones solo ven los caballos que les asignes.'}
        >
          {assignees?.length ? assignees.map((m) => deslizable(
            m.id, m.user.name, () => handleRemoveMember(m.user_id, m.user.name),
            <Row
              title={m.user.name}
              subtitle={ROL_EQUIPO[m.user.role] ?? m.user.role}
              left={<Avatar name={m.user.name} size={36} />}
            />,
            canManageTeam,
          )) : (
            <Row
              title={canManageTeam ? 'Asignar al equipo' : 'Sin personas asignadas'}
              tinted={canManageTeam}
              onPress={canManageTeam ? () => setHoja('gente') : undefined}
            />
          )}
        </Section>
        ) : null}

        {/* ─── Dónde está ─── */}
        {horse.establishment?.name ? (
          <Section header="Dónde está" separatorIndent={58}>
            <Row
              title={horse.establishment.name}
              subtitle="Establecimiento a cargo"
              left={<IconTile color={c.surfaceAlt}><Home size={17} color={c.text} strokeWidth={2.2} /></IconTile>}
            />
          </Section>
        ) : null}

        {/* ─── Propiedad ─── */}
        {esPropietario ? (
          <>
            <Section header="Propiedad" separatorIndent={64}>
              <Row title={user?.name ?? 'Vos'} subtitle="Sos el propietario" left={<Avatar name={user?.name} size={36} />} />
              <Row
                title="Transferir caballo"
                destructive
                left={<IconTile color={c.sys.red}><ArrowLeftRight size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
                onPress={() => setHoja('transferir')}
              />
            </Section>

            {movements && movements.length > 0 ? (
              <Section header="Movimientos">
                {movements.slice(0, 5).map((m) => (
                  <Row
                    key={m.id}
                    title={m.description}
                    numberOfLines={2}
                    value={fechaHumana(m.created_at) || undefined}
                    valueStyle={ios.subhead}
                  />
                ))}
              </Section>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {puedeVets ? <HojaAsignarVet horseId={id} visible={hoja === 'vet'} onClose={() => setHoja(null)} /> : null}
      {canManageTeam ? <HojaAsignarGente horseId={id} visible={hoja === 'gente'} onClose={() => setHoja(null)} /> : null}
      {esPropietario ? (
        <HojaTransferir horseId={id} horseName={horse.name} visible={hoja === 'transferir'} onClose={() => setHoja(null)} />
      ) : null}
    </View>
  );
}
