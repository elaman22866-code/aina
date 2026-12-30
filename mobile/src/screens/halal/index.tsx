import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, TextInput, View } from 'react-native';

import { BrandGradient } from '@/components/gradient';
import { HalalStatusCard } from '@/components/halal-status';
import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { ProductThumb } from '@/components/product-thumb';
import { HeaderButton, ScreenHeader } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { CATALOG_INFO, type CatalogProduct, catalogHalalCertificates, catalogProductsByHalalCert, catalogSearchProducts } from '@/lib/catalog';
import { termsOf } from '@/lib/catalog-queries';
import { catalogDate } from '@/lib/catalog-version';
import { findCertificates, formatCertDate, HALAL_REGISTRY_URL, halalStatus, type HalalStatus, parseHalalCert } from '@/lib/halal';
import { fontFor, radius, shadows, spacing, typography, usePalette } from '@/theme';

const MIN_QUERY = 2;

/**
 * «Проверка HALAL»: одно поле и для продукта, и для номера свидетельства, результат — статус с источником,
 * ниже марки со свидетельствами из каталога. «Сертифицировано» не пишем нигде: свидетельство выдаётся марке,
 * а не товару (lib/halal.ts); отсутствие сведений ≠ «не халал».
 */
export function HalalScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [scroller, setScroller] = useState<ScrollViewInstance | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CatalogProduct[] | null>(null);
  const [picked, setPicked] = useState<CatalogProduct | null>(null);
  const [about, setAbout] = useState(false);
  const [certs, setCerts] = useState<{ cert: string; count: number }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [openProducts, setOpenProducts] = useState<CatalogProduct[]>([]);
  const today = useMemo(() => new Date(), []);
  const trimmed = query.trim();

  useEffect(() => {
    catalogHalalCertificates().then(setCerts).catch(() => setCerts([]));
  }, []);

  useEffect(() => {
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
  }, [trimmed]);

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

  function type(text: string) {
    setQuery(text);
    setPicked(null);
    setResults(null);
  }

  function pick(product: CatalogProduct) {
    setPicked(product);
    scroller?.scrollTo({ y: 0, animated: true });
  }

  const chip = (status: HalalStatus) => {
    if (status.kind === 'brand' && !status.expired) return { label: t('halalChipBrand'), bg: palette.accentSoft, ink: palette.accentInk };
    if (status.kind === 'brand') return { label: t('halalChipExpired'), bg: palette.attentionSoft, ink: palette.attentionInk };
    if (status.kind === 'label') return { label: t('halalChipLabel'), bg: palette.beige, ink: palette.attentionInk };
    return { label: t('halalChipUnknown'), bg: palette.surfaceAlt, ink: palette.muted };
  };

  const nameOf = (product: CatalogProduct) =>
    product.name?.[profile.lang] ?? product.name?.ru ?? product.name?.kk ?? product.name?.en ?? product.barcode;
  const openProduct = (product: CatalogProduct) => router.push({ pathname: '/barcode/[code]', params: { code: product.barcode } });
  const date = catalogDate(CATALOG_INFO.version);

  const active = trimmed.length >= MIN_QUERY;
  const products = active ? results : null;
  // Номер свидетельства ищем только по запросу с цифрой: слово «халал» нашло бы их все.
  const foundCerts = active && /\d/.test(trimmed) ? findCertificates(certs.map((c) => c.cert), trimmed) : [];
  const selected = active ? (picked ?? (products?.length === 1 ? products[0] : null)) : null;
  const others = (products ?? []).filter((product) => product.barcode !== selected?.barcode);

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScreenHeader
        title={t('halalHeroTitle')}
        right={<HeaderButton icon="info" label={t('halalAbout')} onPress={() => setAbout((value) => !value)} />}
      />
      <ScrollView ref={setScroller} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.banner, { backgroundColor: palette.buttonTo }]}>
          <BrandGradient />
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Image source={require('../../../assets/images/3d/crescent.png')} style={styles.crescent} contentFit="contain" />
          </View>
          <View style={styles.flex}>
            <ThemedText variant="title1" color={palette.onButton} style={styles.bannerTitle}>
              HALAL
            </ThemedText>
            <ThemedText variant="callout" color={palette.onButton}>
              {t('halalBannerText')}
            </ThemedText>
          </View>
        </View>

        <View style={styles.body}>
          <View style={[styles.search, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Icon name="search" size={20} color={palette.accent} />
            <TextInput
              value={query}
              onChangeText={type}
              placeholder={t('halalSearchPlaceholder')}
              placeholderTextColor={palette.muted}
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel={t('halalSearchPlaceholder')}
              style={[styles.input, { color: palette.text }]}
            />
            {query ? (
              <Pressable onPress={() => type('')} hitSlop={spacing.md} accessibilityRole="button" accessibilityLabel={t('searchClear')}>
                <Icon name="close-circle" size={20} color={palette.muted} />
              </Pressable>
            ) : null}
          </View>

          {about ? (
            <Card>
              <ThemedText variant="headline">{t('halalAbout')}</ThemedText>
              <ThemedText variant="subhead" tone="muted">
                {t('halalHeroText')}
              </ThemedText>
              <ThemedText variant="subhead" tone="muted">
                {t('halalUnknownText')}
              </ThemedText>
            </Card>
          ) : null}

          {active ? (
            <>
              <SectionTitle>{t('halalResult')}</SectionTitle>
              {foundCerts.length ? (
                <Card style={{ backgroundColor: palette.accentSoft }}>
                  <ThemedText variant="headline" color={palette.accentInk}>
                    {t('halalCheckFound')}
                  </ThemedText>
                  {foundCerts.map((cert) => (
                    <ThemedText key={`${cert.number}-${cert.holder}`} variant="subhead">
                      № {cert.number} · «{cert.holder}» · {t('halalValidTo').toLowerCase()} {formatCertDate(cert.validTo)}
                    </ThemedText>
                  ))}
                </Card>
              ) : null}
              {products === null ? <ActivityIndicator color={palette.accent} /> : null}
              {products?.length === 0 && !foundCerts.length ? (
                <Card>
                  <ThemedText variant="subhead" tone="muted">
                    {/^[\d\s№./-]+$/.test(trimmed) ? t('halalCheckNotFound') : t('halalSearchEmpty')}
                  </ThemedText>
                </Card>
              ) : null}

              {selected ? (
                <View style={styles.selected}>
                  <PressableScale
                    onPress={() => openProduct(selected)}
                    accessibilityRole="button"
                    accessibilityLabel={`${nameOf(selected)}. ${t('halalOpenCard')}`}
                    style={[styles.product, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
                  >
                    <ProductThumb barcode={selected.barcode} size={72} />
                    <View style={styles.flex}>
                      <ThemedText variant="headline" numberOfLines={3}>
                        {nameOf(selected)}
                      </ThemedText>
                      <ThemedText variant="footnote" tone="muted" numberOfLines={1}>
                        {[selected.brand, selected.barcode].filter(Boolean).join(' · ')}
                      </ThemedText>
                    </View>
                    <Icon name="forward" size={20} color={palette.muted} />
                  </PressableScale>
                  <HalalStatusCard status={halalStatus(selected, today)} />
                </View>
              ) : null}

              {others.length ? (
                <View style={[styles.list, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  {others.map((product, index) => {
                    const look = chip(halalStatus(product, today));
                    return (
                      <Pressable
                        key={product.barcode}
                        onPress={() => pick(product)}
                        accessibilityRole="button"
                        accessibilityLabel={`${nameOf(product)}, ${look.label}`}
                        style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }]}
                      >
                        <ProductThumb barcode={product.barcode} size={44} />
                        <View style={styles.flex}>
                          <ThemedText variant="subhead" numberOfLines={2} style={styles.semibold}>
                            {nameOf(product)}
                          </ThemedText>
                          <View style={[styles.chip, { backgroundColor: look.bg }]}>
                            <ThemedText variant="caption" color={look.ink} style={styles.bold}>
                              {look.label}
                            </ThemedText>
                          </View>
                        </View>
                        <Icon name="forward" size={18} color={palette.muted} />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </>
          ) : null}

          {certs.length ? (
            <>
              <SectionTitle>{t('halalBrands')}</SectionTitle>
              <View style={[styles.list, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                {certs.map(({ cert: text, count }, index) => {
                  const cert = parseHalalCert(text);
                  if (!cert) return null;
                  const status = halalStatus({ isHalal: false, halalCert: text }, today);
                  const expired = status.kind === 'brand' && status.expired;
                  const isOpen = open === text;
                  return (
                    <View key={text} style={index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }}>
                      <Pressable
                        onPress={() => setOpen(isOpen ? null : text)}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isOpen }}
                        style={styles.row}
                      >
                        <View style={styles.flex}>
                          <ThemedText variant="callout" style={styles.semibold}>
                            {cert.holder}
                          </ThemedText>
                          <ThemedText variant="footnote" tone="muted">
                            № {cert.number} · {(expired ? t('halalValidToExpired') : t('halalValidTo')).toLowerCase()} {formatCertDate(cert.validTo)}
                          </ThemedText>
                          <ThemedText variant="footnote" tone="muted">
                            {t('halalBrandsCount', { count })}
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
                            <Pressable
                              key={product.barcode}
                              onPress={() => openProduct(product)}
                              accessibilityRole="button"
                              style={styles.subProduct}
                            >
                              <ProductThumb barcode={product.barcode} size={36} />
                              <ThemedText variant="subhead" numberOfLines={2} style={styles.flex}>
                                {nameOf(product)}
                              </ThemedText>
                            </Pressable>
                          ))
                        : null}
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}

          <Button
            title={t('halalOpenRegistry')}
            icon="external"
            variant="secondary"
            onPress={() => Linking.openURL(HALAL_REGISTRY_URL[profile.lang])}
          />
          <ThemedText variant="footnote" tone="muted" style={styles.note}>
            {t('halalSource', { date })}
          </ThemedText>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.xxl * 2 },
  body: { padding: spacing.lg, gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  bold: { ...fontFor('700') },
  semibold: { ...fontFor('600') },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 156 },
  crescent: { width: 132, height: 132 },
  bannerTitle: { letterSpacing: 1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  // Только размер шрифта: lineHeight у однострочного поля на iOS сдвигает текст вверх. minWidth — для веба.
  input: { fontSize: typography.callout.fontSize, flex: 1, minWidth: 0, paddingVertical: spacing.sm, ...fontFor('400') },
  selected: { gap: spacing.md },
  product: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, minHeight: 60 },
  chip: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill },
  subProduct: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  note: { textAlign: 'center', paddingHorizontal: spacing.sm },
});
