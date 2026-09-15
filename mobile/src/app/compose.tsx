import { useLocalSearchParams } from 'expo-router';

import { ComposeScreen } from '@/screens/compose';

export default function ComposeRoute() {
  const p = useLocalSearchParams<{
    text: string;
    engine: 'mlkit' | 'gcv';
    confidence?: string;
    imageUri?: string;
    barcode?: string;
    offline?: string;
    elapsedMs?: string;
  }>();
  return (
    <ComposeScreen
      text={p.text ?? ''}
      engine={p.engine ?? 'mlkit'}
      confidence={p.confidence ? Number(p.confidence) : null}
      imageUri={p.imageUri || null}
      barcode={p.barcode || null}
      offline={p.offline === '1'}
      elapsedMs={p.elapsedMs ? Number(p.elapsedMs) : null}
    />
  );
}
