import React, { useState } from 'react';
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from '@convex-dev/auth/methods/username-password/react';
import { ConvexError } from 'convex/values';
import { KeyRound, LogIn, UserPlus } from 'lucide-react';
import { api } from '../../../convex/_generated/api';

interface AuthScreenProps {
  onTryDemo: () => void;
}

type AuthMode = 'signin' | 'signup';

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

function extractUserError(
  userError: { error: string; minimumLength?: number; maximumLength?: number; retryAfterMs?: number; cause?: unknown },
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
      return 'Enter your email address.';
    case 'USERNAME_TOO_LONG':
      return `Email must be ${errObj.maximumLength ?? 100} characters or less.`;
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return 'Enter a valid email address.';
    case 'USERNAME_TAKEN':
      return 'An account with that email already exists.';
    case 'USER_NOT_FOUND':
      return 'No account found with that email.';
    case 'PASSWORD_TOO_SHORT':
      return `Password must be at least ${errObj.minimumLength ?? 8} characters.`;
    case 'PASSWORD_TOO_LONG':
      return `Password must be ${errObj.maximumLength ?? 100} characters or less.`;
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return 'Password cannot start or end with spaces.';
    case 'PASSWORD_TOO_COMMON':
      return 'Choose a less common password (min 8 characters).';
    case 'INVALID_CREDENTIALS':
      return 'Incorrect email or password.';
    case 'RATE_LIMITED': {
      const secs = Math.max(1, Math.ceil((errObj.retryAfterMs ?? 5000) / 1000));
      return `Too many attempts. Try again in ${secs}s.`;
    }
    default:
      return 'Could not sign in. Please try again.';
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onTryDemo }) => {
  const { signIn, pending: signInPending } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signUpPending } = useSignUpWithUsernamePassword(api.auth);

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pending = signInPending || signUpPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMsg('Enter your email address.');
      return;
    }
    if ([...normalizedEmail.normalize('NFC')].length > 100) {
      setErrorMsg('Email must be 100 characters or less.');
      return;
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    if ([...password].length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }

    if (mode === 'signup') {
      const result = await signUp({ username: normalizedEmail, password });
      if (result.status !== 'complete') {
        setErrorMsg(extractUserError(result.userError));
      }
      return;
    }

    const result = await signIn({ username: normalizedEmail, password });
    if (result.status !== 'complete') {
      setErrorMsg(extractUserError(result.userError));
    }
  };

  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-[420px] bg-[#f6f2e8] pixel-box p-5 flex flex-col gap-4 my-auto">
        <div className="border-b-2 border-[#1d1b18] pb-3 flex items-center justify-between gap-2">
          <div>
            <h1 className="font-pixel-display text-sm text-[#1d1b18]">AANGAN</h1>
            <p className="font-pixel-body text-xl text-[#575045] leading-none mt-1">
              Sign in to enter your family house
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
            className={`min-h-[40px] font-pixel-display text-[10px] cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'signin' ? 'pixel-btn-primary' : 'pixel-btn-surface'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>LOG IN</span>
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] font-pixel-display text-[10px] cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'signup' ? 'pixel-btn-primary' : 'pixel-btn-surface'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>SIGN UP</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label htmlFor="auth-email" className="flex flex-col gap-1">
            <span className="font-pixel-display text-[9px] text-[#1d1b18]">EMAIL</span>
            <input
              id="auth-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              maxLength={100}
              disabled={pending}
              placeholder="e.g. you@example.com"
              className="w-full min-h-[42px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356]"
              required
            />
          </label>

          <label htmlFor="auth-password" className="flex flex-col gap-1">
            <span className="font-pixel-display text-[9px] text-[#1d1b18]">
              PASSWORD (MIN 8)
            </span>
            <input
              id="auth-password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={8}
              maxLength={100}
              disabled={pending}
              placeholder="At least 8 characters"
              className="w-full min-h-[42px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356]"
              required
            />
          </label>

          {errorMsg ? (
            <div
              role="alert"
              className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl text-[#701c11]"
            >
              {errorMsg}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="pixel-btn-primary w-full min-h-[46px] font-pixel-display text-[11px] cursor-pointer mt-1"
          >
            {pending
              ? 'PLEASE WAIT...'
              : mode === 'signup'
                ? 'CREATE ACCOUNT'
                : 'SIGN IN'}
          </button>
        </form>

        <div className="border-t-2 border-[#d5cdba] pt-3 flex flex-col gap-2">
          <p className="font-pixel-body text-lg text-[#575045] text-center leading-tight">
            Want to look around offline first? Demo uses separate local data.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={onTryDemo}
            className="pixel-btn-surface w-full min-h-[42px] font-pixel-display text-[10px] cursor-pointer"
          >
            TRY DEMO
          </button>
        </div>
      </div>
    </div>
  );
};
