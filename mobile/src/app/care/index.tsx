import { useLocalSearchParams } from 'expo-router';

import { CareHubScreen } from '@/screens/care/hub';

export default function CareRoute() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  return <CareHubScreen scrollToIncidents={section === 'incidents'} />;
}
