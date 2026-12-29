import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { I18nKey, useI18n } from '../../i18n/I18nContext';
import type { RoomTourTargets, TourRect } from '../sandbox/SandboxRoomCanvas';

export type TourStepId =
  | 'home'
  | 'character'
  | 'pet'
  | 'telephone'
  | 'talk'
  | 'chat'
  | 'build'
  | 'family'
  | 'settings';

type DomTourTargetId = 'home' | 'talk' | 'chat' | 'build' | 'family' | 'settings';

const TOUR_STEPS: readonly TourStepId[] = [
  'home',
  'character',
  'pet',
  'telephone',
  'talk',
  'chat',
  'build',
  'family',
  'settings',
];

const DOM_TARGET_IDS: readonly DomTourTargetId[] = [
  'home',
  'talk',
  'chat',
  'build',
  'family',
  'settings',
];

const INITIAL_SETTLE_MS = 220;

interface StepCopyKeys {
  titleKey: I18nKey;
  bodyKey: I18nKey;
}

const STEP_COPY: Record<TourStepId, StepCopyKeys> = {
  home: { titleKey: 'tour.home.title', bodyKey: 'tour.home.body' },
  character: { titleKey: 'tour.character.title', bodyKey: 'tour.character.body' },
  pet: { titleKey: 'tour.pet.title', bodyKey: 'tour.pet.body' },
  telephone: { titleKey: 'tour.phone.title', bodyKey: 'tour.phone.body' },
  talk: { titleKey: 'tour.talk.title', bodyKey: 'tour.talk.body' },
  chat: { titleKey: 'tour.chat.title', bodyKey: 'tour.chat.body' },
  build: { titleKey: 'tour.build.title', bodyKey: 'tour.build.body' },
  family: { titleKey: 'tour.family.title', bodyKey: 'tour.family.body' },
  settings: { titleKey: 'tour.settings.title', bodyKey: 'tour.settings.body' },
};

interface SpotlightTourProps {
  isOpen: boolean;
  tourTargets: RoomTourTargets;
  onStepTargetsNeeded?: (needed: boolean) => void;
  onFinish: (reason: 'done' | 'skip') => void;
}

function isDomTourStep(stepId: TourStepId): stepId is DomTourTargetId {
  return (DOM_TARGET_IDS as readonly string[]).includes(stepId);
}

function measureDomTargetRect(tourId: DomTourTargetId): TourRect | null {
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

function measureAllDomTargets(): Record<DomTourTargetId, TourRect | null> {
  return {
    home: measureDomTargetRect('home'),
    talk: measureDomTargetRect('talk'),
    chat: measureDomTargetRect('chat'),
    build: measureDomTargetRect('build'),
    family: measureDomTargetRect('family'),
    settings: measureDomTargetRect('settings'),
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
  const [domRects, setDomRects] = useState<Record<DomTourTargetId, TourRect | null>>({
    home: null,
    talk: null,
    chat: null,
    build: null,
    family: null,
    settings: null,
  });
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [initialSettleDone, setInitialSettleDone] = useState(false);
  const [measuredCardHeight, setMeasuredCardHeight] = useState(224);
  const cardRef = useRef<HTMLDivElement | null>(null);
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
    setInitialSettleDone(false);
    const timer = window.setTimeout(() => {
      setInitialSettleDone(true);
    }, INITIAL_SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen]);

  const currentStepId = TOUR_STEPS[stepIndex] ?? 'home';

  const currentRect: TourRect | null = useMemo(() => {
    if (isDomTourStep(currentStepId)) {
      return domRects[currentStepId];
    }
    if (currentStepId === 'character') return tourTargets.character;
    if (currentStepId === 'pet') return tourTargets.pet;
    return tourTargets.telephone;
  }, [currentStepId, domRects, tourTargets]);

  // Measure DOM targets and track viewport resizing / lazy screen mounting
  const syncDomMeasurements = useCallback(() => {
    if (!isOpen) return;
    setViewportSize({
      width: window.innerWidth,
      height: window.innerHeight,
    });
    setDomRects(measureAllDomTargets());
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
  }, [isOpen, stepIndex, tourTargets, syncDomMeasurements]);

  // Re-poll briefly only if a lazy DOM target (like top-bar Settings inside Suspense) is not mounted yet
  useEffect(() => {
    if (!isOpen || !isDomTourStep(currentStepId) || domRects[currentStepId] !== null) {
      return;
    }
    const pollId = window.setInterval(syncDomMeasurements, 120);
    return () => {
      window.clearInterval(pollId);
    };
  }, [isOpen, currentStepId, domRects, syncDomMeasurements]);

  // Tell 3D canvas to emit character/pet/telephone coordinates while tour is open
  useEffect(() => {
    onStepTargetsNeeded?.(isOpen);
    return () => {
      onStepTargetsNeeded?.(false);
    };
  }, [isOpen, onStepTargetsNeeded]);

  // Auto-focus primary CTA when step changes and trap Escape
  useEffect(() => {
    if (!isOpen || (!currentRect && !initialSettleDone)) return;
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
  }, [isOpen, currentRect, initialSettleDone, stepIndex, finishTour]);

  const vw = viewportSize.width;
  const vh = viewportSize.height;
  const cardWidth = Math.min(344, Math.max(240, vw - 24));
  const estCardHeight = measuredCardHeight;

  useLayoutEffect(() => {
    if (!isOpen || (!currentRect && !initialSettleDone)) return;
    const h = cardRef.current?.offsetHeight;
    if (h && Math.abs(h - measuredCardHeight) > 2) {
      setMeasuredCardHeight(h);
    }
  }, [isOpen, currentRect, initialSettleDone, stepIndex, vw, measuredCardHeight]);

  if (!isOpen) return null;

  // Brief initial mount settle before first card paints; never auto-skip any step
  if (!currentRect && !initialSettleDone) {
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
  const hasPreviousStep = stepIndex > 0;

  let cardLeft: number;
  let cardTop: number;
  if (currentRect) {
    const targetCenterX = currentRect.left + currentRect.width / 2;
    cardLeft = Math.round(
      Math.max(12, Math.min(vw - cardWidth - 12, targetCenterX - cardWidth / 2)),
    );
    const spaceBelow = vh - (currentRect.top + currentRect.height + 14);
    const spaceAbove = currentRect.top - 14;
    const placeAbove =
      spaceAbove >= estCardHeight || (spaceBelow < estCardHeight && spaceAbove >= spaceBelow);
    const rawTop = placeAbove
      ? currentRect.top - estCardHeight - 12
      : currentRect.top + currentRect.height + 12;
    cardTop = Math.round(Math.max(12, Math.min(vh - estCardHeight - 12, rawTop)));
  } else {
    // Graceful centered fallback if WebGL / target rect is still initializing or paused
    cardLeft = Math.round(Math.max(12, (vw - cardWidth) / 2));
    cardTop = Math.round(Math.max(12, (vh - estCardHeight) / 2));
  }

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
      {/* Dimmed backdrop with optional cutout around spotlight target; blocks clicks everywhere */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-auto"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {currentRect ? (
              <rect
                x={currentRect.left}
                y={currentRect.top}
                width={currentRect.width}
                height={currentRect.height}
                fill="black"
              />
            ) : null}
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
      {currentRect ? (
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
      ) : null}

      {/* Compact Pixel Tooltip Card */}
      <div
        ref={cardRef}
        className="fixed bg-[#f6f2e8] border-2 border-[#1d1b18] shadow-[4px_4px_0_#1d1b18] p-3 flex flex-col gap-2.5 max-h-[calc(100dvh-24px)] overflow-y-auto pointer-events-auto"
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
          <p className="font-pixel-body text-lg sm:text-xl leading-snug text-[#1d1b18]">
            {t(copy.bodyKey)}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          {hasPreviousStep ? (
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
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
