import { useLocalSearchParams } from 'expo-router';

import { CarePlanScreen } from '@/screens/care/plan';

export default function CarePlanRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CarePlanScreen id={id} />;
}
