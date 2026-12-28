import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { spacing } from '@/theme';

import { Segmented } from './parts';
import { useDash } from './use-dash';

export type RegistrySource = 'ksek' | 'rasff';

/**
 * Источник данных вкладки «Реестр»: реестр КСЭК МЗ РК или уведомления RASFF (ЕС) о Казахстане.
 * Новой вкладки внизу нет — их уже пять, поэтому источники переключаются здесь, над шапкой.
 */
export function SourceSwitch({ value, onChange }: { value: RegistrySource; onChange: (value: RegistrySource) => void }) {
  const { t, colors } = useDash();
  return (
    <View style={styles.row} accessibilityLabel={t('sourceSwitch')}>
      <ThemedText variant="footnote" color={colors.muted}>
        {t('sourceSwitch')}
      </ThemedText>
      <Segmented<RegistrySource>
        stretch
        value={value}
        onChange={onChange}
        options={[
          { value: 'ksek', label: t('sourceKsek') },
          { value: 'rasff', label: t('sourceRasff') },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs },
});
