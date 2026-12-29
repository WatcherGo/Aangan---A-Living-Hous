import React, { useState } from 'react';
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from '@convex-dev/auth/methods/username-password/react';
import { ConvexError } from 'convex/values';
import { Eye, EyeOff, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { I18nKey, I18nVars, useI18n } from '../../i18n/I18nContext';

interface AuthScreenProps {
  onTryDemo: () => Promise<string | null> | void;
}

type AuthMode = 'signin' | 'signup';

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

function extractUserError(
  userError: { error: string; minimumLength?: number; maximumLength?: number; retryAfterMs?: number; cause?: unknown },
  t: (key: I18nKey, vars?: I18nVars) => string,
): string {
  let errObj = userError;
  if (errObj.error === 'OTHER_ERROR' && errObj.cause && typeof errObj.cause === 'object') {
    const data =
      errObj.cause instanceof ConvexError
        ? errObj.cause.data
        : 'data' in errObj.cause
          ? (errObj.cause as { data?: unknown }).data
          : null;
    if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') {
      errObj = data as typeof userError;
    }
  }

  switch (errObj.error) {
    case 'USERNAME_TOO_SHORT':
      return t('auth.err.enterEmail');
    case 'USERNAME_TOO_LONG':
      return t('auth.err.emailTooLong', { max: errObj.maximumLength ?? 100 });
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return t('auth.err.invalidEmail');
    case 'USERNAME_TAKEN':
      return t('auth.err.emailTaken');
    case 'USER_NOT_FOUND':
      return t('auth.err.userNotFound');
    case 'PASSWORD_TOO_SHORT':
      return t('auth.err.passwordTooShort', { min: errObj.minimumLength ?? 8 });
    case 'PASSWORD_TOO_LONG':
      return t('auth.err.passwordTooLong', { max: errObj.maximumLength ?? 100 });
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return t('auth.err.passwordWhitespace');
    case 'PASSWORD_TOO_COMMON':
      return t('auth.err.passwordCommon');
    case 'INVALID_CREDENTIALS':
      return t('auth.err.invalidCredentials');
    case 'RATE_LIMITED': {
      const secs = Math.max(1, Math.ceil((errObj.retryAfterMs ?? 5000) / 1000));
      return t('auth.err.rateLimited', { secs });
    }
    default:
      return t('auth.err.generic');
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onTryDemo }) => {
  const { t } = useI18n();
  const { signIn, pending: signInPending } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signUpPending } = useSignUpWithUsernamePassword(api.auth);

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoPending, setDemoPending] = useState(false);

  const pending = submitting || signInPending || signUpPending || demoPending;

  const handleTryDemoClick = async () => {
    if (pending) return;
    setErrorMsg(null);
    setDemoPending(true);
    try {
      const err = await onTryDemo();
      if (typeof err === 'string' && err) {
        setErrorMsg(err);
      }
    } catch {
      setErrorMsg(t('auth.err.demoFailed'));
    } finally {
      setDemoPending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setErrorMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMsg(t('auth.err.enterEmail'));
      return;
    }
    if ([...normalizedEmail.normalize('NFC')].length > 100) {
      setErrorMsg(t('auth.err.emailTooLong', { max: 100 }));
      return;
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorMsg(t('auth.err.invalidEmail'));
      return;
    }
    if (/^\s|\s$/u.test(password)) {
      setErrorMsg(t('auth.err.passwordWhitespace'));
      return;
    }
    const passwordLength = [...password].length;
    if (passwordLength < 8) {
      setErrorMsg(t('auth.err.passwordTooShort', { min: 8 }));
      return;
    }
    if (passwordLength > 100) {
      setErrorMsg(t('auth.err.passwordTooLong', { max: 100 }));
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'signup'
          ? await signUp({ username: normalizedEmail, password })
          : await signIn({ username: normalizedEmail, password });
      if (result.status !== 'complete') {
        setErrorMsg(extractUserError(result.userError, t));
      }
    } catch (err) {
      if (
        err instanceof ConvexError &&
        err.data &&
        typeof err.data === 'object' &&
        'error' in err.data &&
        typeof (err.data as { error?: unknown }).error === 'string'
      ) {
        setErrorMsg(
          extractUserError(
            err.data as Parameters<typeof extractUserError>[0],
            t,
          ),
        );
      } else {
        setErrorMsg(t('auth.err.generic'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onFocusCapture={(e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
          requestAnimationFrame(() => target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
        }
      }}
      className="w-full h-[var(--app-vvh,100dvh)] bg-[#eae4d3] flex flex-col items-center p-3 sm:p-4 pb-[max(16px,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain"
    >
      <div className="w-full max-w-[420px] bg-[#f6f2e8] pixel-box p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4 my-auto shrink-0">
        <div className="border-b-2 border-[#1d1b18] pb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-pixel-display text-sm text-[#1d1b18] uppercase">AANGAN</h1>
            <p className="font-pixel-body text-xl text-[#575045] leading-snug mt-1">
              {t('auth.subtitle')}
            </p>
          </div>
          <div className="w-10 h-10 bg-[#d4deb3] border-2 border-[#1d1b18] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-[#1e2819]" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setMode('signin');
              setErrorMsg(null);
            }}
            className={`min-h-[42px] px-2 py-2 font-pixel-display text-[10px] leading-tight text-center cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'signin' ? 'pixel-btn-primary' : 'pixel-btn-surface'
            }`}
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span>{t('auth.loginTab')}</span>
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
            }}
            className={`min-h-[42px] px-2 py-2 font-pixel-display text-[10px] leading-tight text-center cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'signup' ? 'pixel-btn-primary' : 'pixel-btn-surface'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span>{t('auth.signupTab')}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label htmlFor="auth-email" className="flex flex-col gap-1">
            <span className="font-pixel-display text-[9px] text-[#1d1b18]">
              {t('auth.emailLabel')}
            </span>
            <input
              id="auth-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              maxLength={100}
              disabled={pending}
              placeholder={t('auth.emailPlaceholder')}
              className="w-full min-h-[42px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356]"
              required
            />
          </label>

          <div className="flex flex-col gap-1">
            <label htmlFor="auth-password" className="font-pixel-display text-[9px] text-[#1d1b18]">
              {t('auth.passwordLabel')}
            </label>
            <div className="relative">
              <input
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={8}
                maxLength={100}
                disabled={pending}
                placeholder={t('auth.passwordPlaceholder')}
                className="w-full min-h-[42px] bg-[#ffffff] border-2 border-[#1d1b18] pl-3 pr-12 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356]"
                required
              />
              <button
                type="button"
                disabled={pending}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 w-11 flex items-center justify-center border-l-2 border-[#1d1b18] bg-[#eae4d3] hover:bg-[#d5cdba] text-[#1d1b18] cursor-pointer disabled:opacity-60"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="font-pixel-body text-base sm:text-lg leading-snug text-[#575045]">
              {t('auth.passwordRules')}
            </p>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl leading-snug text-[#701c11]"
            >
              {errorMsg}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="pixel-btn-primary w-full min-h-[46px] px-3 py-2 font-pixel-display text-[11px] leading-tight cursor-pointer mt-1"
          >
            {pending
              ? t('auth.pleaseWait')
              : mode === 'signup'
                ? t('auth.createAccount')
                : t('auth.signIn')}
          </button>
        </form>

        <div className="border-t-2 border-[#d5cdba] pt-3 flex flex-col gap-2">
          <p className="font-pixel-body text-lg text-[#575045] text-center leading-snug">
            {t('auth.demoNote')}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={handleTryDemoClick}
            className="pixel-btn-surface w-full min-h-[42px] px-3 py-2 font-pixel-display text-[10px] leading-tight cursor-pointer disabled:opacity-60"
          >
            {demoPending ? t('common.entering') : t('common.tryDemo')}
          </button>
        </div>
      </div>
    </div>
  );
};
