import { useLocalSearchParams } from 'expo-router';

import { MemberScreen } from '@/screens/member';

export default function MemberRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MemberScreen id={id} />;
}
