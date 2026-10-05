import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { catalogImageUrl } from '@/lib/catalog';
import { radius, usePalette } from '@/theme';

/**
 * Фото товара в плитке. Плитка есть всегда: без фото или если картинка не загрузилась
 * (магазины меняют ссылки) — значок корзины, и строка не «съезжает».
 *
 * `uri` — фото уже известно (карточка, результат поиска). Иначе по `barcode` фото ищется во вшитом
 * каталоге: в истории и избранном сохранено только название, а с фото список читается как витрина.
 */
export function ProductThumb({
  uri,
  barcode,
  size = 56,
  height,
  style,
  onError,
}: {
  uri?: string | null;
  barcode?: string | null;
  size?: number;
  /** Высота, если плитка не квадратная (шапка карточки) */
  height?: number;
  style?: ViewStyle;
  /** Фото не загрузилось — плитка уже показывает корзину; подложке вокруг тоже пора стать обычной */
  onError?: () => void;
}) {
  const palette = usePalette();
  const [found, setFound] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const source = uri ?? found;
  const photo = !!source && !failed;

  useEffect(() => {
    if (uri || !barcode) return;
    let alive = true;
    catalogImageUrl(barcode)
      .then((url) => alive && setFound(url))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [uri, barcode]);

  return (
    <View
      style={[
        styles.thumb,
        {
          width: size,
          height: height ?? size,
          borderRadius: Math.min(radius.md, size / 3.5),
          backgroundColor: photo ? palette.photoBackdrop : palette.surfaceAlt,
        },
        // Белая плитка на белой карточке без рамки теряет форму — точка оценки в углу повисла бы в воздухе.
        photo && { borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border },
        style,
      ]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {photo ? (
        // Размер явно, а не absoluteFill: в браузере expo-image с absoluteFill застревает на «проявлении».
        <Image
          source={{ uri: source }}
          style={styles.image}
          contentFit="contain"
          transition={150}
          onError={() => {
            setFailed(true);
            onError?.();
          }}
        />
      ) : (
        <Ionicons name="basket-outline" size={Math.round(size * 0.42)} color={palette.muted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  image: { width: '86%', height: '86%' },
});
