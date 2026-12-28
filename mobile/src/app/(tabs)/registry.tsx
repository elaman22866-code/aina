import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { RasffScreen } from '@/screens/rasff';
import { RegistryScreen } from '@/screens/registry';
import { type RegistrySource, SourceSwitch } from '@/screens/registry/source-switch';

export default function RegistryTab() {
  // producer — с карточки товара («Открыть реестр»). at меняется при каждом таком переходе:
  // новый key пересоздаёт экран, и фильтры сбрасываются к записям этого производителя.
  const { producer, at } = useLocalSearchParams<{ producer?: string; at?: string }>();
  const id = producer ? Number(producer) : NaN;
  const [source, setSource] = useState<RegistrySource>('ksek');
  // Переход с карточки товара всегда открывает реестр КСЭК: производитель ищется только в нём.
  const [lastAt, setLastAt] = useState(at);
  if (at !== lastAt) {
    setLastAt(at);
    setSource('ksek');
  }

  const header = <SourceSwitch value={source} onChange={setSource} />;
  if (source === 'rasff') return <RasffScreen header={header} />;
  return (
    <RegistryScreen key={at ?? 'tab'} producer={Number.isInteger(id) && id >= 0 ? id : null} header={header} />
  );
}
