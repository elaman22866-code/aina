import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  CommonResolutions,
  isScannedCode,
  type ScannedObject,
  type ScannedObjectType,
  useCameraDevice,
  useCameraPermission,
  useObjectOutput,
  usePhotoOutput,
} from 'react-native-vision-camera';

import { Button, CenteredState, Segmented } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { recognizeIngredients } from '@/lib/ocr';
import { radius, spacing } from '@/theme';

export type ScanMode = 'barcode' | 'ingredients';

// UPC-A отдельного типа нет: сканер отдаёт его как EAN-13 с ведущим нулём (см. normalizeBarcode).
const BARCODE_TYPES: ScannedObjectType[] = ['ean-13', 'ean-8', 'upc-e'];
// Один и тот же код в кадре приходит десятки раз в секунду — открываем карточку один раз.
const SAME_CODE_COOLDOWN_MS = 4000;

export function ScannerScreen({ initialMode, barcode }: { initialMode?: ScanMode; barcode?: string }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice('back');
  const isFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [mode, setMode] = useState<ScanMode>(initialMode ?? 'barcode');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastCode = useRef<{ value: string; at: number } | null>(null);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  const onObjectsScanned = useCallback((objects: ScannedObject[]) => {
    const code = objects.find(isScannedCode);
    const value = code?.value;
    if (!value) return;
    const now = Date.now();
    if (lastCode.current?.value === value && now - lastCode.current.at < SAME_CODE_COOLDOWN_MS) return;
    lastCode.current = { value, at: now };
    Haptics.selectionAsync().catch(() => {});
    router.push({ pathname: '/barcode/[code]', params: { code: value, t0: String(now) } });
  }, []);

  const objectOutput = useObjectOutput({ types: BARCODE_TYPES, onObjectsScanned });
  // 1440×1920 хватает для OCR этикетки и в разы легче 12-мегапиксельного кадра.
  const photoOutput = usePhotoOutput({ targetResolution: CommonResolutions.FHD_4_3, qualityPrioritization: 'speed' });
  const outputs = useMemo(
    () => (mode === 'barcode' ? [objectOutput] : [photoOutput]),
    [mode, objectOutput, photoOutput],
  );

  async function captureIngredients() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const photo = await photoOutput.capturePhotoToFile({ enableShutterSound: false }, {});
      const result = await recognizeIngredients(photo.filePath, profile.lang);
      // Пустой текст допустим, только если распознавать было нечем: состав можно ввести вручную.
      if (!result.text.trim() && !result.limited) {
        setError(t('ocrFailed'));
        return;
      }
      router.push({
        pathname: '/compose',
        params: {
          text: result.text,
          engine: result.engine,
          confidence: result.confidence != null ? String(result.confidence) : '',
          imageUri: result.imageUri,
          barcode: barcode ?? '',
          limited: result.limited ? '1' : '',
          elapsedMs: String(result.elapsedMs),
        },
      });
    } catch {
      setError(t('ocrFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!hasPermission) {
    return (
      <CenteredState title={t('cameraPermissionTitle')} text={t('cameraPermissionText')}>
        {canRequestPermission ? <Button title={t('cameraPermissionButton')} onPress={requestPermission} /> : null}
      </CenteredState>
    );
  }

  if (!device) return <CenteredState title={t('loading')} />;

  return (
    <View style={styles.container}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={isFocused && appActive}
        outputs={outputs}
        enableNativeTapToFocusGesture
      />

      <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
        <Segmented
          value={mode}
          onChange={(value) => {
            setError(null);
            setMode(value);
          }}
          options={[
            { value: 'barcode', label: t('modeBarcode') },
            { value: 'ingredients', label: t('modeIngredients') },
          ]}
        />
      </View>

      <View pointerEvents="none" style={styles.frameWrap}>
        <View style={mode === 'barcode' ? styles.frameBarcode : styles.frameText} />
        <Text style={styles.hint}>{error ?? (mode === 'barcode' ? t('hintBarcode') : t('hintIngredients'))}</Text>
      </View>

      {mode === 'ingredients' ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.xl }]}>
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.hint}>{t('recognizing')}</Text>
            </View>
          ) : (
            <Pressable
              onPress={captureIngredients}
              accessibilityRole="button"
              accessibilityLabel={t('shutter')}
              style={({ pressed }) => [styles.shutter, pressed && { transform: [{ scale: 0.94 }] }]}
            >
              <View style={styles.shutterInner} />
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  top: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  frameBarcode: { width: '78%', aspectRatio: 2.2, borderWidth: 3, borderColor: '#FFFFFF', borderRadius: radius.md },
  frameText: { width: '86%', aspectRatio: 0.8, borderWidth: 3, borderColor: '#FFFFFF', borderRadius: radius.md },
  hint: {
    color: '#FFFFFF',
    fontSize: 16,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowRadius: 6,
  },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  busy: { alignItems: 'center', gap: spacing.sm, height: 80, justifyContent: 'center' },
  shutter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFFFFF' },
});
