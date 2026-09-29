import { authErrorCode, isCode, isEmail, isPasswordStrong } from './auth';

describe('authErrorCode', () => {
  // Слева — сообщения, которые Supabase присылает на самом деле, по-английски.
  const cases: [string, string][] = [
    ['User already registered', 'emailTaken'],
    ['Invalid login credentials', 'wrongCredentials'],
    ['Email not confirmed', 'emailNotConfirmed'],
    ['Token has expired or is invalid', 'codeExpired'],
    ['Invalid token', 'wrongCode'],
    ['Password should be at least 6 characters', 'weakPassword'],
    ['Unable to validate email address: invalid format', 'invalidEmail'],
    ['Email rate limit exceeded', 'tooManyRequests'],
    ['Email address "a@b.kz" cannot be used as it is not authorized', 'emailNotAllowed'],
    ['For security purposes, you can only request this after 42 seconds', 'tooManyRequests'],
    ['Network request failed', 'network'],
    ['TypeError: Failed to fetch', 'network'],
    ['Something nobody predicted', 'unknown'],
  ];

  it.each(cases)('%s → %s', (message, code) => {
    expect(authErrorCode(message)).toBe(code);
  });

  it('код 429 важнее текста: это «слишком часто», а не «неверная почта»', () => {
    expect(authErrorCode('Email link is invalid or has expired', 429)).toBe('tooManyRequests');
  });

  it('код ошибки Supabase надёжнее текста: чужой адрес для встроенной почты', () => {
    expect(authErrorCode('Error sending confirmation email', 400, 'email_address_not_authorized')).toBe('emailNotAllowed');
  });

  it('регистр не важен', () => {
    expect(authErrorCode('INVALID LOGIN CREDENTIALS')).toBe('wrongCredentials');
  });
});

describe('проверки полей', () => {
  it.each(['a@b.kz', ' mail@example.com '])('%s — это почта', (value) => {
    expect(isEmail(value)).toBe(true);
  });

  it.each(['', 'a@b', 'a b@c.kz', '@b.kz', 'a@.kz'])('%s — не почта', (value) => {
    expect(isEmail(value)).toBe(false);
  });

  it('пароль короче восьми знаков не принимаем', () => {
    expect(isPasswordStrong('1234567')).toBe(false);
    expect(isPasswordStrong('12345678')).toBe(true);
  });

  it('код — ровно шесть цифр', () => {
    expect(isCode('123456')).toBe(true);
    expect(isCode(' 123456 ')).toBe(true);
    expect(isCode('12345')).toBe(false);
    expect(isCode('1234567')).toBe(false);
    expect(isCode('12345a')).toBe(false);
  });
});
