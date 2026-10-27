import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { CATALOG_INFO, type CatalogProduct, catalogHalalCertificates, catalogProductsByHalalCert, catalogSearchProducts } from '@/lib/catalog';
import { termsOf } from '@/lib/catalog-queries';
import { findCertificates, formatCertDate, HALAL_REGISTRY_URL, type HalalCertificate, halalStatus, type HalalStatus, parseHalalCert } from '@/lib/halal';
import { fontFor, radius, spacing, TOUCH_TARGET, typography, usePalette } from '@/theme';

const MIN_QUERY = 2;

/**
 * AINA HALAL: найти продукт и увидеть, что о нём известно по реестру Halal Damu, проверить номер
 * свидетельства и посмотреть марки со свидетельствами из каталога. «Сертифицировано» не пишем нигде —
 * свидетельство выдаётся марке, а не товару (lib/halal.ts); отсутствие сведений ≠ «не халал».
 */
export function HalalScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CatalogProduct[] | null>(null);
  const [certs, setCerts] = useState<{ cert: string; count: number }[]>([]);
  const [number, setNumber] = useState('');
  const [checked, setChecked] = useState<HalalCertificate[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [openProducts, setOpenProducts] = useState<CatalogProduct[]>([]);
  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    catalogHalalCertificates().then(setCerts).catch(() => setCerts([]));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY) return;
    let alive = true;
    const timer = setTimeout(() => {
      catalogSearchProducts(termsOf(trimmed), {}, 20)
        .then((found) => alive && setResults(found))
        .catch(() => alive && setResults([]));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    catalogProductsByHalalCert(open, 20)
      .then((found) => alive && setOpenProducts(found))
      .catch(() => alive && setOpenProducts([]));
    return () => {
      alive = false;
    };
  }, [open]);

  const chip = (status: HalalStatus) => {
    if (status.kind === 'brand' && !status.expired) return { label: t('halalChipBrand'), bg: palette.accentSoft, ink: palette.accentInk };
    if (status.kind === 'brand') return { label: t('halalChipExpired'), bg: palette.attentionSoft, ink: palette.attentionInk };
    if (status.kind === 'label') return { label: t('halalChipLabel'), bg: palette.beige, ink: palette.attentionInk };
    return { label: t('halalChipUnknown'), bg: palette.surfaceAlt, ink: palette.muted };
  };

  const nameOf = (product: CatalogProduct) => product.name?.[profile.lang] ?? product.name?.ru ?? product.name?.kk ?? product.name?.en ?? null;
  const openProduct = (product: CatalogProduct) => router.push({ pathname: '/barcode/[code]', params: { code: product.barcode } });
  const date = (() => {
    const [y, m, d] = CATALOG_INFO.version.split('-');
    return `${d}.${m}.${y}`;
  })();
  const shownResults = query.trim().length < MIN_QUERY ? null : results;

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={[styles.hero, { backgroundColor: palette.accentSoft }]}>
        <View style={[styles.heroIcon, { backgroundColor: palette.surface }]}>
          <Icon name="ribbon" size={28} color={palette.accent} />
        </View>
        <View style={styles.flex}>
          <ThemedText variant="title3" color={palette.accentInk}>
            {t('halalHeroTitle')}
          </ThemedText>
          <ThemedText variant="subhead" color={palette.accentInk}>
            {t('halalHeroText')}
          </ThemedText>
        </View>
      </View>

      <Card>
        <SectionTitle icon="search-outline" tint="teal">
          {t('halalSearchTitle')}
        </SectionTitle>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('halalSearchPlaceholder')}
          placeholderTextColor={palette.muted}
          autoCorrect={false}
          accessibilityLabel={t('halalSearchTitle')}
          style={[styles.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.background }]}
        />
        {shownResults === null && query.trim().length >= MIN_QUERY ? <ActivityIndicator color={palette.accent} /> : null}
        {shownResults && shownResults.length === 0 ? (
          <ThemedText variant="subhead" tone="muted">
            {t('halalSearchEmpty')}
          </ThemedText>
        ) : null}
        {(shownResults ?? []).map((product) => {
          const look = chip(halalStatus(product, today));
          return (
            <Pressable
              key={product.barcode}
              onPress={() => openProduct(product)}
              accessibilityRole="button"
              style={[styles.result, { borderBottomColor: palette.border }]}
            >
              <View style={styles.flex}>
                <ThemedText variant="subhead" numberOfLines={2}>
                  {nameOf(product) ?? product.barcode}
                </ThemedText>
                <ThemedText variant="footnote" tone="muted" numberOfLines={1}>
                  {[product.brand, product.barcode].filter(Boolean).join(' · ')}
                </ThemedText>
              </View>
              <View style={[styles.chip, { backgroundColor: look.bg }]}>
                <ThemedText variant="caption" color={look.ink} style={styles.bold}>
                  {look.label}
                </ThemedText>
              </View>
            </Pressable>
          );
        })}
      </Card>

      <Card>
        <SectionTitle icon="document-text-outline" tint="blue">
          {t('halalCheckTitle')}
        </SectionTitle>
        <View style={styles.checkRow}>
          <TextInput
            value={number}
            onChangeText={(text) => {
              setNumber(text);
              setChecked(null);
            }}
            placeholder={t('halalCheckPlaceholder')}
            placeholderTextColor={palette.muted}
            autoCorrect={false}
            accessibilityLabel={t('halalCheckTitle')}
            style={[styles.input, styles.grow, { color: palette.text, borderColor: palette.border, backgroundColor: palette.background }]}
          />
          <Button
            title={t('halalCheckButton')}
            size="sm"
            disabled={!number.trim()}
            onPress={() => setChecked(findCertificates(certs.map((c) => c.cert), number))}
          />
        </View>
        {checked && checked.length === 0 ? (
          <ThemedText variant="subhead" tone="muted">
            {t('halalCheckNotFound')}
          </ThemedText>
        ) : null}
        {checked && checked.length > 0 ? (
          <View style={styles.found}>
            <ThemedText variant="subhead" style={styles.bold}>
              {t('halalCheckFound')}
            </ThemedText>
            {checked.map((cert) => (
              <ThemedText key={`${cert.number}-${cert.holder}`} variant="subhead">
                № {cert.number} · «{cert.holder}» · {t('halalValidTo').toLowerCase()} {formatCertDate(cert.validTo)}
              </ThemedText>
            ))}
          </View>
        ) : null}
      </Card>

      <Card>
        <SectionTitle icon="ribbon-outline" tint="violet">
          {t('halalCertificates')}
        </SectionTitle>
        {certs.map(({ cert: text, count }) => {
          const cert = parseHalalCert(text);
          if (!cert) return null;
          const expired = halalStatus({ isHalal: false, halalCert: text }, today).kind === 'brand' && cert.validTo < today.toISOString().slice(0, 10);
          const isOpen = open === text;
          return (
            <View key={text} style={[styles.cert, { borderBottomColor: palette.border }]}>
              <Pressable onPress={() => setOpen(isOpen ? null : text)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} style={styles.certHead}>
                <View style={styles.flex}>
                  <ThemedText variant="headline">{cert.holder}</ThemedText>
                  <ThemedText variant="footnote" tone="muted">
                    № {cert.number} · {expired ? t('halalValidToExpired').toLowerCase() : t('halalValidTo').toLowerCase()} {formatCertDate(cert.validTo)} ·{' '}
                    {t('halalProducts', { count })}
                  </ThemedText>
                </View>
                {expired ? (
                  <View style={[styles.chip, { backgroundColor: palette.attentionSoft }]}>
                    <ThemedText variant="caption" color={palette.attentionInk} style={styles.bold}>
                      {t('halalChipExpired')}
                    </ThemedText>
                  </View>
                ) : null}
                <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={palette.muted} />
              </Pressable>
              {isOpen
                ? openProducts.map((product) => (
                    <Pressable key={product.barcode} onPress={() => openProduct(product)} accessibilityRole="button" style={styles.subProduct}>
                      <Icon name="cube-outline" size={16} color={palette.muted} />
                      <ThemedText variant="subhead" numberOfLines={1} style={styles.flex}>
                        {nameOf(product) ?? product.barcode}
                      </ThemedText>
                    </Pressable>
                  ))
                : null}
            </View>
          );
        })}
      </Card>

      <ThemedText variant="footnote" tone="muted" style={styles.note}>
        {t('halalUnknownText')} {t('halalSource', { date })}
      </ThemedText>
      <Button title={t('halalOpenRegistry')} icon="open-outline" variant="secondary" onPress={() => Linking.openURL(HALAL_REGISTRY_URL[profile.lang])} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  // В вебе у поля ввода своя ширина «на 20 символов» — без нулевой основы оно выталкивает кнопку за край.
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  bold: { ...fontFor('700') },
  hero: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', padding: spacing.lg, borderRadius: radius.lg },
  heroIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: TOUCH_TARGET,
    fontSize: typography.callout.fontSize,
    ...fontFor('400'),
  },
  result: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  chip: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill, maxWidth: 140 },
  checkRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  found: { gap: spacing.xs },
  cert: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm, gap: spacing.xs },
  certHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  subProduct: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs, paddingLeft: spacing.sm },
  note: { textAlign: 'center', paddingHorizontal: spacing.sm },
});
