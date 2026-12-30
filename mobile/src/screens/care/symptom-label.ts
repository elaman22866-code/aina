import { useT } from '@/i18n';
import type { HubSymptom } from '@/lib/care/triage';

/** Подпись симптома на первом шаге AINA Care. */
export function useSymptomLabel() {
  const t = useT();
  return (code: HubSymptom) =>
    code === 'fever' ? t('careFeverShort') : code === 'dehydration' ? t('careDehydrationShort') : t(`symptom_${code}`);
}
