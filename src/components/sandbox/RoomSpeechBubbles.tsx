import React, { useEffect, useRef, useState } from 'react';
import { RoomCharacter } from '../../types/family';
import { PixelSpeakerOffIcon, PixelSpeakerOnIcon } from '../pixel/PixelIcons';

export interface SpeechBubbleItem {
  id: string;
  senderKey: string;
  senderMemberId: string | null;
  senderName: string;
  text: string;
  audioUrl: string | null;
  createdAtMs: number;
}

const BUBBLE_LIFETIME_MS = 7000;
const BUBBLE_FADE_MS = 450;

interface RoomSpeechBubblesProps {
  bubbles: SpeechBubbleItem[];
  roomCharacters?: RoomCharacter[];
  inRoomMemberIds: Set<string>;
  bubbleElementsRef: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  nameElementsRef: React.MutableRefObject<Map<string, HTMLDivElement>>;
  hideNames?: boolean;
  hideAll?: boolean;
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
  onDismissBubble,
}) => {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [fadingIds, setFadingIds] = useState<Record<string, boolean>>({});

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playingIdRef = useRef<string | null>(null);
  playingIdRef.current = playingId;

  const fadeTimersRef = useRef<Map<string, number>>(new Map());
  const removeTimersRef = useRef<Map<string, number>>(new Map());
  const onDismissRef = useRef(onDismissBubble);
  onDismissRef.current = onDismissBubble;

  const clearBubbleTimers = (id: string) => {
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
  };

  const scheduleBubbleDismiss = (id: string) => {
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
  };

  const stopAudio = () => {
    const currentId = playingIdRef.current;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    playingIdRef.current = null;
    setPlayingId(null);
    return currentId;
  };

  // Start timers for newly arriving bubbles and clean up removed ones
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

    if (playingIdRef.current && !activeIds.has(playingIdRef.current)) {
      stopAudio();
    }

    for (const bubble of bubbles) {
      if (playingIdRef.current === bubble.id) continue;
      if (!removeTimersRef.current.has(bubble.id)) {
        scheduleBubbleDismiss(bubble.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubbles]);

  // Stop audio and clear timers on unmount
  useEffect(() => {
    return () => {
      stopAudio();
      for (const timer of fadeTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      for (const timer of removeTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      fadeTimersRef.current.clear();
      removeTimersRef.current.clear();
    };
  }, []);

  const handleTapBubble = (bubble: SpeechBubbleItem) => {
    if (!bubble.audioUrl) {
      return;
    }

    if (playingIdRef.current === bubble.id) {
      stopAudio();
      scheduleBubbleDismiss(bubble.id);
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

    const audio = new Audio(bubble.audioUrl);
    audioRef.current = audio;
    playingIdRef.current = bubble.id;
    setPlayingId(bubble.id);

    const finish = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      if (playingIdRef.current === bubble.id) {
        playingIdRef.current = null;
        setPlayingId(null);
        scheduleBubbleDismiss(bubble.id);
      }
    };

    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  };

  const stopEvent = (event: React.SyntheticEvent) => {
    event.stopPropagation();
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
              className="pointer-events-none absolute top-0 left-0 bg-[#f6f2e8]/95 text-[#1d1b18] border-2 border-[#1d1b18] shadow-[2px_2px_0_0_#1d1b18] px-1.5 py-[3px] font-pixel-display text-[8px] sm:text-[9px] leading-none uppercase whitespace-nowrap max-w-[96px] sm:max-w-[128px] truncate select-none"
              style={{ visibility: 'hidden' }}
            >
              {char.name}
            </div>
          ))
        : null}

      {/* In-room bubbles anchored imperatively above each sender */}
      {inRoomBubbles.map((bubble) => {
        const isPlaying = playingId === bubble.id;
        const isFading = Boolean(fadingIds[bubble.id]) && !isPlaying;
        return (
          <button
            key={bubble.id}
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
            aria-label={`${bubble.senderName}: ${bubble.text}`}
            className={`pointer-events-auto absolute top-0 left-0 max-w-[184px] min-w-[84px] bg-[#fffdf7] text-[#1d1b18] border-2 border-[#1d1b18] shadow-[2px_2px_0_0_#1d1b18] px-2.5 py-1.5 text-left cursor-pointer transition-opacity duration-[450ms] ${
              isPlaying ? 'ring-2 ring-[#b93524]' : ''
            } ${isFading ? 'opacity-0' : 'opacity-100'}`}
            style={{ visibility: 'hidden' }}
          >
            <span className="flex items-start gap-1.5">
              <span className="font-pixel-body text-base leading-tight line-clamp-2 break-words flex-1 min-w-0">
                {bubble.text}
              </span>
              {bubble.audioUrl ? (
                isPlaying ? (
                  <PixelSpeakerOffIcon className="w-3.5 h-3.5 text-[#b93524] shrink-0 mt-0.5" />
                ) : (
                  <PixelSpeakerOnIcon className="w-3.5 h-3.5 text-[#575045] shrink-0 mt-0.5" />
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
            onPointerDown={stopEvent}
            onPointerUp={stopEvent}
            onClick={(e) => {
              e.stopPropagation();
              handleTapBubble(latestOffRoom);
            }}
            aria-label={`${latestOffRoom.senderName}: ${latestOffRoom.text}`}
            className={`pointer-events-auto max-w-[300px] bg-[#f6f2e8] text-[#1d1b18] border-2 border-[#1d1b18] shadow-[2px_2px_0_0_#1d1b18] px-3 py-1.5 flex items-center gap-2 text-left cursor-pointer transition-opacity duration-[450ms] ${
              playingId === latestOffRoom.id ? 'ring-2 ring-[#b93524]' : ''
            } ${
              Boolean(fadingIds[latestOffRoom.id]) && playingId !== latestOffRoom.id
                ? 'opacity-0'
                : 'opacity-100'
            }`}
          >
            <div className="min-w-0 flex-1">
              <span className="font-pixel-display text-[8px] text-[#575045] uppercase block truncate leading-tight">
                {latestOffRoom.senderName}
              </span>
              <span className="font-pixel-body text-base text-[#1d1b18] leading-tight line-clamp-2 break-words block">
                {latestOffRoom.text}
              </span>
            </div>
            {latestOffRoom.audioUrl ? (
              playingId === latestOffRoom.id ? (
                <PixelSpeakerOffIcon className="w-4 h-4 text-[#b93524] shrink-0" />
              ) : (
                <PixelSpeakerOnIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
              )
            ) : null}
          </button>
        </div>
      ) : null}
    </div>
  );
};
