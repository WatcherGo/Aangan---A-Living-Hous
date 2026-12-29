import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  claimAudioChannel,
  releaseAudioChannel,
} from '../../utils/roomAudioController';
import { RoomCharacter, SarvamLanguageCode } from '../../types/family';
import { translateAndSpeakMessage } from '../../services/sarvamService';
import { PixelSpeakerOffIcon, PixelSpeakerOnIcon } from '../pixel/PixelIcons';

export interface SpeechBubbleItem {
  id: string;
  senderKey: string;
  senderMemberId: string | null;
  senderName: string;
  text: string;
  audioUrl: string | null;
  languageCode?: SarvamLanguageCode;
  speaker?: 'priya' | 'shubh';
  createdAtMs: number;
}

const BUBBLE_LIFETIME_MS = 7000;
const BUBBLE_FADE_MS = 450;
const DEMO_SAMPLE_BUBBLE_PREFIX = 'demo-sample-';
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

// Cache audio URLs that returned missing/unplayable responses so the UI shows bubbles silently without retrying
const missingAudioUrls = new Set<string>();
// Cache live Sarvam translations+audio per (text, targetLanguage, speaker) so repeat taps never re-call Sarvam
const translatedBubbleCache = new Map<string, { text: string; audioUrl: string }>();

interface RoomSpeechBubblesProps {
  bubbles: SpeechBubbleItem[];
  roomCharacters?: RoomCharacter[];
  inRoomMemberIds: Set<string>;
  bubbleElementsRef: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  nameElementsRef: React.MutableRefObject<Map<string, HTMLDivElement>>;
  hideNames?: boolean;
  hideAll?: boolean;
  autoPlayDemoBubbles?: boolean;
  voiceEnabled?: boolean;
  playbackBlocked?: boolean;
  preferredLanguage?: SarvamLanguageCode;
  onDismissBubble: (id: string) => void;
}

export const RoomSpeechBubbles: React.FC<RoomSpeechBubblesProps> = ({
  bubbles,
  roomCharacters = [],
  inRoomMemberIds,
  bubbleElementsRef,
  nameElementsRef,
  hideNames = false,
  hideAll = false,
  autoPlayDemoBubbles = false,
  voiceEnabled = true,
  playbackBlocked = false,
  preferredLanguage,
  onDismissBubble,
}) => {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [translatedRevision, setTranslatedRevision] = useState(0);
  const [fadingIds, setFadingIds] = useState<Record<string, boolean>>({});
  const [missingRevision, setMissingRevision] = useState(0);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && Boolean(navigator.userActivation?.hasBeenActive),
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(audioUnlocked);
  audioUnlockedRef.current = audioUnlocked;
  const playingIdRef = useRef<string | null>(null);
  playingIdRef.current = playingId;
  const translatingIdRef = useRef<string | null>(null);
  translatingIdRef.current = translatingId;
  const playTokenRef = useRef(0);
  const autoHandledIdsRef = useRef<Set<string>>(new Set());
  const playbackBlockedRef = useRef(playbackBlocked);
  playbackBlockedRef.current = playbackBlocked;

  const fadeTimersRef = useRef<Map<string, number>>(new Map());
  const removeTimersRef = useRef<Map<string, number>>(new Map());
  const onDismissRef = useRef(onDismissBubble);
  onDismissRef.current = onDismissBubble;
  const bubblesRef = useRef(bubbles);
  bubblesRef.current = bubbles;

  const getAudioElement = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.preload = 'auto';
    }
    return audioRef.current;
  }, []);

  const clearBubbleTimers = useCallback((id: string) => {
    const fadeTimer = fadeTimersRef.current.get(id);
    if (fadeTimer !== undefined) {
      window.clearTimeout(fadeTimer);
      fadeTimersRef.current.delete(id);
    }
    const removeTimer = removeTimersRef.current.get(id);
    if (removeTimer !== undefined) {
      window.clearTimeout(removeTimer);
      removeTimersRef.current.delete(id);
    }
  }, []);

  const scheduleBubbleDismiss = useCallback(
    (id: string) => {
      clearBubbleTimers(id);
      if (playingIdRef.current === id) return;

      setFadingIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });

      const fadeDelay = Math.max(0, BUBBLE_LIFETIME_MS - BUBBLE_FADE_MS);
      const fadeTimer = window.setTimeout(() => {
        fadeTimersRef.current.delete(id);
        if (playingIdRef.current === id) return;
        setFadingIds((prev) => ({ ...prev, [id]: true }));
      }, fadeDelay);
      fadeTimersRef.current.set(id, fadeTimer);

      const removeTimer = window.setTimeout(() => {
        removeTimersRef.current.delete(id);
        if (playingIdRef.current === id) return;
        onDismissRef.current(id);
      }, BUBBLE_LIFETIME_MS);
      removeTimersRef.current.set(id, removeTimer);
    },
    [clearBubbleTimers],
  );

  const stopAudio = useCallback(() => {
    const currentId = playingIdRef.current;
    playTokenRef.current += 1;
    releaseAudioChannel('speech-bubbles');
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      try {
        audioRef.current.pause();
      } catch {
        // Ignore pause errors during cleanup
      }
    }
    playingIdRef.current = null;
    setPlayingId(null);
    return currentId;
  }, []);

  const getTranslationKey = useCallback(
    (bubble: SpeechBubbleItem): string | null => {
      if (!preferredLanguage) return null;
      const speaker = bubble.speaker ?? 'priya';
      return `${bubble.text}::${preferredLanguage}::${speaker}`;
    },
    [preferredLanguage],
  );

  const needsTranslation = useCallback(
    (bubble: SpeechBubbleItem): boolean =>
      Boolean(
        preferredLanguage &&
          bubble.languageCode &&
          bubble.languageCode !== preferredLanguage &&
          bubble.text.trim().length > 0,
      ),
    [preferredLanguage],
  );

  const getCachedTranslation = useCallback(
    (bubble: SpeechBubbleItem): { text: string; audioUrl: string } | null => {
      if (!needsTranslation(bubble)) return null;
      const key = getTranslationKey(bubble);
      if (!key) return null;
      return translatedBubbleCache.get(key) ?? null;
    },
    [getTranslationKey, needsTranslation],
  );

  const playBubbleAudio = useCallback(
    (bubble: SpeechBubbleItem, fromAutoplay: boolean, overrideUrl?: string) => {
      const url = overrideUrl ?? bubble.audioUrl;
      if (!url || (!url.startsWith('data:') && missingAudioUrls.has(url))) {
        return;
      }

      const previousId = stopAudio();
      if (previousId) {
        scheduleBubbleDismiss(previousId);
      }

      clearBubbleTimers(bubble.id);
      setFadingIds((prev) => {
        if (!prev[bubble.id]) return prev;
        const next = { ...prev };
        delete next[bubble.id];
        return next;
      });

      const audio = getAudioElement();
      const token = playTokenRef.current + 1;
      playTokenRef.current = token;
      playingIdRef.current = bubble.id;
      setPlayingId(bubble.id);

      claimAudioChannel('speech-bubbles', () => {
        const stoppedId = stopAudio();
        if (stoppedId && bubblesRef.current.some((b) => b.id === stoppedId)) {
          scheduleBubbleDismiss(stoppedId);
        }
      });

      const finish = (markMissing: boolean) => {
        if (playTokenRef.current !== token) return;
        releaseAudioChannel('speech-bubbles');
        if (markMissing && !url.startsWith('data:') && !missingAudioUrls.has(url)) {
          missingAudioUrls.add(url);
          setMissingRevision((n) => n + 1);
        }
        audio.onended = null;
        audio.onerror = null;
        if (playingIdRef.current === bubble.id) {
          playingIdRef.current = null;
          setPlayingId(null);
          if (bubblesRef.current.some((b) => b.id === bubble.id)) {
            scheduleBubbleDismiss(bubble.id);
          }
        }
      };

      audio.onended = () => finish(false);
      audio.onerror = () => finish(true);
      audio.src = url;
      audio.currentTime = 0;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (playTokenRef.current !== token) return;
          const errName = err instanceof DOMException ? err.name : '';
          if (errName === 'AbortError') {
            return;
          }
          if (errName === 'NotAllowedError') {
            if (fromAutoplay) {
              // Browser blocked autoplay until an explicit gesture inside the page
              audioUnlockedRef.current = false;
              setAudioUnlocked(false);
              autoHandledIdsRef.current.delete(bubble.id);
            }
            finish(false);
            return;
          }
          // Missing/invalid MP3 (e.g. 404 or SPA HTML fallback): show bubble silently
          finish(true);
        });
      }
    },
    [clearBubbleTimers, getAudioElement, scheduleBubbleDismiss, stopAudio],
  );

  // Unlock persistent HTMLAudioElement on the user's first tap so mobile browsers allow autoplay
  useEffect(() => {
    if (audioUnlocked) return;

    const handleFirstGesture = (event: Event) => {
      const target = event.target;
      const tappedBubbleButton =
        target instanceof Element && Boolean(target.closest('[data-speech-bubble="true"]'));

      if (!tappedBubbleButton && playingIdRef.current === null) {
        const audio = getAudioElement();
        try {
          audio.muted = true;
          audio.src = SILENT_WAV_DATA_URI;
          const p = audio.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              audio.pause();
              audio.muted = false;
            }).catch(() => {
              audio.muted = false;
            });
          } else {
            audio.muted = false;
          }
        } catch {
          audio.muted = false;
        }
      }

      audioUnlockedRef.current = true;
      setAudioUnlocked(true);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('touchstart', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };
  }, [audioUnlocked, getAudioElement]);

  // Start dismiss timers for arriving bubbles and clean up removed ones
  useEffect(() => {
    const activeIds = new Set(bubbles.map((b) => b.id));

    for (const id of Array.from(fadeTimersRef.current.keys())) {
      if (!activeIds.has(id)) {
        clearBubbleTimers(id);
      }
    }
    for (const id of Array.from(removeTimersRef.current.keys())) {
      if (!activeIds.has(id)) {
        clearBubbleTimers(id);
      }
    }

    if (autoHandledIdsRef.current.size > 40) {
      for (const id of Array.from(autoHandledIdsRef.current)) {
        if (!activeIds.has(id)) {
          autoHandledIdsRef.current.delete(id);
        }
      }
    }

    if (playingIdRef.current && !activeIds.has(playingIdRef.current)) {
      stopAudio();
    }

    for (const bubble of bubbles) {
      if (playingIdRef.current === bubble.id) continue;
      if (!removeTimersRef.current.has(bubble.id)) {
        scheduleBubbleDismiss(bubble.id);
      }
    }
  }, [bubbles, clearBubbleTimers, scheduleBubbleDismiss, stopAudio]);

  // Stop audio immediately whenever muted, left living room, modal/recording opens, or app is backgrounded
  useEffect(() => {
    if (!playbackBlocked) return;

    const stoppedId = stopAudio();
    if (stoppedId && bubbles.some((b) => b.id === stoppedId)) {
      scheduleBubbleDismiss(stoppedId);
    }

    // Do not replay bubbles that were active while muted/modal/backgrounded once unblocked
    for (const bubble of bubbles) {
      if (bubble.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX)) {
        autoHandledIdsRef.current.add(bubble.id);
      }
    }
  }, [playbackBlocked, bubbles, scheduleBubbleDismiss, stopAudio]);

  // Auto-play newly arrived demo bubble clips in the living room once unlocked and unblocked
  useEffect(() => {
    if (!autoPlayDemoBubbles || playbackBlocked || !audioUnlocked) {
      return;
    }

    const candidate = bubbles.find((b) => {
      if (!b.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX) || autoHandledIdsRef.current.has(b.id)) {
        return false;
      }
      if (needsTranslation(b)) {
        return Boolean(getCachedTranslation(b));
      }
      return Boolean(b.audioUrl) && !missingAudioUrls.has(b.audioUrl!);
    });
    if (!candidate) return;

    autoHandledIdsRef.current.add(candidate.id);
    const cached = getCachedTranslation(candidate);
    playBubbleAudio(candidate, true, cached?.audioUrl);
  }, [
    bubbles,
    autoPlayDemoBubbles,
    playbackBlocked,
    audioUnlocked,
    missingRevision,
    translatedRevision,
    needsTranslation,
    getCachedTranslation,
    playBubbleAudio,
  ]);

  // Stop audio and clear timers on unmount
  useEffect(() => {
    return () => {
      stopAudio();
      if (audioRef.current) {
        audioRef.current.src = '';
        audioRef.current = null;
      }
      for (const timer of fadeTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      for (const timer of removeTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      fadeTimersRef.current.clear();
      removeTimersRef.current.clear();
    };
  }, [stopAudio]);

  const handleTapBubble = (bubble: SpeechBubbleItem) => {
    if (!audioUnlockedRef.current) {
      audioUnlockedRef.current = true;
      setAudioUnlocked(true);
    }

    if (!voiceEnabled || playbackBlocked) {
      return;
    }

    if (playingIdRef.current === bubble.id) {
      stopAudio();
      scheduleBubbleDismiss(bubble.id);
      return;
    }

    if (bubble.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX)) {
      autoHandledIdsRef.current.add(bubble.id);
    }

    if (needsTranslation(bubble) && preferredLanguage) {
      const cached = getCachedTranslation(bubble);
      if (cached) {
        playBubbleAudio(bubble, false, cached.audioUrl);
        return;
      }
      if (translatingIdRef.current === bubble.id) {
        return;
      }
      const cacheKey = getTranslationKey(bubble);
      if (!cacheKey) return;
      const speaker = bubble.speaker ?? 'priya';
      const token = playTokenRef.current + 1;
      stopAudio();
      playTokenRef.current = token;
      clearBubbleTimers(bubble.id);
      setTranslatingId(bubble.id);
      translatingIdRef.current = bubble.id;
      void translateAndSpeakMessage({
        text: bubble.text,
        targetLanguageCode: preferredLanguage,
        speaker,
      })
        .then((result) => {
          const dataUrl = `data:audio/wav;base64,${result.audioBase64}`;
          translatedBubbleCache.set(cacheKey, {
            text: result.translatedText,
            audioUrl: dataUrl,
          });
          setTranslatedRevision((n) => n + 1);
          if (translatingIdRef.current === bubble.id) {
            translatingIdRef.current = null;
            setTranslatingId(null);
          }
          if (
            playTokenRef.current !== token ||
            playbackBlockedRef.current ||
            !bubblesRef.current.some((b) => b.id === bubble.id)
          ) {
            if (bubblesRef.current.some((b) => b.id === bubble.id)) {
              scheduleBubbleDismiss(bubble.id);
            }
            return;
          }
          playBubbleAudio(bubble, false, dataUrl);
        })
        .catch(() => {
          if (translatingIdRef.current === bubble.id) {
            translatingIdRef.current = null;
            setTranslatingId(null);
          }
          if (bubblesRef.current.some((b) => b.id === bubble.id)) {
            scheduleBubbleDismiss(bubble.id);
          }
        });
      return;
    }

    if (!bubble.audioUrl || missingAudioUrls.has(bubble.audioUrl)) {
      return;
    }
    playBubbleAudio(bubble, false);
  };

  const stopEvent = (event: React.SyntheticEvent) => {
    event.stopPropagation();
  };

  const hasUsableAudio = (bubble: SpeechBubbleItem) =>
    voiceEnabled &&
    (needsTranslation(bubble) ||
      (Boolean(bubble.audioUrl) && !missingAudioUrls.has(bubble.audioUrl!)));

  const getDisplayText = (bubble: SpeechBubbleItem): string => {
    void translatedRevision;
    return getCachedTranslation(bubble)?.text ?? bubble.text;
  };

  const inRoomBubbles = bubbles.filter(
    (b): b is SpeechBubbleItem & { senderMemberId: string } =>
      b.senderMemberId !== null && inRoomMemberIds.has(b.senderMemberId),
  );
  const offRoomBubbles = bubbles.filter(
    (b) => b.senderMemberId === null || !inRoomMemberIds.has(b.senderMemberId),
  );
  const latestOffRoom =
    offRoomBubbles.length > 0 ? offRoomBubbles[offRoomBubbles.length - 1] : null;

  const hasVisibleNames = !hideAll && !hideNames && roomCharacters.length > 0;
  if (hideAll || (!hasVisibleNames && inRoomBubbles.length === 0 && !latestOffRoom)) {
    return null;
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {/* Floating character name labels anchored imperatively above each person */}
      {hasVisibleNames
        ? roomCharacters.map((char) => (
            <div
              key={`name-${char.memberId}`}
              ref={(el) => {
                if (el) {
                  nameElementsRef.current.set(char.memberId, el);
                } else {
                  nameElementsRef.current.delete(char.memberId);
                }
              }}
              className="pointer-events-none absolute top-0 left-0 bg-[#f6f2e8]/92 text-[#1d1b18] border border-[#1d1b18] shadow-[1px_1px_0_0_#1d1b18] px-1 py-[2px] font-pixel-display text-[6px] sm:text-[7px] leading-none uppercase whitespace-nowrap max-w-[72px] sm:max-w-[96px] truncate select-none"
              style={{ visibility: 'hidden' }}
            >
              {char.name}
            </div>
          ))
        : null}

      {/* In-room bubbles anchored imperatively above each sender */}
      {inRoomBubbles.map((bubble) => {
        const isPlaying = playingId === bubble.id;
        const isTranslating = translatingId === bubble.id;
        const isFading = Boolean(fadingIds[bubble.id]) && !isPlaying && !isTranslating;
        const showSpeaker = hasUsableAudio(bubble);
        const displayText = getDisplayText(bubble);
        return (
          <button
            key={bubble.id}
            data-speech-bubble="true"
            ref={(el) => {
              if (el) {
                bubbleElementsRef.current.set(bubble.senderMemberId, el);
              } else {
                bubbleElementsRef.current.delete(bubble.senderMemberId);
              }
            }}
            type="button"
            onPointerDown={stopEvent}
            onPointerUp={stopEvent}
            onClick={(e) => {
              e.stopPropagation();
              handleTapBubble(bubble);
            }}
            aria-label={`${bubble.senderName}: ${displayText}`}
            className={`pointer-events-auto absolute top-0 left-0 max-w-[184px] min-w-[84px] bg-[#fffdf7] text-[#1d1b18] border-2 border-[#1d1b18] shadow-[2px_2px_0_0_#1d1b18] px-2.5 py-1.5 text-left cursor-pointer transition-opacity duration-[450ms] ${
              isPlaying ? 'ring-2 ring-[#b93524]' : ''
            } ${isFading ? 'opacity-0' : 'opacity-100'}`}
            style={{ visibility: 'hidden' }}
          >
            <span className="flex items-start gap-1.5">
              <span className="font-pixel-body text-base leading-tight line-clamp-2 break-words flex-1 min-w-0">
                {displayText}
              </span>
              {showSpeaker ? (
                isPlaying ? (
                  <PixelSpeakerOffIcon className="w-3.5 h-3.5 text-[#b93524] shrink-0 mt-0.5" />
                ) : (
                  <PixelSpeakerOnIcon
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      isTranslating ? 'text-[#d9822b] animate-pulse' : 'text-[#575045]'
                    }`}
                  />
                )
              ) : null}
            </span>
            <span
              className="absolute left-1/2 -bottom-[7px] -translate-x-1/2 w-2.5 h-2.5 bg-[#fffdf7] border-r-2 border-b-2 border-[#1d1b18] rotate-45 pointer-events-none"
              aria-hidden="true"
            />
          </button>
        );
      })}

      {/* Off-room sender: single compact toast */}
      {latestOffRoom ? (
        <div className="absolute inset-x-0 top-[calc(max(10px,env(safe-area-inset-top))+90px)] px-3 flex justify-center">
          <button
            type="button"
            data-speech-bubble="true"
            onPointerDown={stopEvent}
            onPointerUp={stopEvent}
            onClick={(e) => {
              e.stopPropagation();
              handleTapBubble(latestOffRoom);
            }}
            aria-label={`${latestOffRoom.senderName}: ${getDisplayText(latestOffRoom)}`}
            className={`pointer-events-auto max-w-[300px] bg-[#f6f2e8] text-[#1d1b18] border-2 border-[#1d1b18] shadow-[2px_2px_0_0_#1d1b18] px-3 py-1.5 flex items-center gap-2 text-left cursor-pointer transition-opacity duration-[450ms] ${
              playingId === latestOffRoom.id ? 'ring-2 ring-[#b93524]' : ''
            } ${
              Boolean(fadingIds[latestOffRoom.id]) &&
              playingId !== latestOffRoom.id &&
              translatingId !== latestOffRoom.id
                ? 'opacity-0'
                : 'opacity-100'
            }`}
          >
            <div className="min-w-0 flex-1">
              <span className="font-pixel-display text-[6px] text-[#575045] uppercase block truncate leading-tight">
                {latestOffRoom.senderName}
              </span>
              <span className="font-pixel-body text-base text-[#1d1b18] leading-tight line-clamp-2 break-words block">
                {getDisplayText(latestOffRoom)}
              </span>
            </div>
            {hasUsableAudio(latestOffRoom) ? (
              playingId === latestOffRoom.id ? (
                <PixelSpeakerOffIcon className="w-4 h-4 text-[#b93524] shrink-0" />
              ) : (
                <PixelSpeakerOnIcon
                  className={`w-4 h-4 shrink-0 ${
                    translatingId === latestOffRoom.id
                      ? 'text-[#d9822b] animate-pulse'
                      : 'text-[#1d1b18]'
                  }`}
                />
              )
            ) : null}
          </button>
        </div>
      ) : null}
    </div>
  );
};
