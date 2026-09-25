import { useLocalSearchParams } from 'expo-router';

import { VerifyScreen } from '@/screens/auth/verify';

export default function VerifyRoute() {
  const { email, mode } = useLocalSearchParams<{ email: string; mode?: 'signup' | 'recovery' }>();
  return <VerifyScreen email={email ?? ''} mode={mode === 'recovery' ? 'recovery' : 'signup'} />;
}
