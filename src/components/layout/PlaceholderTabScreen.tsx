import React from 'react';
import { BottomNavTab } from '../../types/navigation';
import {
  PixelBuildNavIcon,
  PixelChatNavIcon,
} from '../pixel/PixelIcons';

interface PlaceholderTabScreenProps {
  tab: Extract<BottomNavTab, 'chat' | 'build'>;
}

const TAB_COPY: Record<
  Extract<BottomNavTab, 'chat' | 'build'>,
  {
    title: string;
    description: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  chat: {
    title: 'CHAT',
    description: 'Family voice and text messages will appear here.',
    Icon: PixelChatNavIcon,
  },
  build: {
    title: 'BUILD',
    description: 'Shared house layout and room builder tools will appear here.',
    Icon: PixelBuildNavIcon,
  },
};

export const PlaceholderTabScreen: React.FC<PlaceholderTabScreenProps> = ({ tab }) => {
  const { title, description, Icon } = TAB_COPY[tab];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex items-center justify-center">
      <section className="w-full max-w-md bg-[#f6f2e8] pixel-box p-6 flex flex-col items-center text-center gap-4">
        <div className="w-14 h-14 bg-[#d4deb3] border-2 border-[#1d1b18] flex items-center justify-center">
          <Icon className="w-7 h-7 text-[#1e2819]" />
        </div>
        <h2 className="font-pixel-display text-sm text-[#1d1b18]">
          {title}
        </h2>
        <p className="font-pixel-body text-2xl leading-tight text-[#575045]">
          {description}
        </p>
      </section>
    </div>
  );
};
