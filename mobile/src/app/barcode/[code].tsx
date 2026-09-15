import { useLocalSearchParams } from 'expo-router';

import { ProductScreen } from '@/screens/product';

export default function BarcodeRoute() {
  const { code, t0 } = useLocalSearchParams<{ code: string; t0?: string }>();
  return <ProductScreen key={code} barcode={code} scannedAt={t0 ? Number(t0) : undefined} />;
}
