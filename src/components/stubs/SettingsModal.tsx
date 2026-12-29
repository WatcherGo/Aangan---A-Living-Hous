import React, { useEffect, useState } from 'react';
import { Check, Copy, LogIn, LogOut } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { PixelCloseIcon } from '../pixel/PixelIcons';

export interface HouseAccountInfo {
  name: string;
  inviteCode: string;
  role: 'owner' | 'member';
  username: string | null;
  claimedMemberName?: string | null;
  isDemo?: boolean;
  demoSarvamCalls?: number;
}

interface SettingsModalProps {
  isOpen: boolean;
  mode: 'demo' | 'account';
  hasConvex: boolean;
  houseInfo?: HouseAccountInfo | null;
  onSignOut?: () => Promise<void> | void;
  onExitDemo?: () => void;
  onReplayTour?: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  mode,
  hasConvex,
  houseInfo,
  onSignOut,
  onExitDemo,
  onReplayTour,
  onClose,
}) => {
  const { language, languages, setLanguage, t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    setSignOutError(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyInvite = async () => {
    if (!houseInfo?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(houseInfo.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable; code remains visible on screen
    }
  };

  const handleSignOutClick = async () => {
    if (!onSignOut || signingOut) return;
    setSignOutError(null);
    setSigningOut(true);
    try {
      await onSignOut();
      onClose();
    } catch {
      setSignOutError(t('auth.err.signOutFailed'));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1b18]/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[390px] bg-[#f6f2e8] border-2 border-[#1d1b18] pixel-box p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#1d1b18] pb-3">
          <h2
            id="settings-modal-title"
            className="font-pixel-display text-xs text-[#1d1b18]"
          >
            SETTINGS
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="pixel-btn-surface min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer shrink-0"
          >
            <PixelCloseIcon className="w-4 h-4 text-[#1d1b18]" />
          </button>
        </div>

        {mode === 'account' && houseInfo ? (
          <div className="mt-4 bg-[#eae4d3] border-2 border-[#1d1b18] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-pixel-display text-[9px] text-[#575045]">
                {houseInfo.isDemo ? 'LIVE DEMO' : 'HOUSE'}
              </span>
              <span className="font-pixel-body text-xl text-[#1d1b18] truncate">
                {houseInfo.name}
              </span>
            </div>
            {houseInfo.claimedMemberName ? (
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel-display text-[9px] text-[#575045]">YOU</span>
                <span className="font-pixel-body text-xl text-[#1d1b18] truncate">
                  {houseInfo.claimedMemberName}
                </span>
              </div>
            ) : null}
            {houseInfo.isDemo ? (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#d5cdba]">
                <span className="font-pixel-display text-[9px] text-[#575045]">
                  VOICE CALLS
                </span>
                <span className="font-pixel-body text-xl text-[#1d1b18] tabular-nums">
                  {houseInfo.demoSarvamCalls ?? 0} / 25
                </span>
              </div>
            ) : (
              <>
                {houseInfo.username ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel-display text-[9px] text-[#575045]">ACCOUNT</span>
                    <span className="font-pixel-body text-xl text-[#1d1b18] truncate">
                      {houseInfo.username}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#d5cdba]">
                  <div>
                    <span className="font-pixel-display text-[9px] text-[#575045] block">
                      INVITE CODE
                    </span>
                    <span className="font-pixel-display text-xs tracking-widest text-[#1d1b18]">
                      {houseInfo.inviteCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="pixel-btn-surface min-h-[36px] px-2.5 flex items-center gap-1.5 font-pixel-display text-[8px] cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'COPIED' : 'COPY'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="mt-4 bg-[#eae4d3] border-2 border-[#1d1b18] p-3 text-center flex flex-col gap-1">
            <p className="font-pixel-display text-[9px] text-[#1d1b18]">
              DEMO MODE (LOCAL ONLY)
            </p>
            <p className="font-pixel-body text-lg text-[#575045] leading-tight">
              {hasConvex
                ? 'Demo data is separate from signed-in accounts.'
                : 'Running in local demo mode.'}
            </p>
          </div>
        )}

        <div className="mt-4 bg-[#eae4d3] border-2 border-[#1d1b18] p-3 flex flex-col gap-2">
          <span className="font-pixel-display text-[9px] text-[#575045] uppercase">
            {t('lang.settingsLabel')}
          </span>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t('lang.settingsLabel')}>
            {languages.map((option) => {
              const active = language === option.code;
              return (
                <button
                  key={option.code}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setLanguage(option.code, true)}
                  className={`min-h-[40px] px-2 py-1.5 border-2 border-[#1d1b18] font-pixel-body text-lg leading-tight font-semibold text-center cursor-pointer ${
                    active ? 'pixel-btn-primary' : 'pixel-btn-surface'
                  }`}
                >
                  {option.nativeLabel}
                </button>
              );
            })}
          </div>
          <p className="font-pixel-body text-lg text-[#575045] leading-snug">
            {t('lang.intro')}
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {onReplayTour ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayTour();
              }}
              className="pixel-btn-surface w-full min-h-[42px] font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
            >
              {t('tour.replay')}
            </button>
          ) : null}

          {signOutError ? (
            <div
              role="alert"
              className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-lg leading-snug text-[#701c11]"
            >
              {signOutError}
            </div>
          ) : null}

          {mode === 'account' && onSignOut ? (
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOutClick}
              className="pixel-btn-primary w-full min-h-[44px] font-pixel-display text-[10px] cursor-pointer flex items-center justify-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{signingOut ? 'SIGNING OUT...' : 'SIGN OUT'}</span>
            </button>
          ) : null}

          {mode === 'demo' && hasConvex && onExitDemo ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onExitDemo();
              }}
              className="pixel-btn-primary w-full min-h-[44px] font-pixel-display text-[10px] cursor-pointer flex items-center justify-center gap-2"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>SIGN IN / CREATE ACCOUNT</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            className="pixel-btn-surface w-full min-h-[44px] font-pixel-display text-xs cursor-pointer"
          >
            BACK
          </button>
        </div>
      </div>
    </div>
  );
};
