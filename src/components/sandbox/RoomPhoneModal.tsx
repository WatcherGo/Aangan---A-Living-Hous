import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  generateCallOpener,
  translateAndSpeakMessage,
} from '../../services/sarvamService';
import {
  buildTelHref,
  buildWhatsAppHref,
  FamilyMember,
  SARVAM_LANGUAGES,
} from '../../types/family';
import {
  buildDemoCallOpener,
  CallOpenerContent,
  formatCallBadge,
  formatCallLabel,
  getDaysSinceCall,
  getPreviewLocalizedGreeting,
  isCallOverdue,
} from '../../utils/callCadence';
import {
  PixelCloseIcon,
  PixelPhoneIcon,
  PixelSpeakerOffIcon,
  PixelSpeakerOnIcon,
  PixelWhatsAppIcon,
} from '../pixel/PixelIcons';

interface RoomPhoneModalProps {
  isOpen: boolean;
  members: FamilyMember[];
  isOwner: boolean;
  claimedMemberId: string | null;
  isDemo: boolean;
  voiceEnabled?: boolean;
  initialMemberId?: string | null;
  recentMessagesByMember?: Record<string, string[]>;
  recentMemoriesByMember?: Record<string, string[]>;
  onMarkCalled?: (member: FamilyMember) => Promise<void> | void;
  onAddNumber: (member: FamilyMember) => void;
  onClose: () => void;
}

function getLanguageShortLabel(code: FamilyMember['defaultLanguageCode']): string {
  const match = SARVAM_LANGUAGES.find((lang) => lang.code === code);
  if (!match) return code;
  return match.label.replace(/\s*\(India\)\s*/i, '');
}

export const RoomPhoneModal: React.FC<RoomPhoneModalProps> = ({
  isOpen,
  members,
  isOwner,
  claimedMemberId,
  isDemo,
  voiceEnabled = false,
  initialMemberId = null,
  recentMessagesByMember = {},
  recentMemoriesByMember = {},
  onMarkCalled,
  onAddNumber,
  onClose,
}) => {
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [openersByMember, setOpenersByMember] = useState<Record<string, CallOpenerContent>>({});
  const [loadingOpenerId, setLoadingOpenerId] = useState<string | null>(null);
  const [spokenByMember, setSpokenByMember] = useState<
    Record<string, { text: string; audioBase64?: string }>
  >({});
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [feedbackByMember, setFeedbackByMember] = useState<Record<string, string>>({});
  const [loggedNoticeId, setLoggedNoticeId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(true);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setPlayingAudioId(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAudio();
    };
  }, [stopAudio]);

  useEffect(() => {
    if (!isOpen) {
      stopAudio();
      setExpandedMemberId(null);
      setLoggedNoticeId(null);
      return;
    }
    if (initialMemberId && members.some((m) => m.id === initialMemberId)) {
      setExpandedMemberId(initialMemberId);
      const target = members.find((m) => m.id === initialMemberId);
      if (target) {
        setOpenersByMember((prev) => {
          if (prev[target.id]) return prev;
          return {
            ...prev,
            [target.id]: buildDemoCallOpener({
              member: target,
              recentMessages: recentMessagesByMember[target.id],
              recentMemories: recentMemoriesByMember[target.id],
            }),
          };
        });
      }
    }
  }, [isOpen, initialMemberId, members, recentMessagesByMember, recentMemoriesByMember, stopAudio]);

  const fetchAiOpener = useCallback(
    async (member: FamilyMember) => {
      if (!voiceEnabled) return;
      setLoadingOpenerId(member.id);
      setFeedbackByMember((prev) => ({ ...prev, [member.id]: '' }));
      try {
        const result = await generateCallOpener({
          memberName: member.name,
          relation: member.relation,
          targetLanguageCode: member.defaultLanguageCode,
          recentMessages: recentMessagesByMember[member.id],
          recentMemories: recentMemoriesByMember[member.id],
          lastCalledDaysAgo: getDaysSinceCall(member.lastCalledAt),
        });
        if (!mountedRef.current) return;
        setOpenersByMember((prev) => ({
          ...prev,
          [member.id]: {
            starters: result.starters,
            openerEn: result.openerEn,
            source: 'sarvam',
          },
        }));
        setSpokenByMember((prev) => {
          const next = { ...prev };
          delete next[member.id];
          return next;
        });
      } catch (err) {
        if (!mountedRef.current) return;
        const msg = err instanceof Error ? err.message : 'Could not refresh with Sarvam AI.';
        setFeedbackByMember((prev) => ({
          ...prev,
          [member.id]: msg,
        }));
      } finally {
        if (mountedRef.current) {
          setLoadingOpenerId((current) => (current === member.id ? null : current));
        }
      }
    },
    [voiceEnabled, recentMessagesByMember, recentMemoriesByMember],
  );

  const handleToggleOpener = (member: FamilyMember) => {
    if (expandedMemberId === member.id) {
      setExpandedMemberId(null);
      stopAudio();
      return;
    }

    setExpandedMemberId(member.id);
    const existing = openersByMember[member.id];
    if (!existing) {
      setOpenersByMember((prev) => ({
        ...prev,
        [member.id]: buildDemoCallOpener({
          member,
          recentMessages: recentMessagesByMember[member.id],
          recentMemories: recentMemoriesByMember[member.id],
        }),
      }));
      // Signed-in real houses auto-fetch live Sarvam starters; demo keeps quota safe until user taps AI Refresh
      if (!isDemo && voiceEnabled) {
        void fetchAiOpener(member);
      }
    }
  };

  const playBase64Wav = useCallback(
    (memberId: string, base64: string) => {
      stopAudio();
      const audio = new Audio(`data:audio/wav;base64,${base64}`);
      audioRef.current = audio;
      setPlayingAudioId(memberId);
      audio.onended = () => {
        if (mountedRef.current) setPlayingAudioId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        if (mountedRef.current) {
          setPlayingAudioId(null);
          setFeedbackByMember((prev) => ({
            ...prev,
            [memberId]: 'Audio playback failed on this device.',
          }));
        }
        audioRef.current = null;
      };
      void audio.play().catch(() => {
        if (mountedRef.current) {
          setPlayingAudioId(null);
          setFeedbackByMember((prev) => ({
            ...prev,
            [memberId]: 'Tap again to allow audio playback.',
          }));
        }
        audioRef.current = null;
      });
    },
    [stopAudio],
  );

  const handleHearOpener = async (member: FamilyMember) => {
    if (playingAudioId === member.id) {
      stopAudio();
      return;
    }

    const cached = spokenByMember[member.id];
    if (cached?.audioBase64) {
      playBase64Wav(member.id, cached.audioBase64);
      return;
    }

    const currentOpener =
      openersByMember[member.id] ??
      buildDemoCallOpener({
        member,
        recentMessages: recentMessagesByMember[member.id],
        recentMemories: recentMemoriesByMember[member.id],
      });

    if (!voiceEnabled) {
      const preview = getPreviewLocalizedGreeting(member.defaultLanguageCode);
      setSpokenByMember((prev) => ({
        ...prev,
        [member.id]: { text: preview || currentOpener.openerEn },
      }));
      setFeedbackByMember((prev) => ({
        ...prev,
        [member.id]: 'Sign up to hear Sarvam Bulbul voice audio.',
      }));
      return;
    }

    setLoadingAudioId(member.id);
    setFeedbackByMember((prev) => ({ ...prev, [member.id]: '' }));
    try {
      const result = await translateAndSpeakMessage({
        text: currentOpener.openerEn,
        targetLanguageCode: member.defaultLanguageCode,
        speaker: member.voiceSpeaker,
      });
      if (!mountedRef.current) return;
      setSpokenByMember((prev) => ({
        ...prev,
        [member.id]: {
          text: result.translatedText,
          audioBase64: result.audioBase64,
        },
      }));
      playBase64Wav(member.id, result.audioBase64);
    } catch (err) {
      if (!mountedRef.current) return;
      const preview = getPreviewLocalizedGreeting(member.defaultLanguageCode);
      if (preview) {
        setSpokenByMember((prev) => ({
          ...prev,
          [member.id]: { text: preview },
        }));
      }
      setFeedbackByMember((prev) => ({
        ...prev,
        [member.id]: err instanceof Error ? err.message : 'Could not synthesize opener audio.',
      }));
    } finally {
      if (mountedRef.current) {
        setLoadingAudioId((current) => (current === member.id ? null : current));
      }
    }
  };

  const handleCallLogged = (member: FamilyMember) => {
    setLoggedNoticeId(member.id);
    void Promise.resolve(onMarkCalled?.(member)).catch(() => {
      // Ignore non-fatal call log failures so dialing is never blocked
    });
  };

  if (!isOpen) return null;

  const stopEvent = (event: React.SyntheticEvent) => {
    event.stopPropagation();
  };

  const sortedMembers = [...members].sort((a, b) => {
    const aDays = getDaysSinceCall(a.lastCalledAt);
    const bDays = getDaysSinceCall(b.lastCalledAt);
    const aScore = aDays === null ? 10000 : aDays;
    const bScore = bDays === null ? 10000 : bDays;
    return bScore - aScore;
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1d1b18]/60 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Family telephone"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onPointerUp={stopEvent}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        onPointerDown={stopEvent}
        onPointerUp={stopEvent}
        onClick={stopEvent}
        className="w-full sm:max-w-md bg-[#f6f2e8] border-t-2 border-x-2 sm:border-2 border-[#1d1b18] sm:shadow-[5px_5px_0_#1d1b18] max-h-[82dvh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b-2 border-[#1d1b18] bg-[#eae4d3] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <PixelPhoneIcon className="w-4 h-4 text-[#b93524] shrink-0" />
            <h2 className="font-pixel-display text-[11px] text-[#1d1b18] uppercase truncate">
              FAMILY PHONE
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close family phone"
            className="pixel-btn-surface min-h-[34px] min-w-[34px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer shrink-0"
          >
            <PixelCloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3">
          {isDemo ? (
            <div className="bg-[#f4e4bc] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-snug text-[#1d1b18]">
              Demo preview: try <strong>Before you call</strong> starters and log a call below. Phone numbers stay private to signed-in houses.
            </div>
          ) : null}

          {sortedMembers.length === 0 ? (
            <p className="font-pixel-body text-xl text-[#575045] text-center py-4">
              No family members yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {sortedMembers.map((member) => {
                const telHref = isDemo ? null : buildTelHref(member.phoneNumber);
                const waHref = isDemo ? null : buildWhatsAppHref(member.phoneNumber);
                const canEdit = !isDemo && (isOwner || member.id === claimedMemberId);
                const overdue = isCallOverdue(member.lastCalledAt);
                const daysSince = getDaysSinceCall(member.lastCalledAt);
                const cadenceBadge = formatCallBadge(member.lastCalledAt);
                const cadenceLabel = formatCallLabel(member.lastCalledAt);
                const langShort = getLanguageShortLabel(member.defaultLanguageCode);
                const isExpanded = expandedMemberId === member.id;
                const opener = openersByMember[member.id];
                const spoken = spokenByMember[member.id];
                const feedback = feedbackByMember[member.id];
                const isLoadingOpener = loadingOpenerId === member.id;
                const isLoadingAudio = loadingAudioId === member.id;
                const isPlayingAudio = playingAudioId === member.id;

                const badgeClass =
                  daysSince === 0
                    ? 'bg-[#3e7c67] text-[#f6f2e8]'
                    : overdue
                      ? 'bg-[#b93524] text-[#f6f2e8]'
                      : 'bg-[#d5cdba] text-[#1d1b18]';

                return (
                  <li
                    key={member.id}
                    className="bg-white border-2 border-[#1d1b18] p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 font-pixel-display text-xs text-[#f6f2e8]"
                          style={{ backgroundColor: member.badgeColor }}
                          aria-hidden="true"
                        >
                          {member.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-pixel-display text-[10px] text-[#1d1b18] uppercase truncate">
                              {member.name}
                            </span>
                            <span
                              className={`border border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[7px] leading-none whitespace-nowrap ${badgeClass}`}
                              title={cadenceLabel}
                            >
                              {cadenceBadge}
                            </span>
                          </div>
                          <span className="font-pixel-body text-lg leading-none text-[#575045] truncate">
                            {member.relation} · {langShort}
                          </span>
                        </div>
                      </div>

                      {!isDemo && telHref && waHref ? null : isDemo ? null : canEdit ? (
                        <button
                          type="button"
                          onClick={() => onAddNumber(member)}
                          className="pixel-btn-surface min-h-[34px] px-2 border-2 border-[#1d1b18] font-pixel-display text-[7px] text-[#1d1b18] whitespace-nowrap cursor-pointer shrink-0"
                        >
                          Add number
                        </button>
                      ) : (
                        <span className="font-pixel-body text-base text-[#575045] shrink-0">
                          No number
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleOpener(member)}
                      aria-expanded={isExpanded}
                      className={`w-full min-h-[36px] px-2.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] uppercase flex items-center justify-between cursor-pointer ${
                        isExpanded
                          ? 'bg-[#1d1b18] text-[#f6f2e8]'
                          : 'bg-[#eae4d3] text-[#1d1b18] hover:bg-[#dfd7c2]'
                      }`}
                    >
                      <span>BEFORE YOU CALL</span>
                      <span aria-hidden="true">{isExpanded ? 'HIDE' : 'OPENERS'}</span>
                    </button>

                    {isExpanded && opener ? (
                      <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-pixel-display text-[7px] text-[#575045] uppercase">
                            {opener.source === 'sarvam'
                              ? 'SARVAM-105B STARTERS'
                              : 'SUGGESTED STARTERS'}
                          </span>
                          {voiceEnabled ? (
                            <button
                              type="button"
                              onClick={() => void fetchAiOpener(member)}
                              disabled={isLoadingOpener}
                              className="font-pixel-display text-[7px] text-[#3d6b8e] underline cursor-pointer disabled:opacity-50"
                            >
                              {isLoadingOpener ? 'THINKING...' : 'AI REFRESH'}
                            </button>
                          ) : null}
                        </div>

                        <ul className="flex flex-col gap-1 pl-3.5 list-disc font-pixel-body text-lg leading-tight text-[#1d1b18]">
                          {opener.starters.map((line, idx) => (
                            <li key={`${member.id}-starter-${idx}`}>{line}</li>
                          ))}
                        </ul>

                        <div className="bg-white border border-[#1d1b18] p-2 flex flex-col gap-1.5">
                          <span className="font-pixel-display text-[7px] text-[#575045] uppercase">
                            OPENING LINE
                          </span>
                          <p className="font-pixel-body text-lg leading-snug text-[#1d1b18]">
                            “{opener.openerEn}”
                          </p>
                          {spoken?.text ? (
                            <p className="font-pixel-body text-lg leading-snug text-[#3e7c67] border-t border-[#d5cdba] pt-1">
                              {spoken.text}
                            </p>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void handleHearOpener(member)}
                            disabled={isLoadingAudio}
                            className="pixel-btn-surface min-h-[34px] px-2.5 border-2 border-[#1d1b18] flex items-center justify-center gap-1.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer disabled:opacity-60"
                          >
                            {isPlayingAudio ? (
                              <PixelSpeakerOffIcon className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <PixelSpeakerOnIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {isLoadingAudio
                                ? 'TRANSLATING...'
                                : isPlayingAudio
                                  ? 'STOP AUDIO'
                                  : `HEAR IN ${langShort.toUpperCase()}`}
                            </span>
                          </button>
                        </div>

                        {feedback ? (
                          <p className="font-pixel-body text-base leading-snug text-[#8a3a22]">
                            {feedback}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {!isDemo && telHref && waHref ? (
                      <div className="flex flex-col gap-1.5">
                        <span className="font-pixel-body text-base leading-none text-[#575045] truncate">
                          {member.phoneNumber} · {cadenceLabel}
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <a
                            href={telHref}
                            onClick={() => handleCallLogged(member)}
                            className="pixel-btn-primary min-h-[42px] px-2.5 flex items-center justify-center gap-1.5 font-pixel-display text-[9px] text-[#1d1b18] no-underline"
                          >
                            <PixelPhoneIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>CALL</span>
                          </a>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleCallLogged(member)}
                            className="min-h-[42px] px-2.5 bg-[#3e7c67] border-2 border-[#1d1b18] shadow-[inset_-2px_-2px_0_#2b5748,inset_2px_2px_0_#59a087] flex items-center justify-center gap-1.5 font-pixel-display text-[9px] text-[#f6f2e8] no-underline"
                          >
                            <PixelWhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>WHATSAPP</span>
                          </a>
                        </div>
                      </div>
                    ) : isDemo ? (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="font-pixel-body text-base text-[#575045]">
                          {loggedNoticeId === member.id ? 'Logged! Nice check-in.' : cadenceLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCallLogged(member)}
                          className="pixel-btn-primary min-h-[36px] px-3 flex items-center gap-1.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
                        >
                          <PixelPhoneIcon className="w-3 h-3 shrink-0" />
                          <span>{daysSince === 0 ? 'CALLED AGAIN' : 'LOG CALL'}</span>
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
