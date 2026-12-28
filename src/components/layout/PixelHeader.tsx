import React from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { PixelBackIcon, PixelGearIcon } from '../pixel/PixelIcons';

interface PixelHeaderProps {
  title: string;
  onBack?: () => void;
  onOpenSettings?: () => void;
}

export const PixelHeader: React.FC<PixelHeaderProps> = ({
  title,
  onBack,
  onOpenSettings,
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
