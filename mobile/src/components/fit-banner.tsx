import { StyleSheet, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import type { Risk } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { dictionaryName } from '@/lib/dictionary';
import type { Fit, FitReason } from '@/lib/fit';
import { fitReasonText } from '@/lib/fit-text';
import { fontFor, FIT_COLORS, motion, radius, RISK_COLORS, shadows, spacing, usePalette } from '@/theme';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { riskLabelKey } from './score-badge';
import { ScoreRing, useCountUp } from './score-ring';
import { ThemedText } from './themed-text';
import type { IconName } from './ui';

/**
 * Появление плашки: чуть снизу, из 96 % размера и прозрачности. Не из нуля — в жизни ничего
 * не возникает из точки. 320 мс с замедлением; совпадает по времени с вибрацией после скана.
 */
const BANNER_ENTER = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 8 }, { scale: 0.96 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: motion.easing },
}).duration(motion.slow);

const VERDICT_KEY = {
  ok: 'fitOk',
  caution: 'fitCaution',
  avoid: 'fitAvoid',
  unknown: 'fitUnknown',
} as const satisfies Record<Fit['verdict'], keyof Messages>;

/** Проверяем для члена семьи — вердикт называет его, а не «вам». */
const VERDICT_FOR_KEY = {
  ok: 'fitOkFor',
  caution: 'fitCaution',
  avoid: 'fitAvoidFor',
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
export function FitBanner({
  fit,
  coverage,
  flagged,
  onPress,
}: {
  fit: Fit;
  coverage: number;
  /** Что именно спорное — «сироп, сахар»; главное видно без перехода */
  flagged?: string;
  onPress?: () => void;
}) {
  const t = useT();
  const palette = usePalette();
  const { checks } = useProfile();
  // Цвет плашки — вердикт (с профилем) или светофор состава (без профиля).
  const tone: Risk = fit.personalized ? VERDICT_RISK[fit.verdict] : fit.composition;
  const title = !fit.personalized
    ? t(riskLabelKey(fit.composition))
    : checks.name
      ? t(VERDICT_FOR_KEY[fit.verdict], { name: checks.name })
      : t(VERDICT_KEY[fit.verdict]);
  const scoreRisk = fit.composition;
  // Цифра в кольце набирается вместе с дугой; диктор слышит итог сразу (accessibilityLabel плашки).
  const shownScore = useCountUp(fit.score ?? 0);

  const hint = bannerHint(fit, coverage, t);

  return (
    <Animated.View entering={BANNER_ENTER}>
      <PressableScale
        onPress={onPress}
        disabled={!onPress}
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityLabel={[title, fit.score != null ? t('fitScore', { score: fit.score }) : null, flagged, hint].filter(Boolean).join('. ')}
        style={[styles.banner, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
      >
        {fit.score != null ? (
          // Кольцо фиксировано по размеру: крупный системный шрифт увеличит цифры, но не разорвёт его.
          // Дуга — цвет светофора состава, значок у заголовка — вердикт: это два разных факта.
          <ScoreRing score={fit.score} size={78} stroke={7} fill={palette.surface} track={palette.surfaceAlt} arc={RISK_COLORS[scoreRisk].fill}>
            <ThemedText variant="title2" style={styles.scoreDigits} maxFontSizeMultiplier={1.2}>
              {shownScore}
            </ThemedText>
            <ThemedText variant="caption" tone="muted" style={styles.scoreScale} maxFontSizeMultiplier={1.1}>
              {t('fitScoreOf')}
            </ThemedText>
          </ScoreRing>
        ) : null}
        <View style={styles.bannerText}>
          <View style={styles.titleRow}>
            {/* Значок рядом со словом: вердикт читается и без цвета, и в чёрно-белом режиме. */}
            <View style={[styles.icon, { backgroundColor: RISK_COLORS[tone].fill }]}>
              <Icon name={VERDICT_ICON[tone]} size={14} color={RISK_COLORS[tone].onFill} />
            </View>
            <ThemedText variant="headline" style={styles.title}>
              {title}
            </ThemedText>
          </View>
          {flagged ? (
            <ThemedText variant="subhead" tone="muted" numberOfLines={2}>
              {flagged}
            </ThemedText>
          ) : null}
          <ThemedText variant="subhead" tone="muted">
            {hint}
          </ThemedText>
        </View>
        {onPress ? <Icon name="forward" size={20} color={palette.accent} /> : null}
      </PressableScale>
    </Animated.View>
  );
}

const VERDICT_RISK = { ok: 'green', caution: 'yellow', avoid: 'red', unknown: 'unknown' } as const satisfies Record<
  Fit['verdict'],
  Risk
>;

const VERDICT_ICON: Record<Risk, IconName> = {
  green: 'checkmark',
  yellow: 'alert',
  red: 'close',
  unknown: 'help',
};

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
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  bannerText: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  icon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  title: { flex: 1, ...fontFor('700') },
  scoreDigits: { fontVariant: ['tabular-nums'], ...fontFor('800', 'display') },
  // Подпись шкалы прижата к цифрам: вместе они читаются как одно «8 из 100».
  scoreScale: { marginTop: -3 },
  reasons: { gap: spacing.md },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  reasonText: { flex: 1 },
});
