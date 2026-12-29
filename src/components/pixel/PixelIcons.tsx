import React from 'react';

interface IconProps {
  className?: string;
}

export const PixelGearIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="5" y="1" width="2" height="2" />
    <rect x="5" y="9" width="2" height="2" />
    <rect x="1" y="5" width="2" height="2" />
    <rect x="9" y="5" width="2" height="2" />
    <rect x="2" y="2" width="2" height="2" />
    <rect x="8" y="2" width="2" height="2" />
    <rect x="2" y="8" width="2" height="2" />
    <rect x="8" y="8" width="2" height="2" />
    <rect x="3" y="3" width="6" height="2" />
    <rect x="3" y="7" width="6" height="2" />
    <rect x="3" y="5" width="2" height="2" />
    <rect x="7" y="5" width="2" height="2" />
  </svg>
);

export const PixelLockIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="4" y="1" width="4" height="1" />
    <rect x="3" y="2" width="1" height="3" />
    <rect x="8" y="2" width="1" height="3" />
    <rect x="2" y="5" width="8" height="6" />
    <rect x="5" y="7" width="2" height="2" fill="#f6f2e8" />
  </svg>
);

export const PixelCloseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="2" height="2" />
    <rect x="8" y="2" width="2" height="2" />
    <rect x="4" y="4" width="4" height="4" />
    <rect x="2" y="8" width="2" height="2" />
    <rect x="8" y="8" width="2" height="2" />
  </svg>
);

export const PixelBackIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="5" y="2" width="2" height="2" />
    <rect x="3" y="4" width="2" height="2" />
    <rect x="1" y="5" width="10" height="2" />
    <rect x="3" y="6" width="2" height="2" />
    <rect x="5" y="8" width="2" height="2" />
  </svg>
);

export const PixelCameraIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="4" y="2" width="4" height="1" />
    <rect x="1" y="3" width="10" height="7" />
    <rect x="4" y="5" width="4" height="3" fill="#f6f2e8" />
    <rect x="5" y="6" width="2" height="1" fill="currentColor" />
  </svg>
);

export const PixelVideoIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="1" y="3" width="7" height="6" />
    <rect x="8" y="5" width="1" height="2" />
    <rect x="9" y="4" width="2" height="4" />
  </svg>
);

export const PixelTrashIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="4" y="1" width="4" height="1" />
    <rect x="2" y="2" width="8" height="2" />
    <rect x="3" y="4" width="6" height="7" />
    <rect x="4" y="5" width="1" height="4" fill="#f6f2e8" />
    <rect x="7" y="5" width="1" height="4" fill="#f6f2e8" />
  </svg>
);

export const PixelSlidersIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="1" y="2" width="10" height="2" />
    <rect x="3" y="1" width="2" height="4" />
    <rect x="1" y="5" width="10" height="2" />
    <rect x="7" y="4" width="2" height="4" />
    <rect x="1" y="8" width="10" height="2" />
    <rect x="4" y="7" width="2" height="4" />
  </svg>
);

export const PixelSpeakerOnIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="1" y="4" width="2" height="4" />
    <rect x="3" y="3" width="2" height="6" />
    <rect x="5" y="2" width="1" height="8" />
    <rect x="7" y="4" width="1" height="4" />
    <rect x="9" y="3" width="1" height="6" />
  </svg>
);

export const PixelSpeakerOffIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="1" y="4" width="2" height="4" />
    <rect x="3" y="3" width="2" height="6" />
    <rect x="5" y="2" width="1" height="8" />
    <rect x="7" y="4" width="1" height="1" />
    <rect x="10" y="4" width="1" height="1" />
    <rect x="8" y="5" width="2" height="2" />
    <rect x="7" y="7" width="1" height="1" />
    <rect x="10" y="7" width="1" height="1" />
  </svg>
);

export const PixelResetViewIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="3" y="2" width="6" height="1" />
    <rect x="2" y="3" width="1" height="6" />
    <rect x="9" y="3" width="1" height="3" />
    <rect x="8" y="5" width="3" height="1" />
    <rect x="9" y="6" width="1" height="1" />
    <rect x="3" y="9" width="5" height="1" />
    <rect x="5" y="5" width="2" height="2" />
  </svg>
);

export const PixelFeedBoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Pixel bone */}
    <rect x="2" y="3" width="2" height="2" />
    <rect x="2" y="6" width="2" height="2" />
    <rect x="1" y="4" width="3" height="3" />
    <rect x="4" y="4" width="8" height="3" />
    <rect x="12" y="3" width="2" height="2" />
    <rect x="12" y="6" width="2" height="2" />
    <rect x="12" y="4" width="3" height="3" />
    {/* Bowl rim */}
    <rect x="3" y="10" width="10" height="1" />
    <rect x="2" y="11" width="12" height="3" />
    <rect x="4" y="14" width="8" height="1" />
  </svg>
);

export const PixelPlayBallIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="5" y="2" width="6" height="1" />
    <rect x="3" y="3" width="10" height="1" />
    <rect x="3" y="4" width="2" height="2" />
    <rect x="7" y="4" width="6" height="2" />
    <rect x="2" y="6" width="12" height="1" />
    <rect x="2" y="7" width="12" height="2" />
    <rect x="3" y="9" width="2" height="2" />
    <rect x="6" y="9" width="4" height="2" />
    <rect x="11" y="9" width="2" height="2" />
    <rect x="3" y="11" width="10" height="2" />
    <rect x="5" y="13" width="6" height="1" />
  </svg>
);

export const PixelPetSparkleIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Crisp 4-point sparkle top-right */}
    <rect x="12" y="1" width="1" height="5" />
    <rect x="10" y="3" width="5" height="1" />
    {/* Mini sparkle top-left */}
    <rect x="3" y="2" width="1" height="3" />
    <rect x="2" y="3" width="3" height="1" />
    {/* Pixel petting hand */}
    <rect x="5" y="6" width="2" height="4" />
    <rect x="7" y="5" width="2" height="5" />
    <rect x="9" y="6" width="2" height="4" />
    <rect x="3" y="8" width="2" height="3" />
    <rect x="4" y="10" width="8" height="4" />
    <rect x="5" y="14" width="6" height="1" />
  </svg>
);

export const PixelSleepMoonIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Pixel crescent moon */}
    <rect x="5" y="2" width="4" height="2" />
    <rect x="3" y="4" width="3" height="2" />
    <rect x="2" y="6" width="3" height="4" />
    <rect x="3" y="10" width="3" height="2" />
    <rect x="5" y="12" width="5" height="2" />
    <rect x="10" y="11" width="2" height="2" />
    {/* Tiny pixel Z */}
    <rect x="10" y="3" width="4" height="1" />
    <rect x="12" y="4" width="1" height="1" />
    <rect x="11" y="5" width="1" height="1" />
    <rect x="10" y="6" width="4" height="1" />
  </svg>
);

export const PixelWalkPawIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* 4 toe beans */}
    <rect x="2" y="5" width="2" height="3" />
    <rect x="5" y="3" width="2" height="3" />
    <rect x="9" y="3" width="2" height="3" />
    <rect x="12" y="5" width="2" height="3" />
    {/* Main paw pad */}
    <rect x="5" y="8" width="6" height="2" />
    <rect x="4" y="10" width="8" height="3" />
    <rect x="5" y="13" width="2" height="1" />
    <rect x="9" y="13" width="2" height="1" />
  </svg>
);

export const PixelBathDropIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Water droplet */}
    <rect x="7" y="2" width="2" height="2" />
    <rect x="6" y="4" width="4" height="2" />
    <rect x="5" y="6" width="6" height="2" />
    <rect x="4" y="8" width="8" height="4" />
    <rect x="5" y="12" width="6" height="2" />
    {/* Crisp bubble highlight top-right */}
    <rect x="12" y="3" width="2" height="2" />
    <rect x="11" y="6" width="1" height="1" />
  </svg>
);

/* --- DECOR Tab Icons (16x16 Monochrome Crisp Pixel SVG) --- */

export const PixelBedIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Headboard & footboard posts */}
    <rect x="1" y="4" width="2" height="9" />
    <rect x="13" y="6" width="2" height="7" />
    {/* Pillow & blanket */}
    <rect x="3" y="6" width="4" height="2" />
    <rect x="7" y="7" width="6" height="2" />
    {/* Mattress & frame */}
    <rect x="3" y="9" width="10" height="2" />
    <rect x="2" y="11" width="12" height="1" />
  </svg>
);

export const PixelRugIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Left & right fringe */}
    <rect x="1" y="4" width="1" height="1" />
    <rect x="1" y="7" width="1" height="2" />
    <rect x="1" y="11" width="1" height="1" />
    <rect x="14" y="4" width="1" height="1" />
    <rect x="14" y="7" width="1" height="2" />
    <rect x="14" y="11" width="1" height="1" />
    {/* Outer rug border & inner diamond */}
    <rect x="2" y="3" width="12" height="2" />
    <rect x="2" y="11" width="12" height="2" />
    <rect x="2" y="5" width="2" height="6" />
    <rect x="12" y="5" width="2" height="6" />
    <rect x="7" y="6" width="2" height="4" />
    <rect x="5" y="7" width="6" height="2" />
  </svg>
);

export const PixelLampIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Shade */}
    <rect x="5" y="2" width="6" height="2" />
    <rect x="4" y="4" width="8" height="2" />
    <rect x="3" y="6" width="10" height="2" />
    {/* Stem & base */}
    <rect x="7" y="8" width="2" height="4" />
    <rect x="4" y="12" width="8" height="2" />
    {/* Pull cord */}
    <rect x="11" y="8" width="1" height="2" />
  </svg>
);

export const PixelPlantIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Leaves */}
    <rect x="7" y="2" width="2" height="7" />
    <rect x="4" y="4" width="3" height="2" />
    <rect x="9" y="3" width="3" height="2" />
    <rect x="3" y="6" width="3" height="2" />
    <rect x="10" y="6" width="3" height="2" />
    {/* Pot rim & body */}
    <rect x="4" y="9" width="8" height="2" />
    <rect x="5" y="11" width="6" height="3" />
  </svg>
);

export const PixelPosterIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Hanging wire */}
    <rect x="7" y="1" width="2" height="1" />
    {/* Frame */}
    <rect x="2" y="2" width="12" height="2" />
    <rect x="2" y="12" width="12" height="2" />
    <rect x="2" y="4" width="2" height="8" />
    <rect x="12" y="4" width="2" height="8" />
    {/* Mountain & sun silhouette */}
    <rect x="9" y="5" width="2" height="2" />
    <rect x="5" y="9" width="2" height="2" />
    <rect x="7" y="8" width="2" height="3" />
    <rect x="9" y="9" width="2" height="2" />
  </svg>
);

export const PixelBowlIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Kibble mound */}
    <rect x="5" y="4" width="2" height="2" />
    <rect x="8" y="3" width="2" height="3" />
    <rect x="10" y="5" width="2" height="1" />
    {/* Wide dish */}
    <rect x="2" y="6" width="12" height="2" />
    <rect x="1" y="8" width="14" height="3" />
    <rect x="3" y="11" width="10" height="2" />
  </svg>
);

/* --- HOUSE Tab Icons (16x16 Monochrome Crisp Pixel SVG) --- */

export const PixelWallsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Staggered pixel bricks */}
    <rect x="2" y="3" width="5" height="2" />
    <rect x="8" y="3" width="6" height="2" />
    <rect x="2" y="6" width="2" height="2" />
    <rect x="5" y="6" width="6" height="2" />
    <rect x="12" y="6" width="2" height="2" />
    <rect x="2" y="9" width="5" height="2" />
    <rect x="8" y="9" width="6" height="2" />
    <rect x="2" y="12" width="12" height="1" />
  </svg>
);

export const PixelFloorIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Checkerboard floor tile pattern */}
    <rect x="2" y="2" width="3" height="3" />
    <rect x="8" y="2" width="3" height="3" />
    <rect x="5" y="5" width="3" height="3" />
    <rect x="11" y="5" width="3" height="3" />
    <rect x="2" y="8" width="3" height="3" />
    <rect x="8" y="8" width="3" height="3" />
    <rect x="5" y="11" width="3" height="3" />
    <rect x="11" y="11" width="3" height="3" />
  </svg>
);

export const PixelWindowIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Window frame & mullions */}
    <rect x="2" y="2" width="12" height="2" />
    <rect x="2" y="11" width="12" height="2" />
    <rect x="1" y="13" width="14" height="1" />
    <rect x="2" y="4" width="2" height="7" />
    <rect x="12" y="4" width="2" height="7" />
    <rect x="7" y="4" width="2" height="7" />
    <rect x="4" y="7" width="8" height="2" />
  </svg>
);

export const PixelTimeClockIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Crisp square clock outline */}
    <rect x="4" y="2" width="8" height="2" />
    <rect x="4" y="12" width="8" height="2" />
    <rect x="2" y="4" width="2" height="8" />
    <rect x="12" y="4" width="2" height="8" />
    {/* Clock hands */}
    <rect x="7" y="5" width="2" height="4" />
    <rect x="9" y="7" width="2" height="2" />
  </svg>
);

export const PixelThemeSparkIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Cozy house silhouette + pixel roof */}
    <rect x="7" y="2" width="2" height="1" />
    <rect x="5" y="3" width="6" height="2" />
    <rect x="3" y="5" width="10" height="2" />
    <rect x="2" y="7" width="12" height="1" />
    <rect x="4" y="8" width="3" height="6" />
    <rect x="9" y="8" width="3" height="6" />
    <rect x="7" y="8" width="2" height="2" />
  </svg>
);

export const PixelResetRoomIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="4" y="3" width="7" height="2" />
    <rect x="2" y="5" width="2" height="6" />
    <rect x="4" y="11" width="7" height="2" />
    <rect x="11" y="9" width="2" height="2" />
    {/* Arrow head */}
    <rect x="10" y="2" width="2" height="5" />
    <rect x="12" y="3" width="2" height="3" />
  </svg>
);

/* --- LOOK Tab Icons (16x16 Monochrome Crisp Pixel SVG) --- */

export const PixelCoatBrushIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Brush head */}
    <rect x="8" y="2" width="6" height="3" />
    <rect x="7" y="4" width="6" height="3" />
    {/* Ferrule & handle */}
    <rect x="5" y="7" width="4" height="2" />
    <rect x="3" y="9" width="3" height="3" />
    <rect x="2" y="12" width="2" height="2" />
  </svg>
);

export const PixelEarsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Twin dog ears + head top */}
    <rect x="2" y="3" width="3" height="7" />
    <rect x="5" y="4" width="1" height="4" />
    <rect x="11" y="3" width="3" height="7" />
    <rect x="10" y="4" width="1" height="4" />
    <rect x="5" y="8" width="6" height="5" />
    <rect x="6" y="10" width="1" height="1" fill="#f6f2e8" />
    <rect x="9" y="10" width="1" height="1" fill="#f6f2e8" />
  </svg>
);

export const PixelTailIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Curved wagging tail */}
    <rect x="9" y="2" width="4" height="3" />
    <rect x="7" y="4" width="3" height="3" />
    <rect x="5" y="7" width="3" height="3" />
    <rect x="3" y="9" width="4" height="4" />
    {/* Motion wag ticks */}
    <rect x="4" y="3" width="1" height="2" />
    <rect x="13" y="6" width="1" height="2" />
  </svg>
);

export const PixelCollarIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Collar band */}
    <rect x="2" y="4" width="12" height="2" />
    <rect x="2" y="6" width="2" height="3" />
    <rect x="12" y="6" width="2" height="3" />
    <rect x="3" y="8" width="10" height="2" />
    {/* Dangling tag/bell */}
    <rect x="7" y="10" width="2" height="1" />
    <rect x="6" y="11" width="4" height="3" />
  </svg>
);

export const PixelSizeScaleIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Up/down height arrows */}
    <rect x="7" y="1" width="2" height="14" />
    <rect x="5" y="3" width="6" height="1" />
    <rect x="6" y="2" width="4" height="1" />
    <rect x="5" y="12" width="6" height="1" />
    <rect x="6" y="13" width="4" height="1" />
    {/* Side ruler bars */}
    <rect x="2" y="5" width="3" height="2" />
    <rect x="11" y="5" width="3" height="2" />
    <rect x="2" y="9" width="3" height="2" />
    <rect x="11" y="9" width="3" height="2" />
  </svg>
);

export const PixelVoiceBarkIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Sound waves & muzzle */}
    <rect x="2" y="5" width="4" height="6" />
    <rect x="6" y="4" width="2" height="8" />
    <rect x="9" y="6" width="2" height="4" />
    <rect x="12" y="4" width="2" height="2" />
    <rect x="13" y="7" width="2" height="2" />
    <rect x="12" y="10" width="2" height="2" />
  </svg>
);

/* --- Bottom Navigation & Family List Icons (16x16 Crisp Pixel SVG) --- */

export const PixelHomeNavIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="7" y="2" width="2" height="1" />
    <rect x="5" y="3" width="6" height="2" />
    <rect x="3" y="5" width="10" height="2" />
    <rect x="1" y="7" width="14" height="1" />
    <rect x="3" y="8" width="10" height="6" />
    <rect x="6" y="10" width="4" height="4" fill="#d5cdba" />
  </svg>
);

export const PixelChatNavIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="2" y="3" width="12" height="8" />
    <rect x="1" y="4" width="1" height="6" />
    <rect x="14" y="4" width="1" height="6" />
    <rect x="4" y="11" width="3" height="2" />
    <rect x="3" y="13" width="2" height="1" />
    <rect x="5" y="6" width="1" height="2" fill="#d5cdba" />
    <rect x="7" y="6" width="2" height="2" fill="#d5cdba" />
    <rect x="10" y="6" width="1" height="2" fill="#d5cdba" />
  </svg>
);

export const PixelBuildNavIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="3" y="2" width="10" height="4" />
    <rect x="5" y="6" width="6" height="2" />
    <rect x="7" y="8" width="2" height="6" />
    <rect x="4" y="3" width="2" height="2" fill="#d5cdba" />
  </svg>
);

export const PixelFamilyNavIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Left person */}
    <rect x="3" y="3" width="3" height="3" />
    <rect x="2" y="7" width="5" height="6" />
    {/* Right person */}
    <rect x="10" y="4" width="3" height="3" />
    <rect x="9" y="8" width="5" height="5" />
  </svg>
);

export const PixelChevronRightIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="3" y="2" width="2" height="2" />
    <rect x="5" y="4" width="2" height="2" />
    <rect x="7" y="5" width="2" height="2" />
    <rect x="5" y="6" width="2" height="2" />
    <rect x="3" y="8" width="2" height="2" />
  </svg>
);

export const PixelMicIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="6" y="2" width="4" height="6" />
    <rect x="4" y="6" width="1" height="3" />
    <rect x="11" y="6" width="1" height="3" />
    <rect x="5" y="9" width="6" height="1" />
    <rect x="7" y="10" width="2" height="3" />
    <rect x="5" y="13" width="6" height="1" />
  </svg>
);

export const PixelSendIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 12 12"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="1" y="2" width="4" height="2" />
    <rect x="2" y="4" width="6" height="1" />
    <rect x="4" y="5" width="7" height="2" />
    <rect x="2" y="7" width="6" height="1" />
    <rect x="1" y="8" width="4" height="2" />
  </svg>
);

export const PixelKeyIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Key bow (ring) */}
    <rect x="2" y="5" width="5" height="1" />
    <rect x="2" y="10" width="5" height="1" />
    <rect x="1" y="6" width="1" height="4" />
    <rect x="7" y="6" width="1" height="4" />
    <rect x="3" y="7" width="2" height="2" fill="none" />
    {/* Key shaft */}
    <rect x="8" y="7" width="7" height="2" />
    {/* Key teeth */}
    <rect x="11" y="9" width="1" height="2" />
    <rect x="13" y="9" width="2" height="3" />
  </svg>
);

export const PixelPhoneIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="4" height="3" />
    <rect x="3" y="5" width="3" height="2" />
    <rect x="5" y="7" width="2" height="2" />
    <rect x="7" y="9" width="2" height="2" />
    <rect x="9" y="10" width="2" height="3" />
    <rect x="11" y="10" width="3" height="4" />
  </svg>
);

export const PixelWhatsAppIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Chat bubble outline */}
    <rect x="4" y="1" width="8" height="2" />
    <rect x="2" y="3" width="2" height="2" />
    <rect x="12" y="3" width="2" height="2" />
    <rect x="1" y="5" width="2" height="5" />
    <rect x="13" y="5" width="2" height="5" />
    <rect x="2" y="10" width="2" height="2" />
    <rect x="12" y="10" width="2" height="2" />
    <rect x="5" y="12" width="7" height="2" />
    <rect x="2" y="12" width="2" height="2" />
    <rect x="1" y="13" width="2" height="2" />
    {/* Mini handset */}
    <rect x="5" y="5" width="2" height="2" />
    <rect x="6" y="7" width="2" height="2" />
    <rect x="8" y="8" width="2" height="2" />
    <rect x="9" y="9" width="2" height="2" />
  </svg>
);

export const PixelGiftIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Bow */}
    <rect x="4" y="1" width="3" height="2" />
    <rect x="9" y="1" width="3" height="2" />
    <rect x="6" y="3" width="4" height="1" />
    {/* Lid */}
    <rect x="2" y="4" width="12" height="3" />
    {/* Box */}
    <rect x="3" y="7" width="10" height="7" />
    {/* Vertical ribbon cutout */}
    <rect x="7" y="4" width="2" height="10" fill="#f6f2e8" />
  </svg>
);

export const PixelWaveIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Motion lines */}
    <rect x="1" y="3" width="1" height="3" />
    <rect x="3" y="1" width="1" height="2" />
    <rect x="13" y="2" width="1" height="3" />
    {/* Fingers */}
    <rect x="5" y="3" width="2" height="5" />
    <rect x="7" y="2" width="2" height="6" />
    <rect x="9" y="3" width="2" height="5" />
    <rect x="11" y="5" width="2" height="4" />
    {/* Thumb */}
    <rect x="3" y="7" width="2" height="4" />
    {/* Palm */}
    <rect x="4" y="8" width="8" height="5" />
    <rect x="5" y="13" width="6" height="1" />
  </svg>
);

export const PixelFlowerIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Petals */}
    <rect x="6" y="1" width="4" height="3" />
    <rect x="2" y="4" width="4" height="4" />
    <rect x="10" y="4" width="4" height="4" />
    <rect x="4" y="7" width="3" height="3" />
    <rect x="9" y="7" width="3" height="3" />
    {/* Center */}
    <rect x="6" y="4" width="4" height="4" fill="#f4b41b" />
    {/* Stem & leaf */}
    <rect x="7" y="10" width="2" height="5" />
    <rect x="4" y="12" width="3" height="2" />
    <rect x="9" y="11" width="3" height="2" />
  </svg>
);

export const PixelSweetsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Stacked ladoos / mithai */}
    <rect x="6" y="2" width="4" height="4" />
    <rect x="3" y="6" width="4" height="4" />
    <rect x="9" y="6" width="4" height="4" />
    <rect x="7" y="3" width="1" height="1" fill="#f6f2e8" />
    <rect x="4" y="7" width="1" height="1" fill="#f6f2e8" />
    <rect x="10" y="7" width="1" height="1" fill="#f6f2e8" />
    {/* Plate */}
    <rect x="1" y="11" width="14" height="2" />
    <rect x="3" y="13" width="10" height="1" />
  </svg>
);

export const PixelDiyaIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    {/* Flame */}
    <rect x="7" y="1" width="2" height="2" fill="#f4b41b" />
    <rect x="6" y="3" width="4" height="4" fill="#e67e22" />
    <rect x="7" y="4" width="2" height="2" fill="#fff6d0" />
    {/* Wick */}
    <rect x="7" y="7" width="2" height="1" />
    {/* Clay lamp bowl */}
    <rect x="2" y="8" width="12" height="2" />
    <rect x="3" y="10" width="10" height="2" />
    <rect x="5" y="12" width="6" height="2" />
  </svg>
);

export const PixelHeartIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="3" y="3" width="4" height="2" />
    <rect x="9" y="3" width="4" height="2" />
    <rect x="2" y="5" width="12" height="3" />
    <rect x="3" y="8" width="10" height="2" />
    <rect x="5" y="10" width="6" height="2" />
    <rect x="7" y="12" width="2" height="2" />
    <rect x="4" y="5" width="1" height="1" fill="#f6f2e8" />
  </svg>
);

export const PixelFlameIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="7" y="1" width="2" height="2" fill="#e67e22" />
    <rect x="6" y="3" width="4" height="2" fill="#e67e22" />
    <rect x="4" y="5" width="8" height="3" fill="#d94e1f" />
    <rect x="3" y="8" width="10" height="4" fill="#d94e1f" />
    <rect x="5" y="12" width="6" height="2" fill="#b93524" />
    <rect x="6" y="6" width="4" height="3" fill="#f4b41b" />
    <rect x="6" y="9" width="4" height="3" fill="#fff6d0" />
  </svg>
);

export const PixelTvIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="5" y="1" width="1" height="2" />
    <rect x="10" y="1" width="1" height="2" />
    <rect x="6" y="3" width="4" height="1" />
    <rect x="1" y="4" width="14" height="9" />
    <rect x="3" y="6" width="8" height="5" fill="#f6f2e8" />
    <rect x="12" y="6" width="2" height="2" fill="#f6f2e8" />
    <rect x="12" y="9" width="2" height="2" fill="#f6f2e8" />
    <rect x="4" y="13" width="8" height="2" />
  </svg>
);

export const PixelRadioIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    shapeRendering="crispEdges"
    className={`pixel-img ${className}`}
    aria-hidden="true"
  >
    <rect x="11" y="1" width="1" height="2" />
    <rect x="9" y="2" width="2" height="1" />
    <rect x="7" y="3" width="2" height="1" />
    <rect x="1" y="4" width="14" height="9" />
    <rect x="3" y="6" width="5" height="1" fill="#f6f2e8" />
    <rect x="3" y="8" width="5" height="1" fill="#f6f2e8" />
    <rect x="3" y="10" width="5" height="1" fill="#f6f2e8" />
    <rect x="10" y="6" width="3" height="2" fill="#f6f2e8" />
    <rect x="10" y="10" width="1" height="1" fill="#f6f2e8" />
    <rect x="12" y="10" width="1" height="1" fill="#f6f2e8" />
  </svg>
);

