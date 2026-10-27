import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, Keyframe } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroGradient } from '@/components/gradient';
import { Illustration } from '@/components/illustration';
import { Logo } from '@/components/logo';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { useAuth } from '@/hooks/use-auth';
import { useT } from '@/i18n';
import { fontFor, motion, spacing } from '@/theme';

/**
 * Логотип AINA проявляется из 92 % без перескока: перелёт в приложении один — у «печати вердикта»
 * на карточке товара, и первый экран его не повторяет.
 */
const LOGO_ENTER = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.92 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: motion.easing },
})
  .duration(motion.slow + 80)
  .delay(150);

/** Сцена — 3D-иллюстрация «блюдо и лист AINA» (Illustration), проявляется первой и потом еле заметно «дышит». */
const SCENE_ENTER = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.92 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: motion.easing },
}).duration(motion.slow + 120);

const rise = (delay: number) => FadeInDown.duration(motion.slow + 80).delay(delay).easing(motion.easing);
const TITLE_ENTER = rise(430);
const TEXT_ENTER = rise(510);
const ACTIONS_ENTER = rise(600);

/** Первый экран без аккаунта: регистрация, вход и ссылка «без аккаунта» — на пастельной сцене. */
export function WelcomeScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { continueAsGuest } = useAuth();

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <HeroGradient />

      {/* Сцена: 3D-иллюстрация. Чистое украшение — для диктора скрыта (это делает сама Illustration). */}
      <Animated.View entering={SCENE_ENTER} style={styles.scene}>
        <Illustration name="welcome" size={232} breathe />
      </Animated.View>

      <View style={styles.texts}>
        <Animated.View entering={LOGO_ENTER}>
          <Logo size={44} tagline={t('homeTagline')} />
        </Animated.View>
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


const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.lg, gap: spacing.lg },
  scene: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  texts: { gap: spacing.md },
  // Заголовок обложки — единственное место крупнее шкалы: это первый экран, а не экран с данными.
  title: { fontSize: 36, lineHeight: 42, ...fontFor('800', 'display') },
  actions: { gap: spacing.md },
  guest: { alignItems: 'center', paddingVertical: spacing.sm, minHeight: 44, justifyContent: 'center' },
  guestText: { ...fontFor('700') },
  center: { textAlign: 'center' },
});
