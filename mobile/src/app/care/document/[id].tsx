import { useLocalSearchParams } from 'expo-router';

import { CareDocumentScreen } from '@/screens/care/document';

export default function CareDocumentRoute() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>();
  return <CareDocumentScreen id={id} kind={kind === 'claim' ? 'claim' : 'ksek'} />;
}
