import { useMemo, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Alert, Linking, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, FileText, Network, Trash2, Phone, ShieldCheck, Share as ShareIcon, Braces, Sheet, Sprout } from 'lucide-react-native';

import {
  useHorse, useHorseDocuments, useHorseVets, useHorseAssignees, useRemoveVet, useRemoveMember, labelSexo,
} from '../../../../hooks/use-horses';
import { useAuth } from '../../../../lib/auth';
import { haptic } from '../../../../lib/haptics';
import { Routes, nav } from '../../../../lib/routes';
import { useTheme } from '../../../../lib/theme';
import { usePieConBarra } from '../../../../lib/barra';
import { useToast } from '../../../../components/Toast';
import { Avatar } from '../../../../components/Avatar';
import { SwipeableRow } from '../../../../components/SwipeableRow';
import { VetVerifiedBadge, isVetVerified } from '../../../../components/VerifiedBadge';
import { Section, Row, IconTile, Button, ios } from '../../../../components/ui';
import { consultarRenspaEnSenasa, origenMicrochip, avisoSinMicrochip } from '../../../../lib/identificacion';
import { useExportarLibreta } from '../../../../hooks/use-auditoria';
import { ActionSheet } from '../../../../components/ActionSheet';
import { CabeceraFicha } from '../../../../components/caballo/CabeceraFicha';
import { FichaCargando, FichaNoEncontrada } from '../../../../components/caballo/EstadosFicha';
import { HojaAsignarVet, HojaAsignarGente, ROL_EQUIPO } from '../../../../components/caballo/HojasEquipo';
import { fechaDia } from '../../../../components/caballo/fechas';
import { useAccesoReproduccion, useFichaReproduccion, tieneDatosReproductivos } from '../../../../hooks/use-reproduccion';
import { Estado } from '../../../../components/reproduccion/piezas';
import { ESTADO_YEGUA_TEXTO, TONO_ESTADO_YEGUA, TIPO_PERFIL_TEXTO } from '../../../../../packages/shared/src';

const mayuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Ficha del caballo (sección "Ficha"): datos, tenencia, veterinarios, equipo
 * y archivo, en listas agrupadas debajo de la foto a sangre.
 */
export default function HorseDetailScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const { can, user } = useAuth();
  const { c } = useTheme();
  const toast = useToast();
  const pie = usePieConBarra();

  const { data: horse, isLoading, refetch, isRefetching } = useHorse(id);
  const { data: documents } = useHorseDocuments(id);
  const { data: horseVets } = useHorseVets(id);
  const { data: assignees } = useHorseAssignees(id);
  const removeVet = useRemoveVet(id);
  const removeMember = useRemoveMember(id);
  // Reproducción: solo si el usuario ve la sección y el caballo tiene datos (perfil o ciclos).
  const { acceso } = useAccesoReproduccion();
  const { data: repro } = useFichaReproduccion(id, !!acceso?.ve);

  const [asignarVet, setAsignarVet] = useState(false);
  const [asignarGente, setAsignarGente] = useState(false);
  const [exportarAbierto, setExportarAbierto] = useState(false);
  const { exportar, cargando: exportando } = useExportarLibreta(id, horse?.name ?? '');

  const puedeEditar = can('horses', 'update');

  const tenencia = useMemo(() => {
    if (!horse) return [];
    const co = (horse.co_owners ?? []).filter((o) => o.user);
    if (co.length > 0) {
      return co.map((o) => ({ id: o.user_id, nombre: o.user?.name ?? '', pct: o.percentage }));
    }
    return horse.owner ? [{ id: horse.owner.id, nombre: horse.owner.name, pct: 100 as number | null }] : [];
  }, [horse]);

  if (isLoading) return <FichaCargando />;
  if (!horse) return <FichaNoEncontrada onRetry={refetch} />;

  const base = Routes.caballo(horse.id);
  const goto = (path: string) => nav.push(router, `${base}/${path}`);
  const esDuenio = user?.role === 'propietario' && horse.owner_id === user.id;
  // Jinete y peón: la ficha sin lo sanitario ni lo reproductivo (veterinarios,
  // libreta, reproducción). Ven los datos, la identificación, el equipo y el archivo.
  const deCampo = user?.role === 'jinete' || user?.role === 'peon';

  const quitarVet = (vetUserId: string, nombre: string) => {
    Alert.alert('Quitar veterinario', `¿Quitás a ${nombre} del acceso a ${horse.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar', style: 'destructive',
        onPress: () => removeVet.mutate(vetUserId, {
          onSuccess: () => haptic.success(),
          onError: () => { haptic.error(); toast.error('No se pudo quitar. Probá de nuevo.'); },
        }),
      },
    ]);
  };
  const quitarPersona = (memberUserId: string, nombre: string) => {
    Alert.alert('Quitar del equipo', `¿Quitás a ${nombre} del acceso a ${horse.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar', style: 'destructive',
        onPress: () => removeMember.mutate(memberUserId, {
          onSuccess: () => haptic.success(),
          onError: () => { haptic.error(); toast.error('No se pudo quitar. Probá de nuevo.'); },
        }),
      },
    ]);
  };
  const llamar = (phone: string) => {
    haptic.light();
    Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => toast.error('No se pudo abrir el teléfono.'));
  };

  const vets = horseVets ?? [];
  const gente = assignees ?? [];
  const docs = documents?.length ?? 0;

  const renspaVigente = horse.renspa || horse.organizacion_renspa || null;
  const aviso = avisoSinMicrochip(horse.microchip);
  // La auditoría la ven los propietarios (principal o copropietarios) y el admin.
  const veAuditoria = user?.role === 'admin' || horse.owner_id === user?.id
    || (horse.co_owners ?? []).some((o) => o.user_id === user?.id);
  const exportarEn = (formato: 'json' | 'csv') => {
    exportar(formato).catch(() => { haptic.error(); toast.error('No se pudo exportar la libreta.'); });
  };

  // Datos: solo las filas que tienen algo que decir.
  const datos: { t: string; v: string }[] = [
    { t: 'Nacimiento', v: fechaDia(horse.birth_date) },
    { t: 'Sexo', v: labelSexo(horse.sex) ?? '' },
    { t: 'Pelaje', v: horse.color ? mayuscula(horse.color) : '' },
    { t: 'Raza', v: horse.breed?.name ?? '' },
    { t: 'Actividad', v: horse.activity?.name ?? '' },
    { t: 'Lugar', v: horse.establishment?.name ?? '' },
    { t: 'Registrado', v: fechaDia(horse.created_at) },
  ].filter((d) => d.v);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} />}
      >
        <CabeceraFicha horse={horse} seccion="ficha" />

        {/* ─── Datos ─── */}
        <Section header="Datos">
          {datos.map((d) => <Row key={d.t} title={d.t} value={d.v} />)}
        </Section>

        {/* ─── Reproducción (haras) ─── */}
        {!deCampo && repro && tieneDatosReproductivos(repro) ? (
          <Section header="Reproducción" separatorIndent={58}>
            <Row
              title={repro.perfil ? TIPO_PERFIL_TEXTO[repro.perfil.kind] : 'Ciclo reproductivo'}
              left={<IconTile color={c.brand}><Sprout size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
              right={repro.estado && repro.perfil?.kind !== 'padrillo' ? <Estado texto={ESTADO_YEGUA_TEXTO[repro.estado]} tono={TONO_ESTADO_YEGUA[repro.estado]} /> : undefined}
              chevron
              onPress={() => nav.push(router, Routes.caballoReproduccion(horse.id))}
            />
          </Section>
        ) : null}

        {/* ─── Identificación oficial: microchip y RENSPA ─── */}
        <Section
          header="Identificación oficial"
          footer="Abre la consulta de SENASA con el RENSPA ya copiado."
        >
          <Row
            title="Microchip"
            subtitle={origenMicrochip(horse.microchip) ?? aviso ?? undefined}
            subtitleStyle={aviso ? { color: c.warning } : undefined}
            value={horse.microchip ?? 'Sin cargar'}
            valueStyle={horse.microchip ? { fontVariant: ['tabular-nums'] } : undefined}
            chevron={!horse.microchip && puedeEditar}
            onPress={!horse.microchip && puedeEditar ? () => nav.push(router, Routes.caballoEditar(horse.id)) : undefined}
          />
          <Row
            title="RENSPA"
            subtitle={renspaVigente
              ? `${renspaVigente}${!horse.renspa ? ' · de la caballeriza' : ''}`
              : 'Sin cargar'}
            right={(
              <Button
                small
                kind="secondary"
                title="Consultar en SENASA"
                onPress={() => { consultarRenspaEnSenasa(renspaVigente).catch(() => toast.error('No se pudo abrir SENASA.')); }}
              />
            )}
          />
        </Section>

        {/* ─── Tenencia ─── */}
        {tenencia.length > 0 ? (
          <Section header="Tenencia" separatorIndent={64}>
            {[
              ...tenencia.map((t) => (
                <Row
                  key={t.id}
                  title={t.id === user?.id ? `${t.nombre} (vos)` : t.nombre}
                  titleStyle={{ fontWeight: '600' }}
                  subtitle="Propietario"
                  left={<Avatar name={t.nombre} size={36} />}
                  value={t.pct != null ? `${Number(t.pct)} %` : undefined}
                  valueStyle={{ color: c.text, fontWeight: '700' }}
                />
              )),
              ...(esDuenio ? [
                <Row key="mov" title="Movimientos y propiedad" chevron onPress={() => goto('equipo')} />,
              ] : []),
            ]}
          </Section>
        ) : null}

        {/* ─── Veterinarios ─── */}
        {deCampo ? null : (
        <Section
          header="Veterinarios"
          separatorIndent={64}
          footer={vets.length === 0 ? `${horse.name} no tiene veterinarios asignados.` : undefined}
        >
          {[
            ...vets.map((v) => {
              const fila = (
                <Row
                  key={v.id}
                  title={v.user.name}
                  titleStyle={{ fontWeight: '600' }}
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
                />
              );
              return puedeEditar ? (
                <SwipeableRow
                  key={v.id}
                  acciones={[{ label: 'Quitar', Icon: Trash2, color: c.sys.red, onPress: () => quitarVet(v.user_id, v.user.name) }]}
                >
                  {fila}
                </SwipeableRow>
              ) : fila;
            }),
            ...(puedeEditar ? [
              <Row
                key="asignar"
                title="Asignar veterinario"
                tinted
                left={<CirculoMas />}
                onPress={() => setAsignarVet(true)}
              />,
            ] : []),
            ...(!puedeEditar && vets.length === 0 ? [<Row key="nadie" title="Sin veterinarios" titleStyle={{ color: c.textMuted }} />] : []),
          ]}
        </Section>
        )}

        {/* ─── Equipo ─── */}
        <Section
          header="Equipo"
          headerRight={puedeEditar && gente.length > 0 ? (
            <Pressable onPress={() => { haptic.selection(); setAsignarGente(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="Asignar al equipo">
              <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>Asignar</Text>
            </Pressable>
          ) : undefined}
          separatorIndent={64}
          footer={gente.length === 0
            ? 'Jinetes y peones solo ven los caballos que les asignes.'
            : puedeEditar ? 'Deslizá a una persona para quitarla del equipo.' : undefined}
        >
          {gente.length === 0 ? (
            puedeEditar
              ? <Row title="Asignar al equipo" tinted left={<CirculoMas />} onPress={() => setAsignarGente(true)} />
              : <Row title="Nadie asignado" titleStyle={{ color: c.textMuted }} />
          ) : gente.map((m) => {
            const fila = (
              <Row
                key={m.id}
                title={m.user.name}
                titleStyle={{ fontWeight: '600' }}
                subtitle={ROL_EQUIPO[m.user.role] ?? m.user.role}
                left={<Avatar name={m.user.name} size={36} />}
              />
            );
            return puedeEditar ? (
              <SwipeableRow
                key={m.id}
                acciones={[{ label: 'Quitar', Icon: Trash2, color: c.sys.red, onPress: () => quitarPersona(m.user_id, m.user.name) }]}
              >
                {fila}
              </SwipeableRow>
            ) : fila;
          })}
        </Section>

        {/* ─── Archivo ─── */}
        <Section header="Archivo" separatorIndent={58}>
          <Row
            title="Documentos"
            value={docs === 0 ? 'Sin adjuntos' : `${docs} ${docs === 1 ? 'archivo' : 'archivos'}`}
            left={<IconTile color={c.sys.gray}><FileText size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
            chevron
            onPress={() => goto('documentos')}
          />
          <Row
            title="Genealogía"
            left={<IconTile color={c.sys.indigo}><Network size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
            chevron
            onPress={() => goto('pedigree')}
          />
          {deCampo ? null : (
          <Row
            title="Exportar libreta"
            value={exportando ? 'Preparando…' : 'JSON o CSV'}
            left={<IconTile color={c.sys.green}><ShareIcon size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
            chevron
            onPress={exportando ? undefined : () => { haptic.light(); setExportarAbierto(true); }}
          />
          )}
          {veAuditoria ? (
            <Row
              title="Auditoría"
              left={<IconTile color={c.sys.gray}><ShieldCheck size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
              chevron
              onPress={() => goto('auditoria')}
            />
          ) : null}
        </Section>
      </ScrollView>

      <ActionSheet
        visible={exportarAbierto}
        onClose={() => setExportarAbierto(false)}
        title="Libreta sanitaria para SENASA u otro sistema"
        acciones={[
          { label: 'JSON (estructurado)', Icon: Braces, onPress: () => exportarEn('json') },
          { label: 'CSV (planilla)', Icon: Sheet, onPress: () => exportarEn('csv') },
        ]}
      />

      {puedeEditar ? (
        <>
          <HojaAsignarVet
 horseId={horse.id} visible={asignarVet} onClose={() => setAsignarVet(false)} />
          <HojaAsignarGente horseId={horse.id} visible={asignarGente} onClose={() => setAsignarGente(false)} />
        </>
      ) : null}
    </View>
  );
}

/** Círculo "+" suave de las filas de acción (Asignar veterinario). */
function CirculoMas() {
  const { c } = useTheme();
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Plus size={20} color={c.brand} strokeWidth={2.4} />
    </View>
  );
}
