import { useLocalSearchParams } from 'expo-router';

import { RegistryScreen } from '@/screens/registry';

export default function RegistryTab() {
  // producer — с карточки товара («Открыть реестр»). at меняется при каждом таком переходе:
  // новый key пересоздаёт экран, и фильтры сбрасываются к записям этого производителя.
  const { producer, at } = useLocalSearchParams<{ producer?: string; at?: string }>();
  const id = producer ? Number(producer) : NaN;
  return <RegistryScreen key={at ?? 'tab'} producer={Number.isInteger(id) && id >= 0 ? id : null} />;
}
