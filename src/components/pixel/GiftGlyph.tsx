import React from 'react';
import { GiftType } from '../../types/chat';
import {
  PixelDiyaIcon,
  PixelFlowerIcon,
  PixelHeartIcon,
  PixelSweetsIcon,
} from './PixelIcons';

const GIFT_COLOR_CLASSES: Record<GiftType, string> = {
  flower: 'text-[#d9534f]',
  sweets: 'text-[#c97b2a]',
  diya: 'text-[#b45309]',
  heart: 'text-[#b93524]',
};

interface GiftGlyphProps {
  giftType: GiftType;
  className?: string;
}

export const GiftGlyph: React.FC<GiftGlyphProps> = ({
  giftType,
  className = 'w-4 h-4',
}) => {
  const colorClass = GIFT_COLOR_CLASSES[giftType];
  switch (giftType) {
    case 'flower':
      return <PixelFlowerIcon className={`${className} ${colorClass} shrink-0`} />;
    case 'sweets':
      return <PixelSweetsIcon className={`${className} ${colorClass} shrink-0`} />;
    case 'diya':
      return <PixelDiyaIcon className={`${className} ${colorClass} shrink-0`} />;
    case 'heart':
      return <PixelHeartIcon className={`${className} ${colorClass} shrink-0`} />;
  }
};
