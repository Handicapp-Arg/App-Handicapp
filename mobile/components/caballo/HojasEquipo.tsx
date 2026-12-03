import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { Check } from 'lucide-react-native';
import {
  useHorseVets, useVeterinarios, useAssignVet,
  useHorseAssignees, useHorseOrgMembers, useAssignMember,
  usePropietarios, useTransferHorse,
} from '../../hooks/use-horses';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useToast } from '../Toast';
import { FormSheet } from '../FormSheet';
import { Avatar } from '../Avatar';
import { Button, Row, Section, ios } from '../ui';

/** Rótulo del rol operativo de una persona del equipo. */
export const ROL_EQUIPO: Record<string, string> = { jinete: 'Jinete', peon: 'Peón', encargado: 'Encargado' };

type Opcion = { id: string; nombre: string; sub?: string };

/**
 * Hoja de "elegir una persona" (asignar veterinario, gente o nuevo dueño):
 * lista agrupada con tilde en la elegida y un botón para confirmar abajo.
 */
function HojaElegir({
  visible, onClose, title, ayuda, vacio, opciones, confirmar, destructivo, pending, onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  ayuda?: string;
  vacio: string;
  opciones: Opcion[];
  confirmar: string;
  destructivo?: boolean;
  pending: boolean;
  onConfirm: (id: string) => void;
}) {
  const { c } = useTheme();
  const [elegido, setElegido] = useState('');
  useEffect(() => { if (visible) setElegido(''); }, [visible]);

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={title}
      footer={
        <Button
          title={confirmar}
          kind={destructivo ? 'destructive' : 'primary'}
          style={{ flex: 1 }}
          disabled={!elegido}
          loading={pending}
          onPress={() => onConfirm(elegido)}
        />
      }
    >
      {ayuda ? <Text style={[ios.footnote, { color: c.textMuted }]}>{ayuda}</Text> : null}
      {opciones.length === 0 ? (
        <Text style={[ios.subhead, { color: c.textMuted }]}>{vacio}</Text>
      ) : (
        <Section inset={false} style={{ marginTop: 0, borderRadius: 26, overflow: 'hidden' }} separatorIndent={64}>
          {opciones.map((o) => (
            <Row
              key={o.id}
              title={o.nombre}
              subtitle={o.sub}
              left={<Avatar name={o.nombre} size={36} />}
              right={elegido === o.id ? <Check size={20} color={c.brand} strokeWidth={2.6} /> : undefined}
              onPress={() => { haptic.selection(); setElegido(o.id); }}
              accessibilityLabel={o.nombre}
            />
          ))}
        </Section>
      )}
    </FormSheet>
  );
}

/** Asignar un veterinario al caballo (`POST /horses/:id/vets`). */
export function HojaAsignarVet({ horseId, visible, onClose }: { horseId: string; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const { data: horseVets } = useHorseVets(horseId);
  const { data: veterinarios } = useVeterinarios();
  const assignVet = useAssignVet(horseId);
  const opciones = (veterinarios ?? [])
    .filter((v) => !horseVets?.some((a) => a.user_id === v.id))
    .map((v) => ({ id: v.id, nombre: v.name }));
  return (
    <HojaElegir
      visible={visible}
      onClose={onClose}
      title="Asignar veterinario"
      vacio="No hay veterinarios para asignar."
      opciones={opciones}
      confirmar="Asignar"
      pending={assignVet.isPending}
      onConfirm={async (id) => {
        try {
          await assignVet.mutateAsync(id);
          haptic.success();
          toast.success('Veterinario asignado');
          onClose();
        } catch {
          haptic.error();
          toast.error('No se pudo asignar el veterinario. Probá de nuevo.');
        }
      }}
    />
  );
}

/** Asignar jinete / peón / encargado de la organización (`POST /horses/:id/assignees`). */
export function HojaAsignarGente({ horseId, visible, onClose }: { horseId: string; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const { can } = useAuth();
  const { data: assignees } = useHorseAssignees(horseId);
  const { data: orgMembers } = useHorseOrgMembers(horseId, can('horses', 'update'));
  const assignMember = useAssignMember(horseId);
  const opciones = (orgMembers ?? [])
    .filter((m) => !assignees?.some((a) => a.user_id === m.user_id))
    .map((m) => ({ id: m.user_id, nombre: m.name, sub: ROL_EQUIPO[m.role_in_org] ?? m.role_in_org }));
  return (
    <HojaElegir
      visible={visible}
      onClose={onClose}
      title="Asignar al equipo"
      ayuda="Jinetes y peones solo ven los caballos que les asignes."
      vacio="No hay jinetes, peones ni encargados en la organización de este caballo."
      opciones={opciones}
      confirmar="Asignar"
      pending={assignMember.isPending}
      onConfirm={async (id) => {
        try {
          await assignMember.mutateAsync(id);
          haptic.success();
          toast.success('Persona asignada');
          onClose();
        } catch {
          haptic.error();
          toast.error('No se pudo asignar. Probá de nuevo.');
        }
      }}
    />
  );
}

/** Transferir la propiedad del caballo (`POST /horses/:id/transfer`). */
export function HojaTransferir({ horseId, horseName, visible, onClose }: {
  horseId: string; horseName: string; visible: boolean; onClose: () => void;
}) {
  const toast = useToast();
  const { user } = useAuth();
  const { data: propietarios } = usePropietarios();
  const transferHorse = useTransferHorse();
  const opciones = (propietarios ?? [])
    .filter((p) => p.id !== user?.id)
    .map((p) => ({ id: p.id, nombre: p.name }));
  return (
    <HojaElegir
      visible={visible}
      onClose={onClose}
      title="Transferir caballo"
      ayuda={`Le pasás la propiedad de ${horseName} a otro propietario. No se puede deshacer.`}
      vacio="No hay otros propietarios en el sistema."
      opciones={opciones}
      confirmar="Transferir"
      destructivo
      pending={transferHorse.isPending}
      onConfirm={(id) => {
        Alert.alert('Confirmar transferencia', '¿Transferís la propiedad de este caballo? Esta acción no se puede deshacer.', [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Transferir',
            style: 'destructive',
            onPress: async () => {
              try {
                await transferHorse.mutateAsync({ id: horseId, new_owner_id: id });
                haptic.success();
                toast.success('Caballo transferido');
                onClose();
              } catch {
                haptic.error();
                toast.error('No se pudo transferir el caballo. Probá de nuevo.');
              }
            },
          },
        ]);
      }}
    />
  );
}
