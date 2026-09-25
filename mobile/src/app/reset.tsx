import { useLocalSearchParams } from 'expo-router';

import { ResetScreen } from '@/screens/auth/reset';

export default function ResetRoute() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <ResetScreen email={email} />;
}
