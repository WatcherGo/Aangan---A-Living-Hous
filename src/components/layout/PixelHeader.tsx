import React from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { PixelBackIcon, PixelGearIcon, PixelMicIcon } from '../pixel/PixelIcons';

interface PixelHeaderProps {
  title: string;
  onBack?: () => void;
  onOpenSettings?: () => void;
  onOpenAskAangan?: () => void;
}

export const PixelHeader: React.FC<PixelHeaderProps> = ({
  title,
  onBack,
  onOpenSettings,
  onOpenAskAangan,
}) => {
  const { t } = useI18n();

  return (
    <header className="w-full min-h-14 shrink-0 flex items-center justify-between gap-2 bg-[#f6f2e8] border-b-2 border-[#1d1b18] px-3 py-1.5">
      <div className="flex items-center gap-2 min-w-0">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={t('header.goBack')}
            className="pixel-btn-surface min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] shrink-0"
          >
            <PixelBackIcon className="w-4 h-4 text-[#1d1b18]" />
          </button>
        ) : null}
        <h1 className="font-pixel-display text-sm sm:text-base tracking-wider text-[#1d1b18] truncate leading-tight">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onOpenAskAangan ? (
          <button
            type="button"
            onClick={onOpenAskAangan}
            aria-label={t('header.askAangan')}
            className="pixel-btn-primary min-h-[40px] px-2.5 flex items-center gap-1.5 font-pixel-display text-[9px] leading-tight text-[#1d1b18] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] shrink-0"
          >
            <PixelMicIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t('header.askAangan')}</span>
          </button>
        ) : null}

        {onOpenSettings ? (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t('header.openSettings')}
            className="pixel-btn-surface min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] shrink-0"
          >
            <PixelGearIcon className="w-5 h-5 text-[#1d1b18]" />
          </button>
        ) : null}
      </div>
    </header>
  );
};
