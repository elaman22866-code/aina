import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { CheckRow, Field, YesNo } from '@/components/care';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, CenteredState, Loading, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import { evidenceChecklist, type Incident, PHOTO_KINDS, type PhotoKind, type TextField } from '@/lib/care/incident';
import { deletePhotoFile, keepPhoto } from '@/lib/care/photos';
import { deleteIncident, loadIncident, saveIncident } from '@/lib/care/store';
import { radius, spacing, usePalette } from '@/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const today = () => {
  const d = new Date();
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};
const now = () => {
  const d = new Date();
  return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Пауза перед сохранением черновика: печать не пишет в базу на каждую букву. */
const SAVE_DELAY = 500;

/**
 * Запись происшествия: продукт, магазин, симптомы, фото доказательств и данные заявителя.
 * Черновик сохраняется сам при каждой правке (и при уходе с экрана) — после перезапуска
 * приложения всё на месте. Чек-лист доказательств — как в макете «Сохраните доказательства».
 */
export function CareIncidentScreen({ id }: { id: string }) {
  const t = useT();
  const palette = usePalette();
  const [incident, setIncident] = useState<Incident | null | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Несохранённая версия — для сохранения при уходе с экрана; пишется только в эффекте.
  const unsaved = useRef<Incident | null>(null);

  useEffect(() => {
    let alive = true;
    loadIncident(id)
      .then((found) => alive && setIncident(found))
      .catch(() => alive && setIncident(null));
    return () => {
      alive = false;
    };
  }, [id]);

  // Отложенное сохранение; при уходе с экрана недописанное сохраняется сразу.
  useEffect(() => {
    unsaved.current = dirty && incident ? incident : null;
    if (!dirty || !incident) return;
    const timer = setTimeout(() => {
      unsaved.current = null;
      setDirty(false);
      saveIncident(incident).then(() => setSaved(true)).catch(() => {});
    }, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [incident, dirty]);
  useEffect(
    () => () => {
      if (unsaved.current) saveIncident(unsaved.current).catch(() => {});
    },
    [],
  );

  if (incident === undefined) return <Loading />;
  if (incident === null) {
    return (
      <CenteredState title={t('careGone')}>
        <Button title={t('back')} onPress={() => router.back()} />
      </CenteredState>
    );
  }

  const update = (patch: Partial<Incident>) => {
    setIncident((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
    setSaved(false);
  };
  const text = (field: TextField) => ({ value: incident[field], onChangeText: (value: string) => update({ [field]: value }) });

  const addPhoto = (kind: PhotoKind) => {
    const pick = async (source: 'camera' | 'library') => {
      try {
        const permission =
          source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(t('carePhotoPermission'));
          return;
        }
        const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
        const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
        const asset = result.canceled ? null : result.assets[0];
        if (!asset) return;
        const photoId = randomUUID();
        const uri = await keepPhoto(incident.id, asset.uri, photoId);
        update({ photos: [...incident.photos, { id: photoId, kind, uri, addedAt: new Date().toISOString() }] });
      } catch {
        Alert.alert(t('carePhotoFailed'));
      }
    };
    if (Platform.OS === 'web') {
      pick('library');
      return;
    }
    Alert.alert(t('careAddPhoto', { kind: t(`photo_${kind}`) }), undefined, [
      { text: t('careTakePhoto'), onPress: () => pick('camera') },
      { text: t('carePickPhoto'), onPress: () => pick('library') },
      { text: t('cancel'), style: 'cancel' },
    ]);
  };

  const removePhoto = (photoId: string) =>
    Alert.alert(t('careRemovePhoto'), undefined, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          const photo = incident.photos.find((p) => p.id === photoId);
          if (photo) deletePhotoFile(photo.uri).catch(() => {});
          update({ photos: incident.photos.filter((p) => p.id !== photoId) });
        },
      },
    ]);

  const confirmDelete = () =>
    Alert.alert(t('careDelete'), t('careDeleteConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          setDirty(false);
          unsaved.current = null;
          await deleteIncident(incident.id).catch(() => {});
          router.dismissTo('/care');
        },
      },
    ]);

  const toPlan = async () => {
    setDirty(false);
    await saveIncident(incident).catch(() => {});
    router.push({ pathname: '/care/plan/[id]', params: { id: incident.id } });
  };

  const kinds = PHOTO_KINDS.filter((kind) => kind !== 'medical' || incident.sawDoctor);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <SectionTitle icon="checkbox-outline" tint="teal">
            {t('careSectionEvidence')}
          </SectionTitle>
          <ThemedText variant="footnote" tone="muted">
            {t('careEvidenceHint')}
          </ThemedText>
          {evidenceChecklist(incident).map((item) => (
            <CheckRow key={item.key} done={item.done} label={t(`evidence_${item.key}`)} />
          ))}
        </Card>

        <Card>
          <SectionTitle icon="cube-outline" tint="teal">
            {t('careSectionProduct')}
          </SectionTitle>
          <Field label={t('careProductName')} {...text('productName')} />
          <Field label={t('careManufacturer')} {...text('manufacturer')} />
          <Field label={t('careBarcode')} keyboardType="number-pad" {...text('barcode')} />
          <Field label={t('careBatch')} {...text('batch')} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Field label={t('careMadeOn')} placeholder={t('careDatePlaceholder')} {...text('madeOn')} />
            </View>
            <View style={styles.flex}>
              <Field label={t('careBestBefore')} placeholder={t('careDatePlaceholder')} {...text('bestBefore')} />
            </View>
          </View>
        </Card>

        <Card>
          <SectionTitle icon="storefront-outline" tint="blue">
            {t('careSectionStore')}
          </SectionTitle>
          <Field label={t('careStoreName')} {...text('storeName')} />
          <Field label={t('careStoreAddress')} {...text('storeAddress')} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Field
                label={t('carePurchasedOn')}
                placeholder={t('careDatePlaceholder')}
                quick={{ label: t('careToday'), value: today }}
                {...text('purchasedOn')}
              />
            </View>
            <View style={styles.flex}>
              <Field label={t('carePrice')} keyboardType="decimal-pad" {...text('price')} />
            </View>
          </View>
        </Card>

        <Card>
          <SectionTitle icon="pulse-outline" tint="pink">
            {t('careSectionSymptoms')}
          </SectionTitle>
          <Field label={t('careConsumedAt')} placeholder={t('careDateTimePlaceholder')} quick={{ label: t('careNow'), value: now }} {...text('consumedAt')} />
          <Field label={t('careSymptomsAt')} placeholder={t('careDateTimePlaceholder')} quick={{ label: t('careNow'), value: now }} {...text('symptomsAt')} />
          <Field label={t('careSymptomsText')} placeholder={t('careSymptomsPlaceholder')} multiline {...text('symptoms')} />
          <YesNo label={t('careSawDoctor')} value={incident.sawDoctor} onChange={(sawDoctor) => update({ sawDoctor })} />
          {incident.sawDoctor ? <Field label={t('careDoctorNote')} {...text('doctorNote')} /> : null}
          <YesNo label={t('careOthers')} value={incident.othersAffected} onChange={(othersAffected) => update({ othersAffected })} />
          {incident.othersAffected ? <Field label={t('careOthersNote')} {...text('othersNote')} /> : null}
        </Card>

        <Card>
          <SectionTitle icon="camera-outline" tint="violet">
            {t('careSectionEvidence')}
          </SectionTitle>
          {kinds.map((kind) => {
            const photos = incident.photos.filter((p) => p.kind === kind);
            return (
              <View key={kind} style={styles.photoGroup}>
                <ThemedText variant="subhead" style={styles.bold}>
                  {t(`photo_${kind}`)}
                </ThemedText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
                  {photos.map((photo) => (
                    <Pressable
                      key={photo.id}
                      onLongPress={() => removePhoto(photo.id)}
                      accessibilityRole="imagebutton"
                      accessibilityHint={t('careRemovePhoto')}
                      style={[styles.thumb, { borderColor: palette.border }]}
                    >
                      <Image source={{ uri: photo.uri }} style={styles.thumbImage} contentFit="cover" />
                      <Pressable
                        onPress={() => removePhoto(photo.id)}
                        hitSlop={spacing.sm}
                        accessibilityRole="button"
                        accessibilityLabel={t('delete')}
                        style={[styles.thumbDelete, { backgroundColor: palette.surface }]}
                      >
                        <Ionicons name="close" size={14} color={palette.text} />
                      </Pressable>
                    </Pressable>
                  ))}
                  <Pressable
                    onPress={() => addPhoto(kind)}
                    accessibilityRole="button"
                    accessibilityLabel={t('careAddPhoto', { kind: t(`photo_${kind}`) })}
                    style={[styles.thumb, styles.add, { borderColor: palette.accent, backgroundColor: palette.accentSoft }]}
                  >
                    <Ionicons name="add" size={28} color={palette.accent} />
                  </Pressable>
                </ScrollView>
              </View>
            );
          })}
          {incident.sawDoctor ? (
            <ThemedText variant="footnote" tone="muted">
              {t('careMedicalPrivacy')}
            </ThemedText>
          ) : null}
        </Card>

        <Card>
          <SectionTitle icon="person-outline" tint="blue">
            {t('careSectionApplicant')}
          </SectionTitle>
          <ThemedText variant="footnote" tone="muted">
            {t('careApplicantHint')}
          </ThemedText>
          <Field label={t('careApplicantName')} autoCapitalize="words" {...text('applicantName')} />
          <Field label={t('careApplicantAddress')} {...text('applicantAddress')} />
          <Field label={t('careApplicantPhone')} keyboardType="phone-pad" {...text('applicantPhone')} />
          <Field label={t('careRegion')} placeholder={t('careRegionPlaceholder')} {...text('region')} />
        </Card>

        <ThemedText variant="footnote" tone="muted" style={styles.center}>
          {saved ? t('careSaved') : ' '}
        </ThemedText>
        <Button title={t('careToPlan')} icon="arrow-forward" onPress={toPlan} />
        <Button title={t('careDelete')} variant="danger" onPress={confirmDelete} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const THUMB = 76;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  center: { textAlign: 'center' },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  row: { flexDirection: 'row', gap: spacing.sm },
  photoGroup: { gap: spacing.xs },
  photos: { gap: spacing.sm, paddingVertical: spacing.xs },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.md, borderWidth: 1, overflow: 'hidden' },
  thumbImage: { width: THUMB, height: THUMB },
  thumbDelete: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  add: { borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
});
