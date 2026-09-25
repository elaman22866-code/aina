import type { Session } from '@supabase/supabase-js';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { ACCOUNTS_ENABLED } from '@/constants';

import * as auth from '@/lib/auth';
import { pushScans } from '@/lib/cloud';
import { pushFavorites } from '@/lib/favorites';
import { startAuthAutoRefresh } from '@/lib/supabase';

import { useProfile } from './use-profile';

type AuthContextValue = {
  /** Ключи Supabase заданы: экран входа имеет смысл показывать */
  enabled: boolean;
  ready: boolean;
  session: Session | null;
  userId: string | null;
  /** Пользователь выбрал «Продолжить без аккаунта» */
  guest: boolean;
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [guest, setGuest] = useState(false);
  const [ready, setReady] = useState(!ACCOUNTS_ENABLED);
  const { syncWithAccount } = useProfile();

  useEffect(() => {
    if (!ACCOUNTS_ENABLED) return;
    let alive = true;

    Promise.all([auth.currentSession(), auth.isGuest()])
      .then(([current, isGuest]) => {
        if (!alive) return;
        setSession(current);
        setGuest(isGuest);
      })
      .catch(() => {})
      .finally(() => alive && setReady(true));

    const stopRefresh = startAuthAutoRefresh();
    const stopListening = auth.onAuthChange((next) => alive && setSession(next));
    return () => {
      alive = false;
      stopRefresh();
      stopListening();
    };
  }, []);

  // После входа: профиль сливается с облачным, накопленная история уезжает наверх.
  useEffect(() => {
    const id = session?.user?.id;
    if (!id) return;
    syncWithAccount(id).catch(() => {});
    pushScans(id).catch(() => {});
    pushFavorites(id).catch(() => {});
  }, [session?.user?.id, syncWithAccount]);

  const continueAsGuest = useCallback(async () => {
    await auth.setGuest(true);
    setGuest(true);
  }, []);

  const signOutAndForget = useCallback(async () => {
    await auth.signOut();
    setSession(null);
    // Выход — это возврат к экрану входа, поэтому гостевой режим тоже снимаем.
    await auth.setGuest(false);
    setGuest(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      enabled: ACCOUNTS_ENABLED,
      ready,
      session,
      userId: session?.user?.id ?? null,
      guest,
      continueAsGuest,
      signOut: signOutAndForget,
    }),
    [ready, session, guest, continueAsGuest, signOutAndForget],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth вне AuthProvider');
  return value;
}
