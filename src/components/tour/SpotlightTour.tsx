import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { I18nKey, useI18n } from '../../i18n/I18nContext';
import { RoomTourTargets, TourRect } from '../sandbox/SandboxRoomCanvas';

export type TourStepId = 'talk' | 'character' | 'telephone' | 'chat';

const TOUR_STEPS: readonly TourStepId[] = ['talk', 'character', 'telephone', 'chat'];
const TARGET_SETTLE_MS = 220;

interface StepCopyKeys {
  titleKey: I18nKey;
  bodyKey: I18nKey;
}

const STEP_COPY: Record<TourStepId, StepCopyKeys> = {
  talk: { titleKey: 'tour.talk.title', bodyKey: 'tour.talk.body' },
  character: { titleKey: 'tour.character.title', bodyKey: 'tour.character.body' },
  telephone: { titleKey: 'tour.phone.title', bodyKey: 'tour.phone.body' },
  chat: { titleKey: 'tour.chat.title', bodyKey: 'tour.chat.body' },
};

interface SpotlightTourProps {
  isOpen: boolean;
  tourTargets: RoomTourTargets;
  onStepTargetsNeeded?: (needed: boolean) => void;
  onFinish: (reason: 'done' | 'skip') => void;
}

function measureDomTargetRect(tourId: 'talk' | 'chat'): TourRect | null {
  const el = document.querySelector<HTMLElement>(`[data-tour-id="${tourId}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) {
    return null;
  }
  const pad = 4;
  const left = Math.max(2, Math.round(r.left - pad));
  const top = Math.max(2, Math.round(r.top - pad));
  const right = Math.min(vw - 2, Math.round(r.right + pad));
  const bottom = Math.min(vh - 2, Math.round(r.bottom + pad));
  return {
    left,
    top,
    width: Math.max(12, right - left),
    height: Math.max(12, bottom - top),
  };
}

export const SpotlightTour: React.FC<SpotlightTourProps> = ({
  isOpen,
  tourTargets,
  onStepTargetsNeeded,
  onFinish,
}) => {
  const { t } = useI18n();
  const maskId = useId();
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [domRects, setDomRects] = useState<{ talk: TourRect | null; chat: TourRect | null }>({
    talk: null,
    chat: null,
  });
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [settledStepIndex, setSettledStepIndex] = useState<number | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const finishOnceRef = useRef(false);

  const finishTour = useCallback(
    (reason: 'done' | 'skip') => {
      if (finishOnceRef.current) return;
      finishOnceRef.current = true;
      onFinish(reason);
    },
    [onFinish],
  );

  // Reset state cleanly whenever the tour opens
  useEffect(() => {
    if (!isOpen) return;
    finishOnceRef.current = false;
    setStepIndex(0);
    setDirection(1);
    setSettledStepIndex(null);
  }, [isOpen]);

  // Measure DOM targets and track viewport resizing
  const syncDomMeasurements = useCallback(() => {
    if (!isOpen) return;
    setViewportSize({
      width: window.innerWidth,
      height: window.innerHeight,
    });
    setDomRects({
      talk: measureDomTargetRect('talk'),
      chat: measureDomTargetRect('chat'),
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    syncDomMeasurements();
    const rafId = window.requestAnimationFrame(syncDomMeasurements);

    window.addEventListener('resize', syncDomMeasurements);
    window.visualViewport?.addEventListener('resize', syncDomMeasurements);

    const navEl = document.querySelector<HTMLElement>('nav[aria-label]');
    const navObserver = navEl ? new ResizeObserver(syncDomMeasurements) : null;
    if (navEl && navObserver) {
      navObserver.observe(navEl);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncDomMeasurements);
      window.visualViewport?.removeEventListener('resize', syncDomMeasurements);
      navObserver?.disconnect();
    };
  }, [isOpen, stepIndex, syncDomMeasurements]);

  // Tell 3D canvas to emit character/telephone coordinates while tour is open
  useEffect(() => {
    onStepTargetsNeeded?.(isOpen);
    return () => {
      onStepTargetsNeeded?.(false);
    };
  }, [isOpen, onStepTargetsNeeded]);

  const currentStepId = TOUR_STEPS[stepIndex] ?? 'talk';

  const currentRect: TourRect | null = useMemo(() => {
    if (currentStepId === 'talk') return domRects.talk;
    if (currentStepId === 'chat') return domRects.chat;
    if (currentStepId === 'character') return tourTargets.character;
    return tourTargets.telephone;
  }, [currentStepId, domRects, tourTargets]);

  // Give WebGL / DOM a brief settle window per step; if target stays missing, skip step cleanly
  useEffect(() => {
    if (!isOpen) return;
    setSettledStepIndex(null);
    const timer = window.setTimeout(() => {
      setSettledStepIndex(stepIndex);
    }, TARGET_SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen, stepIndex]);

  useEffect(() => {
    if (!isOpen || settledStepIndex !== stepIndex) return;
    if (currentRect !== null) return;

    if (direction === 1) {
      if (stepIndex + 1 < TOUR_STEPS.length) {
        setStepIndex(stepIndex + 1);
      } else {
        finishTour(stepIndex === 0 ? 'skip' : 'done');
      }
      return;
    }

    // Moving backwards over a missing target
    if (stepIndex - 1 >= 0) {
      setStepIndex(stepIndex - 1);
    } else {
      setDirection(1);
      setStepIndex(0);
    }
  }, [isOpen, settledStepIndex, stepIndex, currentRect, direction, finishTour]);

  // Auto-focus primary CTA when step becomes visible and trap Escape
  useEffect(() => {
    if (!isOpen || !currentRect) return;
    const rafId = window.requestAnimationFrame(() => {
      nextButtonRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finishTour('skip');
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, currentRect, stepIndex, finishTour]);

  if (!isOpen) return null;

  // Keep screen locked while brief settle occurs so user cannot tap behind during transition
  if (!currentRect) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        className="fixed inset-0 z-[60] bg-[#1d1b18]/50 pointer-events-auto"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  const copy = STEP_COPY[currentStepId];
  const isLastStep = stepIndex === TOUR_STEPS.length - 1;
  const hasPreviousStep =
    stepIndex > 0 &&
    TOUR_STEPS.slice(0, stepIndex).some((stepId) => {
      if (stepId === 'talk') return domRects.talk !== null;
      if (stepId === 'chat') return domRects.chat !== null;
      if (stepId === 'character') return tourTargets.character !== null;
      return tourTargets.telephone !== null;
    });

  const vw = viewportSize.width;
  const vh = viewportSize.height;
  const cardWidth = Math.min(340, Math.max(240, vw - 24));
  const estCardHeight = 196;
  const targetCenterX = currentRect.left + currentRect.width / 2;
  const cardLeft = Math.round(
    Math.max(12, Math.min(vw - cardWidth - 12, targetCenterX - cardWidth / 2)),
  );

  const spaceBelow = vh - (currentRect.top + currentRect.height + 14);
  const spaceAbove = currentRect.top - 14;
  const placeAbove =
    spaceAbove >= estCardHeight || (spaceBelow < estCardHeight && spaceAbove >= spaceBelow);
  const rawTop = placeAbove
    ? currentRect.top - estCardHeight - 12
    : currentRect.top + currentRect.height + 12;
  const cardTop = Math.round(Math.max(14, Math.min(vh - estCardHeight - 14, rawTop)));

  const stopEvent = (event: React.SyntheticEvent) => {
    event.stopPropagation();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-tour-title"
      className="fixed inset-0 z-[60] pointer-events-auto select-none"
      onPointerDown={stopEvent}
      onPointerUp={stopEvent}
      onClick={stopEvent}
      onWheel={stopEvent}
      onTouchMove={stopEvent}
    >
      {/* Dimmed backdrop with cutout around spotlight target; blocks clicks everywhere */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-auto"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <rect
              x={currentRect.left}
              y={currentRect.top}
              width={currentRect.width}
              height={currentRect.height}
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(29, 27, 24, 0.7)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Pixel frame around spotlighted element (non-interactive so taps never pass through) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed border-2 border-[#f4b41b] shadow-[0_0_0_2px_#1d1b18]"
        style={{
          left: currentRect.left,
          top: currentRect.top,
          width: currentRect.width,
          height: currentRect.height,
        }}
      />

      {/* Compact Pixel Tooltip Card */}
      <div
        className="fixed bg-[#f6f2e8] border-2 border-[#1d1b18] shadow-[4px_4px_0_#1d1b18] p-3 flex flex-col gap-2.5 pointer-events-auto"
        style={{
          left: cardLeft,
          top: cardTop,
          width: cardWidth,
        }}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#d5cdba] pb-1.5">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
            {t('tour.stepCount', { current: stepIndex + 1, total: TOUR_STEPS.length })}
          </span>
          <button
            type="button"
            onClick={() => finishTour('skip')}
            className="bg-white hover:bg-[#eae4d3] border border-[#1d1b18] px-2 py-1 font-pixel-display text-[7px] text-[#575045] uppercase cursor-pointer"
          >
            {t('common.skip')}
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <h2
            id="spotlight-tour-title"
            className="font-pixel-display text-[10px] sm:text-[11px] text-[#1d1b18] leading-snug"
          >
            {t(copy.titleKey)}
          </h2>
          <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
            {t(copy.bodyKey)}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          {hasPreviousStep ? (
            <button
              type="button"
              onClick={() => {
                setDirection(-1);
                setStepIndex((prev) => Math.max(0, prev - 1));
              }}
              className="pixel-btn-surface min-h-[38px] px-3 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
            >
              {t('common.back')}
            </button>
          ) : null}

          <button
            ref={nextButtonRef}
            type="button"
            onClick={() => {
              if (isLastStep) {
                finishTour('done');
              } else {
                setDirection(1);
                setStepIndex((prev) => prev + 1);
              }
            }}
            className="pixel-btn-primary flex-1 min-h-[38px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
          >
            {isLastStep ? t('tour.done') : t('common.next')}
          </button>
        </div>
      </div>
    </div>
  );
};
