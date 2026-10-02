import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, Keyframe } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroGradient } from '@/components/gradient';
import { useLightStatusBar } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { useAuth } from '@/hooks/use-auth';
import { useT } from '@/i18n';
import { HERO_INK, motion, RISK_COLORS, spacing, usePalette } from '@/theme';

/**
 * Огоньки светофора «зажигаются» по очереди: появляются из 70 %, чуть перескакивают и садятся.
 * Это первый экран приложения, его видят один раз — здесь уместен авторский момент.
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

const rise = (delay: number) => FadeInDown.duration(motion.slow + 80).delay(delay).easing(motion.easing);
const TITLE_ENTER = rise(430);
const TEXT_ENTER = rise(510);
const ACTIONS_ENTER = rise(600);

/** Первый экран без аккаунта: регистрация, вход и ссылка «без аккаунта» — всё на фирменном градиенте. */
export function WelcomeScreen() {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { continueAsGuest } = useAuth();
  useLightStatusBar();

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.xl }]}>
      {/* Сверху светлее, внизу глубже: мелкий текст у кнопок стоит на тёмной части (контраст 7 : 1). */}
      <HeroGradient from={palette.heroTo} to={palette.heroFrom} />
      <View style={styles.hero}>
        <View style={styles.lights}>
          {(['green', 'yellow', 'red'] as const).map((risk, index) => (
            <Animated.View
              key={risk}
              entering={LIGHT_ENTER[index]}
              style={[styles.light, { backgroundColor: RISK_COLORS[risk].fill }]}
            />
          ))}
        </View>
        <Animated.View entering={TITLE_ENTER}>
          <ThemedText color={HERO_INK.text} style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            {t('welcomeTitle')}
          </ThemedText>
        </Animated.View>
        <Animated.View entering={TEXT_ENTER}>
          <ThemedText variant="body" color={HERO_INK.muted}>
            {t('welcomeSubtitle')}
          </ThemedText>
        </Animated.View>
      </View>

      <Animated.View entering={ACTIONS_ENTER} style={[styles.actions, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button title={t('welcomeSignUp')} variant="onHero" onPress={() => router.push('/sign-up')} />
        <Button title={t('welcomeSignIn')} variant="onHeroGhost" onPress={() => router.push('/sign-in')} />
        <Pressable
          accessibilityRole="button"
          onPress={() => continueAsGuest().then(() => router.replace('/'))}
          style={styles.guest}
        >
          <ThemedText variant="subhead" color={HERO_INK.text} style={styles.underline}>
            {t('welcomeGuest')}
          </ThemedText>
        </Pressable>
        <ThemedText variant="footnote" color={HERO_INK.muted} style={styles.center}>
          {t('welcomeGuestHint')}
        </ThemedText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.lg, justifyContent: 'space-between' },
  hero: { flex: 1, justifyContent: 'center', gap: spacing.md },
  lights: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  light: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)' },
  // Название приложения — единственное место крупнее шкалы: это обложка, а не экран с данными.
  title: { fontSize: 44, lineHeight: 50, fontWeight: '800' },
  actions: { gap: spacing.md },
  guest: { alignItems: 'center', paddingVertical: spacing.md, minHeight: 44, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  center: { textAlign: 'center' },
});
