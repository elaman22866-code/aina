import { useLocalSearchParams } from 'expo-router';

import { CareIncidentScreen } from '@/screens/care/incident';

export default function CareIncidentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CareIncidentScreen id={id} />;
}
