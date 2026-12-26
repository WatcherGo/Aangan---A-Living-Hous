import React, { useRef, useState } from 'react';
import { CropRect } from '../../types/itemCapture';

interface ItemCropCanvasProps {
  photoDataUrl: string;
  initialCrop: CropRect;
  onApplyCrop: (crop: CropRect) => void;
  onCancel?: () => void;
  applying?: boolean;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const MIN_SIZE = 0.08;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export const ItemCropCanvas: React.FC<ItemCropCanvasProps> = ({
  photoDataUrl,
  initialCrop,
  onApplyCrop,
  onCancel,
  applying = false,
}) => {
  const [crop, setCrop] = useState<CropRect>(initialCrop);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropRect;
  } | null>(null);

  const startDrag = (mode: DragMode, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: crop,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const s = drag.startCrop;

    if (drag.mode === 'move') {
      setCrop({
        x: clamp(s.x + dx, 0, 1 - s.width),
        y: clamp(s.y + dy, 0, 1 - s.height),
        width: s.width,
        height: s.height,
      });
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.width;
    let bottom = s.y + s.height;

    if (drag.mode === 'nw' || drag.mode === 'sw') {
      left = clamp(s.x + dx, 0, right - MIN_SIZE);
    }
    if (drag.mode === 'ne' || drag.mode === 'se') {
      right = clamp(s.x + s.width + dx, left + MIN_SIZE, 1);
    }
    if (drag.mode === 'nw' || drag.mode === 'ne') {
      top = clamp(s.y + dy, 0, bottom - MIN_SIZE);
    }
    if (drag.mode === 'sw' || drag.mode === 'se') {
      bottom = clamp(s.y + s.height + dy, top + MIN_SIZE, 1);
    }

    setCrop({
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5">
        <p className="font-pixel-body text-lg leading-tight text-[#575045] mb-2">
          Drag the box or corners around the object, then tap APPLY CROP.
        </p>

        <div className="w-full flex justify-center bg-[#1d1b18] p-2">
          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="relative inline-block max-w-full select-none touch-none overflow-hidden"
          >
            <img
              src={photoDataUrl}
              alt="Source item for manual crop"
              draggable={false}
              className="block max-h-[320px] w-auto max-w-full pointer-events-none"
            />

            <div
              onPointerDown={(e) => startDrag('move', e)}
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.width * 100}%`,
                height: `${crop.height * 100}%`,
                boxShadow: '0 0 0 9999px rgba(29, 27, 24, 0.55)',
              }}
              className="absolute border-2 border-[#f6f2e8] cursor-move"
            >
              <button
                type="button"
                aria-label="Resize top left corner"
                onPointerDown={(e) => startDrag('nw', e)}
                className="absolute -top-2.5 -left-2.5 w-6 h-6 bg-[#f6f2e8] border-2 border-[#1d1b18] cursor-nwse-resize"
              />
              <button
                type="button"
                aria-label="Resize top right corner"
                onPointerDown={(e) => startDrag('ne', e)}
                className="absolute -top-2.5 -right-2.5 w-6 h-6 bg-[#f6f2e8] border-2 border-[#1d1b18] cursor-nesw-resize"
              />
              <button
                type="button"
                aria-label="Resize bottom left corner"
                onPointerDown={(e) => startDrag('sw', e)}
                className="absolute -bottom-2.5 -left-2.5 w-6 h-6 bg-[#f6f2e8] border-2 border-[#1d1b18] cursor-nesw-resize"
              />
              <button
                type="button"
                aria-label="Resize bottom right corner"
                onPointerDown={(e) => startDrag('se', e)}
                className="absolute -bottom-2.5 -right-2.5 w-6 h-6 bg-[#f6f2e8] border-2 border-[#1d1b18] cursor-nwse-resize"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onApplyCrop(crop)}
          disabled={applying}
          className="pixel-btn-primary flex-1 min-h-[44px] px-4 font-pixel-display text-[10px] cursor-pointer whitespace-nowrap"
        >
          {applying ? 'CROPPING...' : 'APPLY CROP'}
        </button>
        <button
          type="button"
          onClick={() => setCrop(initialCrop)}
          disabled={applying}
          className="pixel-btn-surface min-h-[44px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer whitespace-nowrap"
        >
          RESET
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={applying}
            className="pixel-btn-surface min-h-[44px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer whitespace-nowrap"
          >
            CANCEL
          </button>
        ) : null}
      </div>
    </div>
  );
};
