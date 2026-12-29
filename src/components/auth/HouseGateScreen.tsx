import React, { useState } from 'react';
import { useMutation } from 'convex/react';
import { ConvexError } from 'convex/values';
import { Check, LogOut } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { useI18n } from '../../i18n/I18nContext';
import { PixelHomeNavIcon, PixelKeyIcon } from '../pixel/PixelIcons';

interface HouseGateScreenProps {
  onSignOut: () => Promise<void> | void;
  onTryDemo: () => Promise<string | null> | void;
}

type HouseChoice = 'create' | 'join';
type HouseStep = 'pick' | 'form';

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ConvexError && typeof err.data === 'string') {
    return err.data;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

export const HouseGateScreen: React.FC<HouseGateScreenProps> = ({
  onSignOut,
  onTryDemo,
}) => {
  const { t } = useI18n();
  const createHouse = useMutation(api.houses.createHouse);
  const joinHouse = useMutation(api.houses.joinHouse);

  const [selected, setSelected] = useState<HouseChoice | null>(null);
  const [step, setStep] = useState<HouseStep>('pick');
  const [houseName, setHouseName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = houseName.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setErrorMsg(t('house.err.nameLength'));
      return;
    }
    setBusy(true);
    try {
      await createHouse({ name: trimmed });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, t('house.err.createFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const code = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4 || code.length > 12) {
      setErrorMsg(t('house.err.invalidCode'));
      return;
    }
    setBusy(true);
    try {
      await joinHouse({ inviteCode: code });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, t('house.err.joinFailed')));
    } finally {
      setBusy(false);
    }
  };

  const handleNext = () => {
    if (!selected || busy) return;
    setErrorMsg(null);
    setStep('form');
  };

  const handleBack = () => {
    if (busy) return;
    setErrorMsg(null);
    setStep('pick');
  };

  const options: {
    id: HouseChoice;
    title: string;
    description: string;
    icon: React.ReactNode;
    iconBg: string;
  }[] = [
    {
      id: 'create',
      title: t('house.createTab'),
      description: t('house.createDesc'),
      icon: <PixelHomeNavIcon className="w-7 h-7 text-[#1d1b18]" />,
      iconBg: 'bg-[#d4deb3]',
    },
    {
      id: 'join',
      title: t('house.joinTab'),
      description: t('house.joinDesc'),
      icon: <PixelKeyIcon className="w-7 h-7 text-[#1d1b18]" />,
      iconBg: 'bg-[#f4d78b]',
    },
  ];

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
      <div className="w-full max-w-[440px] bg-[#f6f2e8] pixel-box p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4 my-auto shrink-0">
        <div className="border-b-2 border-[#1d1b18] pb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-pixel-display text-xs text-[#1d1b18]">{t('house.title')}</h1>
            <p className="font-pixel-body text-xl text-[#575045] leading-snug mt-1">
              {t('house.subtitle')}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setErrorMsg(null);
              setBusy(true);
              try {
                await onSignOut();
              } catch {
                setErrorMsg(t('auth.err.signOutFailed'));
              } finally {
                setBusy(false);
              }
            }}
            aria-label={t('common.signOut')}
            className="pixel-btn-surface min-h-[38px] px-2.5 py-1.5 flex items-center gap-1.5 font-pixel-display text-[8px] leading-tight cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>{t('common.signOut')}</span>
          </button>
        </div>

        {step === 'pick' ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={t('house.title')}>
              {options.map((option) => {
                const active = selected === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={busy}
                    onClick={() => {
                      setSelected(option.id);
                      setErrorMsg(null);
                    }}
                    className={`w-full min-h-[88px] px-4 py-3.5 border-2 flex items-center gap-3.5 text-left cursor-pointer transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
                      active
                        ? 'bg-[#1d1b18] text-[#f6f2e8] border-[#1d1b18] shadow-[3px_3px_0px_0px_#b93524]'
                        : 'pixel-btn-surface text-[#1d1b18]'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 border-2 flex items-center justify-center shrink-0 ${option.iconBg} ${
                        active ? 'border-[#f6f2e8]' : 'border-[#1d1b18]'
                      }`}
                    >
                      {option.icon}
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                      <span className="font-pixel-display text-[10px] sm:text-[11px] leading-tight">
                        {option.title}
                      </span>
                      <span
                        className={`font-pixel-body text-lg leading-snug ${
                          active ? 'text-[#d5cdba]' : 'text-[#575045]'
                        }`}
                      >
                        {option.description}
                      </span>
                    </div>
                    <div
                      className={`w-6 h-6 border-2 flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#b93524] border-[#f6f2e8] text-[#f6f2e8]'
                          : 'bg-white border-[#1d1b18]'
                      }`}
                      aria-hidden="true"
                    >
                      {active ? <Check className="w-3.5 h-3.5" /> : null}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!selected || busy}
              onClick={handleNext}
              className="pixel-btn-primary w-full min-h-[46px] px-3 py-2 font-pixel-display text-[11px] leading-tight cursor-pointer mt-1"
            >
              {t('common.next')}
            </button>
          </div>
        ) : selected === 'create' ? (
          <form onSubmit={handleCreate} className="flex flex-col gap-3">
            <label htmlFor="house-name" className="flex flex-col gap-1">
              <span className="font-pixel-display text-[9px] text-[#1d1b18]">
                {t('house.nameLabel')}
              </span>
              <input
                id="house-name"
                type="text"
                value={houseName}
                onChange={(e) => setHouseName(e.target.value)}
                maxLength={40}
                disabled={busy}
                autoFocus
                placeholder={t('house.namePlaceholder')}
                className="w-full min-h-[44px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356]"
                required
              />
            </label>

            {errorMsg ? (
              <div
                role="alert"
                className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl leading-snug text-[#701c11]"
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleBack}
                className="pixel-btn-surface min-h-[46px] px-4 py-2 font-pixel-display text-[10px] leading-tight cursor-pointer"
              >
                {t('common.back')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="pixel-btn-primary flex-1 min-h-[46px] px-3 py-2 font-pixel-display text-[10px] sm:text-[11px] leading-tight cursor-pointer"
              >
                {busy ? t('house.creating') : t('house.createTab')}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="flex flex-col gap-3">
            <label htmlFor="house-invite-code" className="flex flex-col gap-1">
              <span className="font-pixel-display text-[9px] text-[#1d1b18]">
                {t('house.inviteLabel')}
              </span>
              <input
                id="house-invite-code"
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                maxLength={12}
                disabled={busy}
                autoFocus
                placeholder={t('house.invitePlaceholder')}
                className="w-full min-h-[44px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-display text-sm tracking-widest text-[#1d1b18] placeholder:text-[#6b6356] placeholder:font-pixel-body placeholder:tracking-normal placeholder:text-xl"
                required
              />
            </label>

            {errorMsg ? (
              <div
                role="alert"
                className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl leading-snug text-[#701c11]"
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleBack}
                className="pixel-btn-surface min-h-[46px] px-4 py-2 font-pixel-display text-[10px] leading-tight cursor-pointer"
              >
                {t('common.back')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="pixel-btn-primary flex-1 min-h-[46px] px-3 py-2 font-pixel-display text-[10px] sm:text-[11px] leading-tight cursor-pointer"
              >
                {busy ? t('house.joining') : t('house.joinButton')}
              </button>
            </div>
          </form>
        )}

        <div className="border-t-2 border-[#d5cdba] pt-3 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setErrorMsg(null);
              const err = await onTryDemo();
              if (err) setErrorMsg(err);
            }}
            className="pixel-btn-surface w-full min-h-[40px] px-3 py-2 font-pixel-display text-[10px] leading-tight cursor-pointer disabled:opacity-60"
          >
            {t('common.tryDemoInstead')}
          </button>
        </div>
      </div>
    </div>
  );
};
