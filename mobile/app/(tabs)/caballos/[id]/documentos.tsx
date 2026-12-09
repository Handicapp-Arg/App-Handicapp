import { useState, useEffect, useMemo } from 'react';
import {
  View, Text, ScrollView, TextInput, Alert, Platform, ActionSheetIOS, Linking, RefreshControl,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { FileText, Image as ImageIcon, Trash2 } from 'lucide-react-native';

import { useHorse, useHorseDocuments, useUploadDocument, useDeleteDocument, type HorseDocument } from '../../../../hooks/use-horses';
import { useAuth } from '../../../../lib/auth';
import { haptic } from '../../../../lib/haptics';
import { useToast } from '../../../../components/Toast';
import { fechaHumana } from '../../../../lib/fechas';
import { useTheme } from '../../../../lib/theme';
import { usePieConBarra } from '../../../../lib/barra';
import { ScreenHeader, HeaderButton } from '../../../../components/ScreenHeader';
import { FormSheet } from '../../../../components/FormSheet';
import { EmptyState } from '../../../../components/EmptyState';
import { ErrorState } from '../../../../components/ErrorState';
import { Skeleton } from '../../../../components/Skeleton';
import { SwipeableRow } from '../../../../components/SwipeableRow';
import { Button, IconTile, Row, Section, ios, ui } from '../../../../components/ui';

export default function DocumentosScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const pie = usePieConBarra();
  const { can } = useAuth();
  const { c } = useTheme();
  const toast = useToast();

  const { data: horse, isLoading, isError, refetch } = useHorse(id);
  const { data: documents, refetch: refetchDocs, isRefetching } = useHorseDocuments(id);
  const uploadDoc = useUploadDocument(id);
  const deleteDoc = useDeleteDocument(id);

  const [showUploadDoc, setShowUploadDoc] = useState(false);
  const [docName, setDocName] = useState('');

  useEffect(() => {
    if (!showUploadDoc) return;
    setDocName('');
  }, [showUploadDoc]);

  /**
   * El backend solo distingue PDF de imagen, así que esas son las dos secciones
   * reales. No inventamos categorías que el servidor no manda.
   */
  const grupos = useMemo(() => {
    const docs = documents ?? [];
    return [
      { key: 'pdf', titulo: 'Archivos', items: docs.filter((d) => d.file_type === 'pdf') },
      { key: 'image', titulo: 'Imágenes', items: docs.filter((d) => d.file_type !== 'pdf') },
    ].filter((g) => g.items.length > 0);
  }, [documents]);

  const handleDeleteDoc = (docId: string, name: string) => {
    Alert.alert('Eliminar documento', `¿Eliminás "${name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => { haptic.medium(); deleteDoc.mutate(docId); } },
    ]);
  };

  const handlePickDocument = () => {
    const options = ['Imagen de galería', 'Documento (PDF, Word…)', 'Cancelar'];
    const pick = async (choice: number) => {
      try {
        if (choice === 0) {
          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== 'granted') { toast.error('Necesitamos acceso a tu galería.'); return; }
          const result = await ImagePicker.launchImageLibraryAsync({ preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible, mediaTypes: ['images'], quality: 0.9 });
          if (!result.canceled && result.assets[0]) {
            const name = docName.trim() || 'Documento';
            await uploadDoc.mutateAsync({ uri: result.assets[0].uri, name });
            setShowUploadDoc(false); setDocName(''); haptic.success(); toast.success('Documento subido');
          }
        } else if (choice === 1) {
          const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
          if (result.assets && result.assets[0]) {
            const asset = result.assets[0];
            const name = docName.trim() || asset.name || 'Documento';
            await uploadDoc.mutateAsync({ uri: asset.uri, name });
            setShowUploadDoc(false); setDocName(''); haptic.success(); toast.success('Documento subido');
          }
        }
      } catch {
        haptic.error();
        toast.error('No se pudo subir el documento.');
      }
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2, tintColor: c.brand }, pick);
    } else {
      Alert.alert('Subir documento', '¿Qué tipo de archivo querés subir?', [
        { text: 'Imagen de galería', onPress: () => pick(0) },
        { text: 'Documento (PDF, Word…)', onPress: () => pick(1) },
        { text: 'Cancelar', style: 'cancel' },
      ]);
    }
  };

  const puedeEditar = can('horses', 'update');
  const total = documents?.length ?? 0;

  const header = (
    <ScreenHeader
      title="Documentos"
      right={puedeEditar && horse ? <HeaderButton label="Subir" onPress={() => setShowUploadDoc(true)} /> : undefined}
    />
  );

  if (isError && !horse) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {header}
        <ErrorState onRetry={refetch} />
      </View>
    );
  }

  if (isLoading || !horse) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentInsetAdjustmentBehavior="automatic">
        {header}
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 20 }}>
          <Skeleton height={52 * 3} borderRadius={ui.groupRadius} />
        </View>
      </ScrollView>
    );
  }

  const fila = (doc: HorseDocument) => {
    const esPdf = doc.file_type === 'pdf';
    const Icono = esPdf ? FileText : ImageIcon;
    const contenido = (
      <View style={{ backgroundColor: c.surface }}>
        <Row
          title={doc.name}
          subtitle={[esPdf ? 'PDF' : 'Imagen', fechaHumana(doc.created_at)].filter(Boolean).join(' · ')}
          left={<IconTile color={esPdf ? c.sys.red : c.sys.blue}><Icono size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
          chevron
          onPress={() => { haptic.light(); Linking.openURL(doc.url); }}
          accessibilityLabel={`Abrir ${doc.name}`}
        />
      </View>
    );
    if (!puedeEditar) return <View key={doc.id}>{contenido}</View>;
    return (
      <SwipeableRow
        key={doc.id}
        acciones={[{
          label: 'Eliminar',
          Icon: Trash2,
          color: c.sys.red,
          onPress: () => handleDeleteDoc(doc.id, doc.name),
          accessibilityLabel: `Eliminar documento ${doc.name}`,
        }]}
      >
        {contenido}
      </SwipeableRow>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetchDocs} tintColor={c.brand} />}
      >
        {!total ? (
          <View style={{ paddingHorizontal: ui.inset, paddingTop: 40 }}>
            <EmptyState
              icon={FileText}
              title="Sin documentos"
              message={`Subí certificados, estudios y papeles de ${horse.name}.`}
              actionLabel={puedeEditar ? 'Subir documento' : undefined}
              onAction={puedeEditar ? () => setShowUploadDoc(true) : undefined}
            />
          </View>
        ) : (
          grupos.map((g, gi) => (
            <Section
              key={g.key}
              header={g.titulo}
              separatorIndent={58}
              footer={gi === grupos.length - 1 && puedeEditar ? 'Deslizá un documento para eliminarlo.' : undefined}
            >
              {g.items.map(fila)}
            </Section>
          ))
        )}
      </ScrollView>

      <FormSheet
        visible={showUploadDoc}
        onClose={() => setShowUploadDoc(false)}
        title="Subir documento"
        footer={
          <Button
            title="Elegir archivo"
            style={{ flex: 1 }}
            loading={uploadDoc.isPending}
            onPress={handlePickDocument}
            accessibilityLabel="Elegir archivo para subir"
          />
        }
      >
        <View style={{ backgroundColor: c.surface, borderRadius: ui.groupRadius, minHeight: ui.rowMin, justifyContent: 'center', paddingHorizontal: 16 }}>
          <TextInput
            style={[ios.body, { color: c.text, paddingVertical: 14 }]}
            value={docName}
            onChangeText={setDocName}
            placeholder="Nombre, ej: Certificado de inscripción"
            placeholderTextColor={c.textFaint}
            autoCapitalize="sentences"
            returnKeyType="done"
          />
        </View>
        <Text style={[ios.footnote, { color: c.textMuted, paddingHorizontal: 4 }]}>
          Podés elegir una imagen de la galería o un archivo del teléfono.
        </Text>
      </FormSheet>
    </View>
  );
}
