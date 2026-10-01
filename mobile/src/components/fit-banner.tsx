import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { dictionaryName } from '@/lib/dictionary';
import type { Fit, FitReason } from '@/lib/fit';
import { fitReasonText } from '@/lib/fit-text';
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
 *
 * Шкала «из 100» — внутри кружка: голое «8» читается как «восемь из десяти», то есть «хорошо».
 */
export function FitBanner({ fit, coverage }: { fit: Fit; coverage: number }) {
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
          {bannerHint(fit, coverage, t)}
        </ThemedText>
      </View>
      {fit.score != null ? (
        <View style={styles.score}>
          <View style={[styles.scoreCircle, { backgroundColor: scoreColors.fill, borderColor: colors.onFill }]}>
            {/* Кружок фиксирован по размеру: крупный системный шрифт увеличит цифры, но не разорвёт его. */}
            <ThemedText variant="title3" color={scoreColors.onFill} style={styles.scoreDigits} maxFontSizeMultiplier={1.3}>
              {fit.score}
            </ThemedText>
            <ThemedText variant="caption" color={scoreColors.onFill} style={styles.scoreScale} maxFontSizeMultiplier={1.15}>
              {t('fitScoreOf')}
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

/**
 * Строка под вердиктом. С профилем — сколько причин нашлось. Без профиля — насколько полно
 * разобран состав: это честная мера уверенности в светофоре, а позвать настроить профиль
 * успевает вкладка «Для меня» прямо под плашкой.
 */
function bannerHint(fit: Fit, coverage: number, t: ReturnType<typeof useT>): string {
  if (fit.verdict === 'unknown') return t(fit.basis === 'partial' ? 'fitPartialHint' : 'fitUnknownHint');
  if (!fit.personalized) return t('coverage', { percent: Math.round(coverage * 100) });
  return fit.reasons.length ? t('fitReasonsCount', { count: fit.reasons.length }) : t('fitOkHint');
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
  return (reason: FitReason): string =>
    fitReasonText(reason, profile.lang, t, (key) => dictionaryName(key, profile.lang));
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
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreDigits: { fontVariant: ['tabular-nums'] },
  // Подпись шкалы прижата к цифрам: вместе они читаются как одно «8 из 100».
  scoreScale: { marginTop: -3, opacity: 0.85 },
  dim: { opacity: 0.9 },
  reasons: { gap: spacing.md },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  reasonText: { flex: 1 },
});
