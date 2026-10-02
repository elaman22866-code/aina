import { Children, isValidElement, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { motion, spacing } from '@/theme';

/** Строители появления — в модуле, а не в отрисовке: иначе их пересобирают на каждый рендер. */
const ENTERING = Array.from({ length: 8 }, (_, index) =>
  FadeInDown.duration(motion.enter).delay(index * motion.stagger).easing(motion.easing),
);

/**
 * Стопка карточек, которые появляются лесенкой: каждая чуть позже предыдущей и с небольшим
 * подъёмом. Только для содержимого, которого человек ждёт (вкладка карточки товара), и не для
 * строк прокручиваемых списков — там анимация срабатывала бы заново при каждой прокрутке.
 * Лесенка ограничена восемью шагами (315 мс): дальше всё появляется вместе с восьмым.
 * «Уменьшение движения» Reanimated учитывает сам: карточки просто появляются.
 */
export function Stagger({ children, gap = spacing.md }: { children: ReactNode; gap?: number }) {
  // toArray отбрасывает null и false — пропущенные условием карточки не занимают шаг лесенки.
  const items = Children.toArray(children);
  return (
    <View style={{ gap }}>
      {items.map((child, index) => (
        <Animated.View
          key={isValidElement(child) && child.key != null ? child.key : index}
          entering={ENTERING[Math.min(index, ENTERING.length - 1)]}
        >
          {child}
        </Animated.View>
      ))}
    </View>
  );
}
