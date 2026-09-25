import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { dictionaryName } from '@/lib/dictionary';
import type { Fit, FitReason } from '@/lib/fit';
import { formatNumber } from '@/lib/format';
import { FIT_COLORS, motion, radius, RISK_COLORS, spacing, usePalette } from '@/theme';

import { riskLabelKey } from './score-badge';
import { ThemedText } from './themed-text';

const VERDICT_KEY = {
  ok: 'fitOk',
  caution: 'fitCaution',
  avoid: 'fitAvoid',
  unknown: 'fitUnknown',
} as const satisfies Record<Fit['verdict'], keyof Messages>;

/**
 * Главная плашка карточки.
 *
 * С профилем — личный вердикт: «Подходит вам», «Вам не подходит». Без профиля личного вердикта
 * нет, и плашка показывает светофор самого состава теми же словами, что вкладка «Состав»:
 * говорить «вам», ничего о человеке не зная, — пустое обещание.
 *
 * Оценка состава — отдельный кружок своего цвета: зелёное «Подходит вам» рядом с жёлтым «65»
 * честно показывает два разных факта, а не красит оценку в цвет вердикта.
 *
 * Слово, а не только цвет: вердикт читается и в чёрно-белом режиме,
 * и человеком, который не различает красный и зелёный.
 */
export function FitBanner({ fit }: { fit: Fit }) {
  const t = useT();
  const colors = fit.personalized ? FIT_COLORS[fit.verdict] : RISK_COLORS[fit.composition];
  const title = fit.personalized ? t(VERDICT_KEY[fit.verdict]) : t(riskLabelKey(fit.composition));
  const scoreColors = RISK_COLORS[fit.composition];

  return (
    <Animated.View
      entering={FadeIn.duration(motion.base)}
      style={[styles.banner, { backgroundColor: colors.fill }]}
      accessibilityRole="summary"
      accessibilityLabel={`${title}. ${fit.score != null ? t('fitScore', { score: fit.score }) : ''}`}
    >
      <View style={styles.bannerText}>
        <ThemedText variant="title2" color={colors.onFill}>
          {title}
        </ThemedText>
        <ThemedText variant="subhead" color={colors.onFill} style={styles.dim}>
          {bannerHint(fit, t)}
        </ThemedText>
      </View>
      {fit.score != null ? (
        <View style={styles.score}>
          <View style={[styles.scoreCircle, { backgroundColor: scoreColors.fill, borderColor: colors.onFill }]}>
            {/* Кружок фиксирован по высоте: крупный системный шрифт увеличит цифры, но не разорвёт его. */}
            <ThemedText variant="title3" color={scoreColors.onFill} style={styles.scoreDigits} maxFontSizeMultiplier={1.3}>
              {fit.score}
            </ThemedText>
          </View>
          <ThemedText variant="caption" color={colors.onFill} style={styles.dim}>
            {t('fitScoreLabel')}
          </ThemedText>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** Причины вердикта: по строке на каждую, строгие сверху. */
export function FitReasonList({ reasons }: { reasons: FitReason[] }) {
  const text = useFitReasonText();
  const palette = usePalette();
  if (!reasons.length) return null;

  return (
    <View style={styles.reasons}>
      {reasons.map((reason, index) => (
        <View key={`${reason.source}-${reason.code}-${index}`} style={styles.reason}>
          <View style={[styles.dot, { backgroundColor: FIT_COLORS[severityColor(reason)].fill }]} />
          <ThemedText variant="callout" style={styles.reasonText} color={palette.text}>
            {text(reason)}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

function bannerHint(fit: Fit, t: ReturnType<typeof useT>): string {
  if (fit.verdict === 'unknown') return t(fit.basis === 'partial' ? 'fitPartialHint' : 'fitUnknownHint');
  if (fit.reasons.length) return t('fitReasonsCount', { count: fit.reasons.length });
  return t(fit.personalized ? 'fitOkHint' : 'fitSetupHint');
}

const severityColor = (reason: FitReason) =>
  reason.severity === 'avoid' ? 'avoid' : reason.severity === 'caution' ? 'caution' : 'ok';

/**
 * Причина → строка на языке пользователя.
 *
 * Названия ингредиентов берутся из словаря (они там уже переведены), а не дублируются
 * в src/i18n: иначе «масло пальмовое» пришлось бы поддерживать в двух местах.
 */
export function useFitReasonText() {
  const t = useT();
  const { profile } = useProfile();
  const allergen = (code: string) => t(`allergen_${code}` as 'allergen_milk');
  const item = (key?: string) => (key ? dictionaryName(key, profile.lang) : '');

  return (reason: FitReason): string => {
    switch (reason.source) {
      case 'allergen':
        return t('fitReasonAllergen', { name: allergen(reason.code) });
      case 'trace':
        return t('fitReasonTrace', { name: allergen(reason.code) });
      case 'diet':
        if (reason.code === 'halal' && reason.severity === 'info') {
          return reason.detail ? t('fitHalalCert', { cert: reason.detail }) : t('fitHalalCertified');
        }
        return t('fitReasonDiet', {
          diet: t(`diet_${reason.code}` as 'diet_halal'),
          what: item(reason.detail),
        });
      case 'avoid':
        return reason.code === 'additives'
          ? t('fitReasonAdditives', { count: reason.detail ?? '' })
          : t('fitReasonFound', { what: item(reason.detail) });
      case 'nutrient':
        return t(reason.code === 'salt' ? 'fitReasonSalt' : 'fitReasonSugar', {
          value: reason.detail ? formatNumber(Number(reason.detail), profile.lang) : '',
        });
      case 'composition':
        return t('fitReasonComposition');
    }
  };
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: radius.md,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  bannerText: { flex: 1, gap: spacing.xs },
  score: { alignItems: 'center', gap: spacing.xs },
  scoreCircle: {
    minWidth: 52,
    height: 52,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreDigits: { fontVariant: ['tabular-nums'] },
  dim: { opacity: 0.9 },
  reasons: { gap: spacing.md },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  reasonText: { flex: 1 },
});
