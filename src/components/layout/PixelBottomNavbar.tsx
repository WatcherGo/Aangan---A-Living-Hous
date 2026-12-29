import React from 'react';
import { I18nKey, useI18n } from '../../i18n/I18nContext';
import { BottomNavTab } from '../../types/navigation';
import {
  PixelChatNavIcon,
  PixelFamilyNavIcon,
  PixelHomeNavIcon,
  PixelMicIcon,
  PixelPosterIcon,
} from '../pixel/PixelIcons';

interface PixelBottomNavbarProps {
  activeTab: BottomNavTab;
  onSelectTab: (tab: BottomNavTab) => void;
  talkOpen?: boolean;
  talkDisabled?: boolean;
  onOpenTalk?: () => void;
}

const LEFT_NAV_ITEMS: {
  id: BottomNavTab;
  labelKey: I18nKey;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'home', labelKey: 'nav.home', Icon: PixelHomeNavIcon },
  { id: 'chat', labelKey: 'nav.chat', Icon: PixelChatNavIcon },
];

const RIGHT_NAV_ITEMS: {
  id: BottomNavTab;
  labelKey: I18nKey;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'build', labelKey: 'nav.build', Icon: PixelPosterIcon },
  { id: 'family', labelKey: 'nav.family', Icon: PixelFamilyNavIcon },
];

export const PixelBottomNavbar: React.FC<PixelBottomNavbarProps> = ({
  activeTab,
  onSelectTab,
  talkOpen = false,
  talkDisabled = false,
  onOpenTalk,
}) => {
  const { t } = useI18n();

  const renderTab = ({
    id,
    labelKey,
    Icon,
  }: {
    id: BottomNavTab;
    labelKey: I18nKey;
    Icon: React.FC<{ className?: string }>;
  }) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        data-tour-id={id}
        onClick={() => onSelectTab(id)}
        aria-current={isActive ? 'page' : undefined}
        className={`min-w-0 h-full px-0.5 py-1 flex flex-col items-center justify-center gap-0.5 overflow-hidden cursor-pointer select-none transition-none border-t-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] ${
          isActive
            ? 'bg-[#1d1b18] text-[#f6f2e8] border-[#b93524]'
            : 'bg-[#f6f2e8] text-[#575045] border-transparent hover:bg-white hover:text-[#1d1b18]'
        }`}
      >
        <Icon className="w-5 h-5 shrink-0" />
        <span className="block w-full truncate whitespace-nowrap font-pixel-display text-[8px] sm:text-[9px] tracking-normal sm:tracking-wide leading-tight text-center">
          {t(labelKey)}
        </span>
      </button>
    );
  };

  return (
    <nav
      data-bottom-nav="true"
      aria-label={t('nav.aria')}
      className="fixed bottom-0 inset-x-0 z-40 bg-[#f6f2e8] border-t-2 border-[#1d1b18] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 gap-[2px] w-full bg-[#1d1b18] h-[56px]">
        {LEFT_NAV_ITEMS.map(renderTab)}

        <button
          type="button"
          data-tour-id="talk"
          onClick={onOpenTalk}
          disabled={talkDisabled || !onOpenTalk}
          aria-haspopup="dialog"
          aria-expanded={talkOpen}
          aria-label={t('nav.talk')}
          className={`min-w-0 h-full px-0.5 py-1 flex flex-col items-center justify-center gap-0.5 overflow-hidden cursor-pointer select-none transition-none border-t-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] disabled:opacity-55 disabled:cursor-not-allowed ${
            talkOpen
              ? 'bg-[#1d1b18] text-[#f4b41b] border-[#f4b41b]'
              : 'bg-[#f4b41b] text-[#1d1b18] border-[#f4b41b] hover:bg-[#e5a610] active:bg-[#d4970c]'
          }`}
        >
          <PixelMicIcon className="w-5 h-5 shrink-0" />
          <span className="block w-full truncate whitespace-nowrap font-pixel-display text-[8px] sm:text-[9px] tracking-normal sm:tracking-wide leading-tight text-center">
            {t('nav.talk')}
          </span>
        </button>

        {RIGHT_NAV_ITEMS.map(renderTab)}
      </div>
    </nav>
  );
};
