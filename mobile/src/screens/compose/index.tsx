import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Illustration } from '@/components/illustration';
import { Button, Card, SectionTitle } from '@/components/ui';
import { SERVER_ENABLED } from '@/constants';
import { useAuth } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { createSubmission, NetworkError, uploadSubmissionImage } from '@/lib/api';
import { saveScan } from '@/lib/db';
import { analyzeLocally, saveLocalProduct } from '@/lib/products';
import { flushSubmissions, queueSubmission } from '@/lib/submissions';
import { syncHistory } from '@/lib/sync';
import type { OcrEngine } from '@/lib/ocr';
import type { Analysis } from '@/lib/types';
import { CompositionView } from '@/screens/product/composition';
import { fontFor, radius, spacing, usePalette } from '@/theme';

export type ComposeParams = {
  text: string;
  engine: OcrEngine;
  confidence: number | null;
  imageUri: string | null;
  barcode: string | null;
  /** Кириллицу распознать было нечем — пользователь дописывает состав сам */
  limited: boolean;
  elapsedMs: number | null;
};

// Анализ идёт на телефоне за миллисекунды — короткая пауза только чтобы не считать на каждую букву.
const PREVIEW_DEBOUNCE_MS = 150;

/**
 * Результат OCR: пользователь правит текст, оценка пересчитывается на лету.
 * Без сервера продукт сохраняется на телефоне, с сервером — уходит в очередь модерации.
 */
export function ComposeScreen(params: ComposeParams) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const { enabled: accountsEnabled, userId } = useAuth();
  const [text, setText] = useState(params.text);
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState(params.barcode ?? '');
  const [preview, setPreview] = useState<Analysis | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const analysis = text.trim() ? await analyzeLocally(text, profile.lang).catch(() => null) : null;
      if (!cancelled) setPreview(analysis);
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, profile.lang]);

  async function saveLocally() {
    const card = await saveLocalProduct({
      text,
      name: name.trim() || null,
      barcode: barcode.trim() || null,
      lang: profile.lang,
    });
    await saveScan({
      mode: 'ocr',
      barcode: card.barcode,
      product_id: card.id,
      submission_id: null,
      name: card.name,
      score: card.classification.score,
      risk: card.classification.overall,
      recognition_ms: params.elapsedMs,
    });
    // Вошли в аккаунт — делимся составом: после проверки товар появится в каталоге у всех.
    if (userId) {
      await queueSubmission({ barcode: card.barcode, name: card.name, text, lang: profile.lang }).catch(() => {});
      flushSubmissions(userId);
    }
    router.replace({ pathname: '/product/[id]', params: { id: card.id } });
  }

  async function submitToServer() {
    const edited = text.trim() !== params.text.trim() ? text : null;
    const submission = await createSubmission({
      barcode: barcode.trim() || null,
      proposed_name: name.trim() || null,
      ocr_text: params.text,
      edited_text: edited,
      ocr_engine: params.engine === 'gcv' ? 'gcv' : 'mlkit',
      ocr_confidence: params.confidence,
      lang: profile.lang,
    });
    if (params.imageUri) {
      // Фото — для модератора; ошибка загрузки не должна терять саму заявку.
      uploadSubmissionImage(submission.id, 'ingredients', params.imageUri).catch(() => {});
    }
    await saveScan({
      mode: 'ocr',
      barcode: barcode.trim() || null,
      product_id: null,
      submission_id: submission.id,
      name: name.trim() || null,
      score: submission.preview.classification.score,
      risk: submission.preview.classification.overall,
      recognition_ms: params.elapsedMs,
    });
    syncHistory();
    setPreview(submission.preview);
    setDone(true);
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      if (SERVER_ENABLED) await submitToServer();
      else await saveLocally();
    } catch (e) {
      setError(e instanceof NetworkError ? t('networkError') : String((e as Error).message));
    } finally {
      setSubmitting(false);
    }
  }

  const inputStyle = [styles.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface }];
  const submitTitle = SERVER_ENABLED
    ? submitting
      ? t('submitting')
      : t('submit')
    : submitting
      ? t('savingLocal')
      : t('saveLocal');

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {done ? (
          <Card>
            {/* Успех — единственный «праздничный» кадр этого экрана: иллюстрация, а не галочка в кружке. */}
            <Illustration name="success" size={132} breathe />
            <Text style={[styles.title, { color: palette.text }]}>{t('submitted')}</Text>
            <Button title={t('tabScanner')} variant="secondary" onPress={() => router.replace('/scanner')} />
          </Card>
        ) : (
          <Card>
            <Text style={[styles.title, { color: palette.text }]}>{t('composeTitle')}</Text>
            <Text style={{ color: params.limited ? palette.danger : palette.muted }}>
              {params.limited ? t('composeLimited') : t('composeHint')}
            </Text>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              textAlignVertical="top"
              style={[...inputStyle, styles.textArea]}
              accessibilityLabel={t('ingredients')}
            />
            <SectionTitle>{t('productName')}</SectionTitle>
            <TextInput value={name} onChangeText={setName} style={inputStyle} accessibilityLabel={t('productName')} />
            <SectionTitle>{t('barcode')}</SectionTitle>
            <TextInput
              value={barcode}
              onChangeText={setBarcode}
              keyboardType="number-pad"
              style={inputStyle}
              accessibilityLabel={t('barcode')}
            />
            {error ? <Text style={{ color: palette.danger }}>{error}</Text> : null}
            {!SERVER_ENABLED && accountsEnabled ? (
              <Text style={{ color: palette.muted, lineHeight: 20 }}>{userId ? t('composeShareOn') : t('composeShareGuest')}</Text>
            ) : null}
            <Button title={submitTitle} onPress={submit} loading={submitting} disabled={!text.trim()} />
          </Card>
        )}

        {preview ? <CompositionView analysis={preview} /> : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 20, ...fontFor('700') },
  input: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.md, fontSize: 16, ...fontFor('400') },
  textArea: { minHeight: 160, fontSize: 14, ...fontFor('400') },
});
