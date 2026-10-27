import { StyleSheet, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { fontFor, mixColors, motion, radius, shadows, spacing, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/** Выбранная ступень «выпрыгивает» из 85 % с лёгким перелётом — один раз, когда шкала появилась. */
const ACTIVE_POP = new Keyframe({
  0: { transform: [{ scale: 0.85 }] },
  60: { transform: [{ scale: 1.08 }], easing: motion.easing },
  100: { transform: [{ scale: 1 }], easing: motion.easing },
})
  .duration(420)
  .delay(motion.base);

export type ScaleStep = { key: string; label: string; fill: string; onFill: string };

/**
 * Шкала из ступеней: Nutri-Score A–E или NOVA 1–4. Видно сразу и где товар, и сколько ступеней
 * лучше и хуже. Выбранная ступень — в полном цвете, крупнее и с тенью; остальные — бледные
 * подложки того же цвета. Между ступенями 2 px фона — граница без обводки.
 * `active: null` — значения нет: вся шкала серая, подпись рядом объясняет почему.
 * Цвет не единственный носитель: на каждой ступени её буква или цифра, у шкалы — подпись для диктора.
 */
export function GradeScale({ steps, active, label }: { steps: ScaleStep[]; active: string | null; label: string }) {
  const palette = usePalette();
  return (
    <View style={styles.scale} accessibilityRole="image" accessibilityLabel={label}>
      {steps.map((step, index) => {
        const on = step.key === active;
        const first = index === 0;
        const last = index === steps.length - 1;
        const background = active == null ? palette.surfaceAlt : on ? step.fill : mixColors(step.fill, palette.surface, 0.3);
        const ink = active == null ? palette.muted : on ? step.onFill : palette.text;
        return (
          <Animated.View
            key={step.key}
            entering={on ? ACTIVE_POP : undefined}
            style={[
              styles.step,
              first && styles.first,
              last && styles.last,
              { backgroundColor: background },
              on && [styles.active, shadows.card],
            ]}
          >
            <ThemedText
              variant={on ? 'title3' : 'subhead'}
              color={ink}
              style={[styles.text, !on && active != null && styles.dimText]}
              maxFontSizeMultiplier={1.3}
            >
              {step.label}
            </ThemedText>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  scale: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: spacing.xs },
  step: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center' },
  first: { borderTopLeftRadius: radius.sm, borderBottomLeftRadius: radius.sm },
  last: { borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm },
  // Выбранная ступень выше соседей и скруглена со всех сторон — «таблетка» поверх шкалы.
  active: { height: 44, flex: 1.35, borderRadius: radius.sm, zIndex: 1 },
  text: { ...fontFor('700') },
  dimText: { opacity: 0.55 },
});
