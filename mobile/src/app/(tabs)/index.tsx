import { useLocalSearchParams } from 'expo-router';

import { type ScanMode, ScannerScreen } from '@/screens/scanner';

export default function ScannerRoute() {
  const { mode, barcode } = useLocalSearchParams<{ mode?: ScanMode; barcode?: string }>();
  return <ScannerScreen initialMode={mode} barcode={barcode || undefined} />;
}
