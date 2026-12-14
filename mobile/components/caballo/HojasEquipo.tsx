import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { Check } from 'lucide-react-native';
import {
  useHorseVets, useAssignVet,
  useHorseAssignees, useHorseOrgMembers, useAssignMember,
  useTransferHorse,
} from '../../hooks/use-horses';
import api from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useToast } from '../Toast';
import { FormSheet } from '../FormSheet';
import { Avatar } from '../Avatar';
import { Button, Row, Section, ios } from '../ui';
import { CampoTexto } from './Campos';

/** Rótulo del rol operativo de una persona del equipo. */
export const ROL_EQUIPO: Record<string, string> = { jinete: 'Jinete', peon: 'Peón', encargado: 'Encargado' };

type Opcion = { id: string; nombre: string; sub?: string };

/**
 * Hoja de "elegir una persona" del equipo de la caballeriza (asignar gente):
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

/** Asignar un veterinario al caballo (`POST /horses/:id/vets`), buscándolo por su email. */
export function HojaAsignarVet({ horseId, visible, onClose }: { horseId: string; visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const { data: horseVets } = useHorseVets(horseId);
  const assignVet = useAssignVet(horseId);
  return (
    <HojaBuscarPorEmail
      visible={visible}
      onClose={onClose}
      title="Asignar veterinario"
      ayuda="Escribí el email con el que el veterinario se registró en HandicApp."
      rol="veterinario"
      noEncontrado="No hay ningún veterinario con ese email."
      descartar={(p) => (horseVets?.some((a) => a.user_id === p.id) ? 'Ya está asignado a este caballo.' : null)}
      confirmar="Asignar"
      pending={assignVet.isPending}
      onConfirm={async (p) => {
        try {
          await assignVet.mutateAsync(p.id);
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

/** Transferir la propiedad del caballo (`POST /horses/:id/transfer`), al propietario de un email. */
export function HojaTransferir({ horseId, horseName, visible, onClose }: {
  horseId: string; horseName: string; visible: boolean; onClose: () => void;
}) {
  const toast = useToast();
  const { user } = useAuth();
  const transferHorse = useTransferHorse();
  return (
    <HojaBuscarPorEmail
      visible={visible}
      onClose={onClose}
      title="Transferir caballo"
      ayuda={`Le pasás la propiedad de ${horseName} a otro propietario. Escribí el email con el que se registró. No se puede deshacer.`}
      rol="propietario"
      noEncontrado="No hay ningún propietario con ese email."
      descartar={(p) => (p.id === user?.id ? 'Ese email es el tuyo.' : null)}
      confirmar="Transferir"
      destructivo
      pending={transferHorse.isPending}
      onConfirm={(p) => {
        Alert.alert('Confirmar transferencia', `¿Le transferís ${horseName} a ${p.nombre}? Esta acción no se puede deshacer.`, [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Transferir',
            style: 'destructive',
            onPress: async () => {
              try {
                await transferHorse.mutateAsync({ id: horseId, new_owner_id: p.id });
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

type Persona = { id: string; nombre: string };

/**
 * Buscar a UNA persona por su email exacto (`GET /auth/users/buscar`): el
 * servidor devuelve solo id y nombre si hay coincidencia, así no se expone la
 * lista de usuarios de la plataforma. Se muestra el nombre para confirmar.
 */
function HojaBuscarPorEmail({
  visible, onClose, title, ayuda, rol, noEncontrado, descartar, confirmar, destructivo, pending, onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  ayuda: string;
  rol: 'veterinario' | 'propietario';
  noEncontrado: string;
  /** Motivo para no ofrecer a la persona encontrada (ya asignada, uno mismo), o null. */
  descartar: (p: Persona) => string | null;
  confirmar: string;
  destructivo?: boolean;
  pending: boolean;
  onConfirm: (p: Persona) => void;
}) {
  const { c } = useTheme();
  const [email, setEmail] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [hallada, setHallada] = useState<Persona | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => { if (visible) { setEmail(''); setHallada(null); setAviso(null); } }, [visible]);

  const valido = /^\S+@\S+\.\S+$/.test(email.trim());

  const buscar = async () => {
    if (!valido || buscando) return;
    setBuscando(true);
    setHallada(null);
    setAviso(null);
    try {
      const { data } = await api.get<{ id: string; name: string } | null>('/auth/users/buscar', {
        params: { email: email.trim().toLowerCase(), role: rol },
      });
      if (!data) { haptic.error(); setAviso(noEncontrado); return; }
      const p = { id: data.id, nombre: data.name };
      const motivo = descartar(p);
      if (motivo) { haptic.error(); setAviso(motivo); return; }
      haptic.selection();
      setHallada(p);
    } catch {
      haptic.error();
      setAviso('No se pudo buscar. Probá de nuevo.');
    } finally {
      setBuscando(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={title}
      footer={hallada ? (
        <Button
          title={confirmar}
          kind={destructivo ? 'destructive' : 'primary'}
          style={{ flex: 1 }}
          loading={pending}
          onPress={() => onConfirm(hallada)}
        />
      ) : (
        <Button
          title="Buscar"
          kind="primary"
          style={{ flex: 1 }}
          disabled={!valido}
          loading={buscando}
          onPress={buscar}
        />
      )}
    >
      <Text style={[ios.footnote, { color: c.textMuted }]}>{ayuda}</Text>
      <Section inset={false} style={{ marginTop: 0, borderRadius: 26, overflow: 'hidden' }}>
        <CampoTexto
          placeholder="email@ejemplo.com"
          value={email}
          onChangeText={(t) => { setEmail(t); setHallada(null); setAviso(null); }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="search"
          onSubmitEditing={buscar}
        />
      </Section>
      {aviso ? <Text style={[ios.subhead, { color: c.textMuted }]}>{aviso}</Text> : null}
      {hallada ? (
        <Section inset={false} style={{ marginTop: 0, borderRadius: 26, overflow: 'hidden' }} separatorIndent={64}>
          <Row
            title={hallada.nombre}
            subtitle={email.trim().toLowerCase()}
            left={<Avatar name={hallada.nombre} size={36} />}
            right={<Check size={20} color={c.brand} strokeWidth={2.6} />}
            accessibilityLabel={`${hallada.nombre}, encontrado`}
          />
        </Section>
      ) : null}
    </FormSheet>
  );
}
