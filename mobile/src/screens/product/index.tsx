import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, CenteredState, Loading } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { getProduct, lookupBarcode, NetworkError } from '@/lib/api';
import { cacheCard, cachedCard, saveScan } from '@/lib/db';
import { syncHistory } from '@/lib/sync';
import type { Analysis, ProductCard } from '@/lib/types';
import { spacing, usePalette } from '@/theme';

import { AnalysisView } from './analysis-view';

type State =
  | { kind: 'loading' }
  | { kind: 'card'; card: ProductCard; offline: boolean }
  | { kind: 'not-found'; barcode: string; pending: boolean; preview: Analysis | null }
  | { kind: 'error' };

/**
 * Карточка продукта по штрихкоду (после скана) или по id (из истории и поиска).
 * Сначала мгновенно показывается кэш, затем карточка обновляется с сервера.
 */
export function ProductScreen({ barcode, id, scannedAt }: { barcode?: string; id?: string; scannedAt?: number }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const recorded = useRef(false);

  const load = useCallback(async () => {
    const cached = await cachedCard(barcode ? { barcode } : { id });
    if (cached) setState({ kind: 'card', card: cached, offline: false });

    try {
      if (barcode) {
        const result = await lookupBarcode(barcode, profile.lang);
        if (result.found) {
          await cacheCard(result.card, profile.lang);
          setState({ kind: 'card', card: result.card, offline: false });
          record(result.card);
        } else {
          setState({ kind: 'not-found', barcode, pending: result.pending_submission, preview: result.preview });
        }
      } else if (id) {
        const card = await getProduct(id, profile.lang);
        await cacheCard(card, profile.lang);
        setState({ kind: 'card', card, offline: false });
      }
    } catch (error) {
      if (cached) {
        setState({ kind: 'card', card: cached, offline: error instanceof NetworkError });
        if (barcode) record(cached);
      } else {
        setState({ kind: 'error' });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barcode, id, profile.lang]);

  // Скан записывается в историю один раз, с оценкой, которую пользователь увидел.
  function record(card: ProductCard) {
    if (recorded.current || !barcode) return;
    recorded.current = true;
    saveScan({
      mode: 'barcode',
      barcode,
      product_id: card.id,
      submission_id: null,
      name: card.name,
      score: card.classification.score,
      risk: card.classification.overall,
      recognition_ms: scannedAt ? Date.now() - scannedAt : null,
    })
      .then(syncHistory)
      .catch(() => {});
  }

  useEffect(() => {
    load();
  }, [load]);

  if (state.kind === 'loading') return <Loading label={t('loading')} />;

  if (state.kind === 'error') {
    return (
      <CenteredState title={t('networkError')}>
        <Button title={t('retry')} onPress={load} />
      </CenteredState>
    );
  }

  if (state.kind === 'not-found') {
    return (
      <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
        <View style={styles.notFound}>
          <Text style={[styles.title, { color: palette.text }]}>
            {state.pending ? t('pendingTitle') : t('notFoundTitle')}
          </Text>
          <Text style={[styles.text, { color: palette.muted }]}>
            {state.pending ? t('pendingText') : t('notFoundText')}
          </Text>
          <Button
            title={t('scanIngredients')}
            onPress={() => router.replace({ pathname: '/', params: { mode: 'ingredients', barcode: state.barcode } })}
          />
        </View>
        {state.preview ? <AnalysisView analysis={state.preview} /> : null}
      </ScrollView>
    );
  }

  const { card, offline } = state;
  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      {offline ? <Text style={[styles.banner, { color: palette.muted }]}>{t('offlineCached')}</Text> : null}
      <View style={styles.header}>
        {card.images.front ? (
          <Image source={{ uri: card.images.front }} style={styles.photo} contentFit="contain" />
        ) : null}
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: palette.text }]}>{card.name ?? card.barcode}</Text>
          <Text style={[styles.text, { color: palette.muted }]}>
            {[card.brand, card.quantity, card.barcode].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <AnalysisView analysis={card} />
      <Text style={[styles.source, { color: palette.muted }]}>
        {card.source === 'off' ? t('sourceOff') : t('sourceCommunity')}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  banner: { fontSize: 13, textAlign: 'center' },
  header: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  photo: { width: 72, height: 96, borderRadius: 8 },
  headerText: { flex: 1, gap: spacing.xs },
  title: { fontSize: 22, fontWeight: '700' },
  text: { fontSize: 15, lineHeight: 21 },
  notFound: { gap: spacing.md, paddingVertical: spacing.lg },
  source: { fontSize: 12, textAlign: 'center' },
});
