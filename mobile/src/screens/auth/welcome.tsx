import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, Keyframe } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroGradient } from '@/components/gradient';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { useAuth } from '@/hooks/use-auth';
import { useT } from '@/i18n';
import { motion, RISK_COLORS, shadows, spacing, usePalette } from '@/theme';

/**
 * Огоньки светофора у названия «зажигаются» по очереди: появляются из 70 %, чуть перескакивают
 * и садятся. Это первый экран приложения, его видят один раз — здесь уместен авторский момент.
 */
const LIGHT_ENTER = [0, 1, 2].map((index) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ scale: 0.7 }] },
    60: { opacity: 1, transform: [{ scale: 1.12 }], easing: motion.easing },
    100: { opacity: 1, transform: [{ scale: 1 }], easing: motion.easing },
  })
    .duration(420)
    .delay(150 + index * 110),
);

/** Фрукты и овощи вокруг «блюда» — как фрукты по краям экранов в образце. Позиции — доли от сцены. */
const GARNISH = [
  { emoji: '🍎', x: 0.06, y: 0.12, size: 44 },
  { emoji: '🥑', x: 0.78, y: 0.04, size: 46 },
  { emoji: '🍋', x: 0.86, y: 0.58, size: 40 },
  { emoji: '🥕', x: 0.02, y: 0.66, size: 40 },
  { emoji: '🍓', x: 0.62, y: 0.84, size: 36 },
  { emoji: '🥦', x: 0.2, y: 0.88, size: 34 },
];

const pop = (index: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ scale: 0.6 }] },
    100: { opacity: 1, transform: [{ scale: 1 }], easing: motion.easing },
  })
    .duration(motion.slow)
    .delay(250 + index * 60);

const rise = (delay: number) => FadeInDown.duration(motion.slow + 80).delay(delay).easing(motion.easing);
const TITLE_ENTER = rise(430);
const TEXT_ENTER = rise(510);
const ACTIONS_ENTER = rise(600);

/** Первый экран без аккаунта: регистрация, вход и ссылка «без аккаунта» — на пастельной сцене. */
export function WelcomeScreen() {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { continueAsGuest } = useAuth();

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <HeroGradient />

      {/* Сцена: белое «блюдо» с салатом, вокруг — фрукты и овощи. Чистое украшение — для диктора скрыто. */}
      <View style={styles.scene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.plate, shadows.float, { backgroundColor: palette.surface }]}>
          <Text style={styles.plateEmoji} allowFontScaling={false}>
            🥗
          </Text>
        </View>
        {GARNISH.map((item, index) => (
          <Animated.Text
            key={item.emoji}
            entering={pop(index)}
            allowFontScaling={false}
            style={[
              styles.garnish,
              { left: `${item.x * 100}%`, top: `${item.y * 100}%`, fontSize: item.size, lineHeight: item.size * 1.2 },
            ]}
          >
            {item.emoji}
          </Animated.Text>
        ))}
      </View>

      <View style={styles.texts}>
        <View style={styles.brand}>
          <View style={styles.lights}>
            {(['green', 'yellow', 'red'] as const).map((risk, index) => (
              <Animated.View key={risk} entering={LIGHT_ENTER[index]} style={[styles.light, { backgroundColor: RISK_COLORS[risk].fill }]} />
            ))}
          </View>
          <ThemedText variant="title3" tone="accent" style={styles.brandName}>
            {t('appName')}
          </ThemedText>
        </View>
        <Animated.View entering={TITLE_ENTER}>
          <ThemedText style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            {t('welcomeHeadline')}
          </ThemedText>
        </Animated.View>
        <Animated.View entering={TEXT_ENTER}>
          <ThemedText variant="body" tone="muted">
            {t('welcomeSubtitle')}
          </ThemedText>
        </Animated.View>
      </View>

      <Animated.View entering={ACTIONS_ENTER} style={[styles.actions, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button title={t('welcomeSignUp')} onPress={() => router.push('/sign-up')} />
        <Button title={t('welcomeSignIn')} variant="plain" onPress={() => router.push('/sign-in')} />
        <Pressable
          accessibilityRole="button"
          onPress={() => continueAsGuest().then(() => router.replace('/'))}
          style={styles.guest}
        >
          <ThemedText variant="subhead" tone="accent" style={styles.guestText}>
            {t('welcomeGuest')}
          </ThemedText>
        </Pressable>
        <ThemedText variant="footnote" tone="muted" style={styles.center}>
          {t('welcomeGuestHint')}
        </ThemedText>
      </Animated.View>
    </View>
  );
}

const PLATE = 184;

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.lg, gap: spacing.lg },
  scene: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  plate: { width: PLATE, height: PLATE, borderRadius: PLATE / 2, alignItems: 'center', justifyContent: 'center' },
  plateEmoji: { fontSize: 96, lineHeight: 112 },
  garnish: { position: 'absolute' },
  texts: { gap: spacing.md },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lights: { flexDirection: 'row', gap: 4 },
  light: { width: 12, height: 12, borderRadius: 6 },
  brandName: { fontWeight: '800' },
  // Заголовок обложки — единственное место крупнее шкалы: это первый экран, а не экран с данными.
  title: { fontSize: 36, lineHeight: 42, fontWeight: '800' },
  actions: { gap: spacing.md },
  guest: { alignItems: 'center', paddingVertical: spacing.sm, minHeight: 44, justifyContent: 'center' },
  guestText: { fontWeight: '700' },
  center: { textAlign: 'center' },
});
