import React from 'react';
import { Check, Globe } from 'lucide-react';
import { translateKey, useI18n } from '../../i18n/I18nContext';
import { SarvamLanguageCode } from '../../types/family';

interface LanguageSelectScreenProps {
  onTryDemo?: () => Promise<string | null> | void;
}

export const LanguageSelectScreen: React.FC<LanguageSelectScreenProps> = ({
  onTryDemo,
}) => {
  const { language, languages, setLanguage } = useI18n();
  const [draft, setDraft] = React.useState<SarvamLanguageCode>(language);
  const [demoPending, setDemoPending] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSelect = (code: SarvamLanguageCode) => {
    setDraft(code);
    setErrorMsg(null);
    document.documentElement.lang = code;
  };

  const handleContinue = () => {
    if (demoPending) return;
    setLanguage(draft, true);
  };

  const handleTryDemo = async () => {
    if (demoPending) return;
    setErrorMsg(null);
    setLanguage(draft, false);
    if (!onTryDemo) {
      setLanguage(draft, true);
      return;
    }
    setDemoPending(true);
    try {
      const err = await onTryDemo();
      if (typeof err === 'string' && err) {
        setErrorMsg(err);
      } else {
        setLanguage(draft, true);
      }
    } catch {
      setErrorMsg(translateKey(draft, 'auth.err.demoFailed'));
    } finally {
      setDemoPending(false);
    }
  };

  return (
    <div className="w-full h-[var(--app-vvh,100dvh)] bg-[#eae4d3] flex flex-col items-center p-3 sm:p-4 pb-[max(16px,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain">
      <div className="w-full max-w-[420px] bg-[#f6f2e8] pixel-box p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4 my-auto shrink-0">
        <div className="border-b-2 border-[#1d1b18] pb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-pixel-display text-sm text-[#1d1b18] uppercase">
              AANGAN
            </h1>
            <p className="font-pixel-body text-xl text-[#575045] leading-tight mt-1">
              {translateKey(draft, 'lang.title')}
            </p>
          </div>
          <div className="w-10 h-10 bg-[#d4deb3] border-2 border-[#1d1b18] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5 text-[#1e2819]" />
          </div>
        </div>

        <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={translateKey(draft, 'lang.title')}>
          {languages.map((option) => {
            const active = draft === option.code;
            return (
              <button
                key={option.code}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={demoPending}
                onClick={() => handleSelect(option.code)}
                className={`w-full min-h-[52px] px-4 py-2.5 border-2 border-[#1d1b18] flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-60 ${
                  active ? 'pixel-btn-primary' : 'pixel-btn-surface'
                }`}
              >
                <span className="font-pixel-body text-2xl leading-tight font-semibold">
                  {option.nativeLabel}
                </span>
                {active ? <Check className="w-4 h-4 shrink-0" /> : null}
              </button>
            );
          })}
        </div>

        <p className="font-pixel-body text-xl text-[#575045] leading-snug bg-[#eae4d3] border-2 border-[#d5cdba] p-3">
          {translateKey(draft, 'lang.intro')}
        </p>

        {errorMsg ? (
          <div
            role="alert"
            className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl leading-snug text-[#701c11]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={demoPending}
            onClick={handleContinue}
            className="pixel-btn-primary w-full min-h-[46px] px-4 py-2 font-pixel-display text-[11px] leading-tight cursor-pointer disabled:opacity-60"
          >
            {translateKey(draft, 'common.continue')}
          </button>

          {onTryDemo ? (
            <button
              type="button"
              disabled={demoPending}
              onClick={() => {
                void handleTryDemo();
              }}
              className="pixel-btn-surface w-full min-h-[44px] px-4 py-2 font-pixel-display text-[10px] leading-tight cursor-pointer disabled:opacity-60"
            >
              {demoPending
                ? translateKey(draft, 'common.entering')
                : translateKey(draft, 'common.tryDemo')}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
