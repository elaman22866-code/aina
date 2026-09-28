import { useLocalSearchParams } from 'expo-router';

import { SignInScreen } from '@/screens/auth/sign-in';

export default function SignInRoute() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <SignInScreen initialEmail={email ?? ''} />;
}
