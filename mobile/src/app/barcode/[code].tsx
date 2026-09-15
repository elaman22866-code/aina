import { useLocalSearchParams } from 'expo-router';

import { normalizeBarcode } from '@/lib/products';
import { ProductScreen } from '@/screens/product';

export default function BarcodeRoute() {
  const { code, t0 } = useLocalSearchParams<{ code: string; t0?: string }>();
  const barcode = normalizeBarcode(code) ?? code;
  return <ProductScreen key={barcode} barcode={barcode} scannedAt={t0 ? Number(t0) : undefined} />;
}
