// Вход, выход, регистрация и сброс пароля с подменённым Supabase: что уходит в сервис
// и во что превращаются его ответы. Сеть не нужна.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { AuthError, currentSession, isGuest, onAuthChange, resendCode, setGuest, setPassword, signIn, signOut, signUp, storedSession, verifyCode } from './auth';

type Result = { data?: unknown; error: { message: string; status?: number; code?: string } | null };

const SESSION = { access_token: 'token', user: { id: 'user-1' } };

function fakeClient() {
  const ok = (data: unknown = {}): Result => ({ data, error: null });
  const unsubscribe = jest.fn();
  return {
    unsubscribe,
    auth: {
      signUp: jest.fn(async (): Promise<Result> => ok({ session: null, user: { id: 'user-1' } })),
      verifyOtp: jest.fn(async (): Promise<Result> => ok({ session: SESSION })),
      resend: jest.fn(async (): Promise<Result> => ok()),
      signInWithPassword: jest.fn(async (): Promise<Result> => ok({ session: SESSION })),
      resetPasswordForEmail: jest.fn(async (): Promise<Result> => ok()),
      updateUser: jest.fn(async (): Promise<Result> => ok()),
      signOut: jest.fn(async (): Promise<Result> => ok()),
      getSession: jest.fn(async () => ({ data: { session: SESSION } })),
      onAuthStateChange: jest.fn((handler: (event: string, session: unknown) => void) => {
        handler('SIGNED_IN', SESSION);
        return { data: { subscription: { unsubscribe } } };
      }),
    },
  };
}

let mockClient: ReturnType<typeof fakeClient> | null = null;
jest.mock('./supabase', () => ({ getSupabase: () => mockClient, authStorageKey: () => 'sb-test-auth-token' }));
jest.mock('@/constants', () => ({
  ...jest.requireActual('@/constants'),
  ACCOUNTS_ENABLED: true,
  SUPABASE_URL: 'https://test.supabase.co',
}));

// Хранилище гостевого режима — в памяти, без нативного модуля.
const mockStore = new Map<string, string>();
jest.mock('./secure-storage', () => ({
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockStore.set(key, value),
  deleteItemAsync: async (key: string) => void mockStore.delete(key),
}));

const failWith = (message: string, status?: number, code?: string): Result => ({
  data: { session: null },
  error: { message, status, code },
});

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AuthError) return error.code;
    throw error;
  }
  return 'ok';
}

beforeEach(() => {
  mockClient = fakeClient();
  mockStore.clear();
});

describe('регистрация', () => {
  it('уходит почта без пробелов; сессии нет, пока не введён код', async () => {
    expect(await signUp('  new@mail.kz ', 'длинный пароль')).toBeNull();
    expect(mockClient!.auth.signUp).toHaveBeenCalledWith({ email: 'new@mail.kz', password: 'длинный пароль' });
  });

  it('подтверждение почты выключено — сессия сразу', async () => {
    mockClient!.auth.signUp.mockResolvedValueOnce({ data: { session: SESSION }, error: null });
    expect(await signUp('new@mail.kz', '12345678')).toBe(SESSION);
  });

  it('кривая почта и короткий пароль отсекаются до сети', async () => {
    expect(await codeOf(signUp('не почта', '12345678'))).toBe('invalidEmail');
    expect(await codeOf(signUp('new@mail.kz', '1234'))).toBe('weakPassword');
    expect(mockClient!.auth.signUp).not.toHaveBeenCalled();
  });

  it('занятая почта и лимит писем — понятными кодами', async () => {
    mockClient!.auth.signUp.mockResolvedValueOnce(failWith('User already registered', 422));
    expect(await codeOf(signUp('old@mail.kz', '12345678'))).toBe('emailTaken');
    mockClient!.auth.signUp.mockResolvedValueOnce(failWith('Email rate limit exceeded', 429));
    expect(await codeOf(signUp('new@mail.kz', '12345678'))).toBe('tooManyRequests');
  });

  it('новая почта: у пользователя есть identities — ждём код', async () => {
    mockClient!.auth.signUp.mockResolvedValueOnce({
      data: { session: null, user: { id: 'user-1', identities: [{ id: 'identity-1' }] } },
      error: null,
    });
    expect(await signUp('new@mail.kz', '12345678')).toBeNull();
  });

  it('почта уже подтверждена: Supabase отвечает пустышкой и письма не шлёт — говорим «занята»', async () => {
    mockClient!.auth.signUp.mockResolvedValueOnce({
      data: { session: null, user: { id: 'obfuscated', identities: [] } },
      error: null,
    });
    expect(await codeOf(signUp('old@mail.kz', '12345678'))).toBe('emailTaken');
  });

  it('встроенная почта Supabase не пишет на чужой адрес — так и говорим', async () => {
    mockClient!.auth.signUp.mockResolvedValueOnce(
      failWith('Email address "friend@mail.kz" cannot be used as it is not authorized', 400, 'email_address_not_authorized'),
    );
    expect(await codeOf(signUp('friend@mail.kz', '12345678'))).toBe('emailNotAllowed');
  });
});

describe('код из письма', () => {
  it('код регистрации даёт сессию', async () => {
    expect(await verifyCode(' new@mail.kz', ' 123456 ')).toBe(SESSION);
    expect(mockClient!.auth.verifyOtp).toHaveBeenCalledWith({ email: 'new@mail.kz', token: '123456', type: 'signup' });
  });

  it('код сброса пароля — с типом recovery', async () => {
    await verifyCode('user@mail.kz', '654321', 'recovery');
    expect(mockClient!.auth.verifyOtp).toHaveBeenCalledWith(expect.objectContaining({ type: 'recovery' }));
  });

  it('не шесть цифр — ошибка без обращения к сервису; просроченный — codeExpired', async () => {
    expect(await codeOf(verifyCode('user@mail.kz', '12345'))).toBe('wrongCode');
    expect(mockClient!.auth.verifyOtp).not.toHaveBeenCalled();
    mockClient!.auth.verifyOtp.mockResolvedValueOnce(failWith('Token has expired or is invalid', 403));
    expect(await codeOf(verifyCode('user@mail.kz', '123456'))).toBe('codeExpired');
  });

  it('«отправить ещё раз»: для регистрации — resend, для сброса — новое письмо сброса', async () => {
    await resendCode('user@mail.kz', 'signup');
    expect(mockClient!.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'user@mail.kz' });
    await resendCode('user@mail.kz', 'recovery');
    expect(mockClient!.auth.resetPasswordForEmail).toHaveBeenCalledWith('user@mail.kz');
  });
});

describe('вход и выход', () => {
  it('вход по почте и паролю возвращает сессию', async () => {
    expect(await signIn('user@mail.kz ', 'пароль-пароль')).toBe(SESSION);
    expect(mockClient!.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'user@mail.kz', password: 'пароль-пароль' });
  });

  it('неверный пароль и неподтверждённая почта различаются', async () => {
    mockClient!.auth.signInWithPassword.mockResolvedValueOnce(failWith('Invalid login credentials', 400));
    expect(await codeOf(signIn('user@mail.kz', 'не тот'))).toBe('wrongCredentials');
    mockClient!.auth.signInWithPassword.mockResolvedValueOnce(failWith('Email not confirmed', 400));
    expect(await codeOf(signIn('user@mail.kz', 'пароль-пароль'))).toBe('emailNotConfirmed');
  });

  it('выход закрывает сессию в Supabase', async () => {
    await signOut();
    expect(mockClient!.auth.signOut).toHaveBeenCalledTimes(1);
  });

  it('текущая сессия и подписка на вход с отпиской', async () => {
    expect(await currentSession()).toBe(SESSION);
    const handler = jest.fn();
    const stop = onAuthChange(handler);
    expect(handler).toHaveBeenCalledWith(SESSION);
    stop();
    expect(mockClient!.unsubscribe).toHaveBeenCalled();
  });

  it('пустая INITIAL_SESSION — не выход, а SIGNED_OUT — выход', () => {
    const handler = jest.fn();
    onAuthChange(handler);
    const emit = mockClient!.auth.onAuthStateChange.mock.calls[0][0];
    handler.mockClear();
    emit('INITIAL_SESSION', null);
    expect(handler).not.toHaveBeenCalled();
    emit('INITIAL_SESSION', SESSION);
    expect(handler).toHaveBeenLastCalledWith(SESSION);
    emit('SIGNED_OUT', null);
    expect(handler).toHaveBeenLastCalledWith(null);
  });

  it('сохранённая сессия читается с телефона без обращения к серверу, даже с истёкшим токеном', async () => {
    const expired = { ...SESSION, refresh_token: 'refresh', expires_at: 1 };
    await AsyncStorage.setItem('sb-test-auth-token', JSON.stringify(expired));
    expect(await storedSession()).toEqual(expired);
    expect(mockClient!.auth.getSession).not.toHaveBeenCalled();
    await AsyncStorage.setItem('sb-test-auth-token', '{битый json');
    expect(await storedSession()).toBeNull();
    await AsyncStorage.removeItem('sb-test-auth-token');
    expect(await storedSession()).toBeNull();
  });

  it('новый пароль после сброса: короткий не уходит в сервис', async () => {
    expect(await codeOf(setPassword('123'))).toBe('weakPassword');
    await setPassword('новый-пароль');
    expect(mockClient!.auth.updateUser).toHaveBeenCalledWith({ password: 'новый-пароль' });
  });
});

describe('без Supabase и гостевой режим', () => {
  it('без ключей вход невозможен, а выход и сессия ничего не ломают', async () => {
    mockClient = null;
    expect(await codeOf(signIn('user@mail.kz', 'пароль-пароль'))).toBe('unknown');
    await expect(signOut()).resolves.toBeUndefined();
    expect(await currentSession()).toBeNull();
    expect(typeof onAuthChange(() => {})).toBe('function');
  });

  it('«продолжить без аккаунта» запоминается и снимается', async () => {
    expect(await isGuest()).toBe(false);
    await setGuest(true);
    expect(await isGuest()).toBe(true);
    await setGuest(false);
    expect(await isGuest()).toBe(false);
  });
});
