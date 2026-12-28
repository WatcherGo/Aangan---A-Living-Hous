import React from 'react';
import { Check, Globe } from 'lucide-react';
import { translateKey, useI18n } from '../../i18n/I18nContext';
import { SarvamLanguageCode } from '../../types/family';

export const LanguageSelectScreen: React.FC = () => {
  const { language, languages, setLanguage } = useI18n();
  const [draft, setDraft] = React.useState<SarvamLanguageCode>(language);

  const handleSelect = (code: SarvamLanguageCode) => {
    setDraft(code);
    document.documentElement.lang = code;
  };

  const handleContinue = () => {
    setLanguage(draft, true);
  };

  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-[420px] bg-[#f6f2e8] pixel-box p-5 flex flex-col gap-4 my-auto">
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
                onClick={() => handleSelect(option.code)}
                className={`w-full min-h-[52px] px-4 py-2.5 border-2 border-[#1d1b18] flex items-center justify-between gap-3 text-left cursor-pointer ${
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

        <button
          type="button"
          onClick={handleContinue}
          className="pixel-btn-primary w-full min-h-[46px] px-4 py-2 font-pixel-display text-[11px] leading-tight cursor-pointer"
        >
          {translateKey(draft, 'common.continue')}
        </button>
      </div>
    </div>
  );
};
