import { useLocalSearchParams } from 'expo-router';

import { parseHubSymptoms } from '@/lib/care/triage';
import { CareCheckScreen } from '@/screens/care/check';

export default function CareCheckRoute() {
  // symptoms — отмеченное на экране AINA Care: «nausea,fever».
  const { symptoms } = useLocalSearchParams<{ symptoms?: string }>();
  return <CareCheckScreen marked={parseHubSymptoms(symptoms)} />;
}
