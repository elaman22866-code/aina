import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, CenteredState, Loading } from '@/components/ui';
import { SERVER_ENABLED } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { NetworkError } from '@/lib/api';
import { saveScan } from '@/lib/db';
import { cachedProduct, isLocalCard, lookupBarcode, refreshProduct } from '@/lib/products';
import { syncHistory } from '@/lib/sync';
import type { Analysis, ProductCard } from '@/lib/types';
import { spacing, usePalette } from '@/theme';

import { AnalysisView } from './analysis-view';

type State =
  | { kind: 'loading' }
  | { kind: 'card'; card: ProductCard; offline: boolean }
  | { kind: 'not-found'; barcode: string; pending: boolean; preview: Analysis | null }
  | { kind: 'error'; barcode: string | null };

/**
 * Карточка продукта по штрихкоду (после скана) или по id (из истории и поиска).
 * Карточка из кэша телефона показывается мгновенно, затем обновляется из сети.
 */
export function ProductScreen({ barcode, id, scannedAt }: { barcode?: string; id?: string; scannedAt?: number }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const recorded = useRef(false);

  // Скан записывается в историю один раз, с оценкой, которую пользователь увидел.
  const record = useCallback(
    (card: ProductCard) => {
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
    },
    [barcode, scannedAt],
  );

  // Кнопка «Повторить» просто увеличивает счётчик: загрузка живёт в эффекте и сама себя отменяет.
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((n) => n + 1);

  useEffect(() => {
    let alive = true;
    const show = (next: State) => {
      if (alive) setState(next);
    };

    (async () => {
      const cached = await cachedProduct(barcode ? { barcode } : { id }, profile.lang).catch(() => null);
      if (!alive) return;
      if (cached) show({ kind: 'card', card: cached, offline: false });

      // Свою карточку не перезаписываем данными из сети: состав пользователь проверил сам.
      if (cached && isLocalCard(cached)) {
        if (barcode) record(cached);
        return;
      }

      try {
        if (barcode) {
          const result = await lookupBarcode(barcode, profile.lang);
          if (result.found) {
            show({ kind: 'card', card: result.card, offline: false });
            record(result.card);
          } else if (cached) {
            record(cached);
          } else {
            show({ kind: 'not-found', barcode: result.barcode, pending: result.pending, preview: result.preview });
          }
        } else if (id) {
          const fresh = await refreshProduct(id, profile.lang);
          if (fresh) show({ kind: 'card', card: fresh, offline: false });
          else if (!cached) show({ kind: 'error', barcode: null });
        }
      } catch (error) {
        if (cached) {
          show({ kind: 'card', card: cached, offline: error instanceof NetworkError });
          if (barcode) record(cached);
        } else {
          show({ kind: 'error', barcode: barcode ?? null });
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [barcode, id, profile.lang, record, attempt]);

  const photographIngredients = (code: string) =>
    router.replace({ pathname: '/', params: { mode: 'ingredients', barcode: code } });

  if (state.kind === 'loading') return <Loading label={t('loading')} />;

  if (state.kind === 'error') {
    return (
      <CenteredState title={SERVER_ENABLED ? t('networkError') : t('networkErrorLocal')}>
        <Button title={t('retry')} onPress={retry} />
        {state.barcode ? (
          <Button
            title={t('scanIngredients')}
            variant="secondary"
            onPress={() => photographIngredients(state.barcode!)}
          />
        ) : null}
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
            {state.pending ? t('pendingText') : SERVER_ENABLED ? t('notFoundText') : t('notFoundTextLocal')}
          </Text>
          <Button title={t('scanIngredients')} onPress={() => photographIngredients(state.barcode)} />
        </View>
        {state.preview ? <AnalysisView analysis={state.preview} /> : null}
      </ScrollView>
    );
  }

  const { card, offline } = state;
  const sourceLabel = { off: t('sourceOff'), local: t('sourceLocal') }[card.source as string] ?? t('sourceCommunity');
  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      {offline ? <Text style={[styles.banner, { color: palette.muted }]}>{t('offlineCached')}</Text> : null}
      <View style={styles.header}>
        {card.images.front ? (
          <Image source={{ uri: card.images.front }} style={styles.photo} contentFit="contain" />
        ) : null}
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: palette.text }]}>{card.name ?? card.barcode ?? t('appName')}</Text>
          <Text style={[styles.text, { color: palette.muted }]}>
            {[card.brand, card.quantity, card.barcode].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <AnalysisView analysis={card} />
      {isLocalCard(card) && card.barcode ? (
        <Button title={t('scanIngredients')} variant="secondary" onPress={() => photographIngredients(card.barcode!)} />
      ) : null}
      <Text style={[styles.source, { color: palette.muted }]}>{sourceLabel}</Text>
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
