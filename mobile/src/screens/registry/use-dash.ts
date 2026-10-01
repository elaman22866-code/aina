import { useProfile } from '@/hooks/use-profile';
import { type Messages, translateCount, useT } from '@/i18n';
import { formatFixed, formatNumber } from '@/lib/format';
import { useRegistryColors } from '@/theme';

/** Общее для частей дашборда: язык, перевод, цвета и форматы чисел. */
export function useDash() {
  const t = useT();
  const { profile } = useProfile();
  const colors = useRegistryColors();
  const lang = profile.lang;
  const fmt = (n: number) => formatNumber(n, lang);
  return {
    t,
    lang,
    colors,
    fmt,
    /** Одна цифра после запятой: «164,1» */
    fmt1: (n: number) => formatFixed(n, lang, 1),
    /** Число со словом в нужной форме: «3 записи», «5 записей» */
    tc: (key: keyof Messages, n: number) => translateCount(lang, key, n, { count: fmt(n) }),
  };
}
