import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Card, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { analyzeText, createSubmission, NetworkError, uploadSubmissionImage } from '@/lib/api';
import { saveScan } from '@/lib/db';
import { analyzeOffline } from '@/lib/offline';
import { syncHistory } from '@/lib/sync';
import type { Analysis } from '@/lib/types';
import { AnalysisView } from '@/screens/product/analysis-view';
import { radius, spacing, usePalette } from '@/theme';

export type ComposeParams = {
  text: string;
  engine: 'mlkit' | 'gcv';
  confidence: number | null;
  imageUri: string | null;
  barcode: string | null;
  offline: boolean;
  elapsedMs: number | null;
};

const PREVIEW_DEBOUNCE_MS = 500;

/**
 * Результат OCR: пользователь правит текст, оценка пересчитывается на лету,
 * затем продукт уходит в очередь модерации.
 */
export function ComposeScreen(params: ComposeParams) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [text, setText] = useState(params.text);
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState(params.barcode ?? '');
  const [preview, setPreview] = useState<Analysis | null>(null);
  const [offline, setOffline] = useState(params.offline);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (!text.trim()) return setPreview(null);
      try {
        setPreview(await analyzeText(text, profile.lang));
        setOffline(false);
      } catch (e) {
        if (e instanceof NetworkError) {
          setPreview(await analyzeOffline(text, profile.lang));
          setOffline(true);
        }
      }
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [text, profile.lang]);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const edited = text.trim() !== params.text.trim() ? text : null;
      const submission = await createSubmission({
        barcode: barcode.trim() || null,
        proposed_name: name.trim() || null,
        ocr_text: params.text,
        edited_text: edited,
        ocr_engine: params.engine,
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
    } catch (e) {
      setError(e instanceof NetworkError ? t('networkError') : String((e as Error).message));
    } finally {
      setSubmitting(false);
    }
  }

  const inputStyle = [styles.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface }];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {done ? (
          <Card>
            <Text style={[styles.title, { color: palette.text }]}>{t('submitted')}</Text>
            <Button title={t('tabScanner')} variant="secondary" onPress={() => router.replace('/')} />
          </Card>
        ) : (
          <Card>
            <Text style={[styles.title, { color: palette.text }]}>{t('composeTitle')}</Text>
            <Text style={{ color: palette.muted }}>{t('composeHint')}</Text>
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
            <Button
              title={submitting ? t('submitting') : t('submit')}
              onPress={submit}
              loading={submitting}
              disabled={!text.trim() || offline}
            />
          </Card>
        )}

        {offline ? <Text style={[styles.note, { color: palette.muted }]}>{t('offlinePreview')}</Text> : null}
        {preview ? <AnalysisView analysis={preview} /> : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 20, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.md, fontSize: 16 },
  textArea: { minHeight: 160, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 14 },
  note: { fontSize: 13, textAlign: 'center' },
});
