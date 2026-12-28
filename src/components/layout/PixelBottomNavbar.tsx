import React from 'react';
import { I18nKey, useI18n } from '../../i18n/I18nContext';
import { BottomNavTab } from '../../types/navigation';
import {
  PixelBuildNavIcon,
  PixelChatNavIcon,
  PixelFamilyNavIcon,
  PixelHomeNavIcon,
} from '../pixel/PixelIcons';

interface PixelBottomNavbarProps {
  activeTab: BottomNavTab;
  onSelectTab: (tab: BottomNavTab) => void;
}

const NAV_ITEMS: {
  id: BottomNavTab;
  labelKey: I18nKey;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'home', labelKey: 'nav.home', Icon: PixelHomeNavIcon },
  { id: 'chat', labelKey: 'nav.chat', Icon: PixelChatNavIcon },
  { id: 'build', labelKey: 'nav.build', Icon: PixelBuildNavIcon },
  { id: 'family', labelKey: 'nav.family', Icon: PixelFamilyNavIcon },
];

export const PixelBottomNavbar: React.FC<PixelBottomNavbarProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const { t } = useI18n();

  return (
    <nav
      aria-label={t('nav.aria')}
      className="fixed bottom-0 inset-x-0 z-40 bg-[#f6f2e8] border-t-2 border-[#1d1b18] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4 gap-[2px] w-full bg-[#1d1b18] min-h-[56px]">
        {NAV_ITEMS.map(({ id, labelKey, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[54px] h-full px-1 py-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer select-none transition-none border-t-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] ${
                isActive
                  ? 'bg-[#1d1b18] text-[#f6f2e8] border-[#b93524]'
                  : 'bg-[#f6f2e8] text-[#575045] border-transparent hover:bg-white hover:text-[#1d1b18]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="font-pixel-display text-[8px] sm:text-[9px] tracking-wide leading-tight text-center max-w-full break-words">
                {t(labelKey)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
