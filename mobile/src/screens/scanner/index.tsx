import { type BarcodeScanningResult, type BarcodeType, CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, CenteredState, Segmented } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { recognizeIngredients } from '@/lib/ocr';
import { radius, spacing } from '@/theme';

export type ScanMode = 'barcode' | 'ingredients';

// expo-camera входит в Expo Go, поэтому приложение запускается без сборки нативного проекта.
// UPC-A приходит отдельным типом, к EAN-13 его приводит normalizeBarcode.
const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];
// Один и тот же код в кадре приходит десятки раз в секунду — открываем карточку один раз.
const SAME_CODE_COOLDOWN_MS = 4000;

type ComposeArgs = { text: string; engine: string; confidence: string; imageUri: string; limited: string; elapsedMs: string };
const EMPTY_COMPOSE: ComposeArgs = { text: '', engine: 'manual', confidence: '', imageUri: '', limited: '', elapsedMs: '' };

export function ScannerScreen({ initialMode, barcode }: { initialMode?: ScanMode; barcode?: string }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const [permission, requestPermission] = useCameraPermissions();
  const isFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  // Режим приходит из маршрута («сфотографировать состав» для ненайденного штрихкода),
  // пользователь может переключить его вручную — тогда выигрывает его выбор.
  const [chosenMode, setChosenMode] = useState<ScanMode | null>(null);
  const mode = chosenMode ?? initialMode ?? 'barcode';
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<CameraView>(null);
  const lastCode = useRef<{ value: string; at: number } | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  function onBarcodeScanned({ data }: BarcodeScanningResult) {
    if (mode !== 'barcode' || !data) return;
    const now = Date.now();
    if (lastCode.current?.value === data && now - lastCode.current.at < SAME_CODE_COOLDOWN_MS) return;
    lastCode.current = { value: data, at: now };
    Haptics.selectionAsync().catch(() => {});
    router.push({ pathname: '/barcode/[code]', params: { code: data, t0: String(now) } });
  }

  function openCompose(args: ComposeArgs) {
    router.push({ pathname: '/compose', params: { ...args, barcode: barcode ?? '' } });
  }

  async function captureIngredients() {
    if (busy || !camera.current) return;
    setBusy(true);
    setError(null);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.9 });
      if (!photo?.uri) throw new Error('no photo');
      const result = await recognizeIngredients(photo.uri, profile.lang);
      // Пустой текст допустим, только если распознавать было нечем: состав можно ввести вручную.
      if (!result.text.trim() && !result.limited) {
        setError(t('ocrFailed'));
        return;
      }
      openCompose({
        text: result.text,
        engine: result.engine,
        confidence: result.confidence != null ? String(result.confidence) : '',
        imageUri: result.imageUri,
        limited: result.limited ? '1' : '',
        elapsedMs: String(result.elapsedMs),
      });
    } catch {
      setError(t('ocrFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!permission) return <CenteredState title={t('loading')} />;

  if (!permission.granted) {
    return (
      <CenteredState title={t('cameraPermissionTitle')} text={t('cameraPermissionText')}>
        {permission.canAskAgain ? <Button title={t('cameraPermissionButton')} onPress={requestPermission} /> : null}
        <Button title={t('enterManually')} variant="secondary" onPress={() => openCompose(EMPTY_COMPOSE)} />
      </CenteredState>
    );
  }

  return (
    <View style={styles.container}>
      {isFocused && appActive ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          autofocus="on"
          onCameraReady={() => setReady(true)}
          barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
          onBarcodeScanned={mode === 'barcode' ? onBarcodeScanned : undefined}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
        <Segmented
          value={mode}
          onChange={(value) => {
            setError(null);
            setChosenMode(value);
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

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        {mode === 'ingredients' ? (
          busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.hint}>{t('recognizing')}</Text>
            </View>
          ) : (
            <Pressable
              onPress={captureIngredients}
              disabled={!ready}
              accessibilityRole="button"
              accessibilityLabel={t('shutter')}
              style={({ pressed }) => [styles.shutter, pressed && { transform: [{ scale: 0.94 }] }]}
            >
              <View style={styles.shutterInner} />
            </Pressable>
          )
        ) : null}
        <Pressable onPress={() => openCompose(EMPTY_COMPOSE)} accessibilityRole="button" style={styles.manual}>
          <Text style={styles.manualText}>{t('enterManually')}</Text>
        </Pressable>
      </View>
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
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', gap: spacing.md },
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
  manual: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  manualText: { color: '#FFFFFF', fontSize: 16, textDecorationLine: 'underline' },
});
