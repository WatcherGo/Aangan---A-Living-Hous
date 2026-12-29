import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import {
  generateCallOpener,
  translateAndSpeakMessage,
} from '../../services/sarvamService';
import { formatMessageTime } from '../../types/chat';
import {
  buildTelHref,
  buildWhatsAppHref,
  FamilyMember,
  getDemoDialerNumber,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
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
  claimAudioChannel,
  releaseAudioChannel,
} from '../../utils/roomAudioController';
import {
  PixelChatNavIcon,
  PixelCloseIcon,
  PixelMicIcon,
  PixelPhoneIcon,
  PixelSpeakerOffIcon,
  PixelSpeakerOnIcon,
  PixelWhatsAppIcon,
} from '../pixel/PixelIcons';

export interface VoiceNoteItem {
  id: string;
  memberId: string;
  memberName: string;
  speaker: 'priya' | 'shubh';
  languageCode: SarvamLanguageCode;
  originalText: string;
  translatedText: string;
  createdAtIso: string;
  audioUrl?: string | null;
  audioBase64?: string;
}

export type RoomPhoneTab = 'inbox' | 'directory';

interface RoomPhoneModalProps {
  isOpen: boolean;
  members: FamilyMember[];
  isOwner: boolean;
  claimedMemberId: string | null;
  isDemo: boolean;
  voiceEnabled?: boolean;
  audioMuted?: boolean;
  initialTab?: RoomPhoneTab | null;
  initialMemberId?: string | null;
  recentMessagesByMember?: Record<string, string[]>;
  recentMemoriesByMember?: Record<string, string[]>;
  voiceNotes?: VoiceNoteItem[];
  heardVoiceNoteIds?: Set<string>;
  onMarkVoiceNoteHeard?: (noteId: string) => void;
  onLeaveVoiceNote?: (member: FamilyMember) => void;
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
  audioMuted = false,
  initialTab = null,
  initialMemberId = null,
  recentMessagesByMember = {},
  recentMemoriesByMember = {},
  voiceNotes = [],
  heardVoiceNoteIds,
  onMarkVoiceNoteHeard,
  onLeaveVoiceNote,
  onMarkCalled,
  onAddNumber,
  onClose,
}) => {
  const { t, language } = useI18n();
  const [translateTargetLang, setTranslateTargetLang] = useState<SarvamLanguageCode>(language);
  const [activeTab, setActiveTab] = useState<RoomPhoneTab>('inbox');
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [openersByMember, setOpenersByMember] = useState<Record<string, CallOpenerContent>>({});
  const [loadingOpenerId, setLoadingOpenerId] = useState<string | null>(null);
  const [spokenByMember, setSpokenByMember] = useState<
    Record<string, { text: string; audioBase64?: string }>
  >({});
  const [myLangOpenerByMember, setMyLangOpenerByMember] = useState<
    Record<string, { lang: SarvamLanguageCode; text: string; audioBase64?: string }>
  >({});
  const [translatingOpenerId, setTranslatingOpenerId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [feedbackByMember, setFeedbackByMember] = useState<Record<string, string>>({});
  const [loggedNotice, setLoggedNotice] = useState<{
    memberId: string;
    kind: 'dialer' | 'whatsapp' | 'demo';
  } | null>(null);
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  const [loadingNoteId, setLoadingNoteId] = useState<string | null>(null);
  const [translatingNoteId, setTranslatingNoteId] = useState<string | null>(null);
  const [translatedNoteById, setTranslatedNoteById] = useState<
    Record<string, { lang: SarvamLanguageCode; text: string; audioBase64?: string }>
  >({});
  const [playingNoteId, setPlayingNoteId] = useState<string | null>(null);
  const [noteFeedback, setNoteFeedback] = useState<string | null>(null);
  const [cachedNoteAudio, setCachedNoteAudio] = useState<Record<string, string>>({});

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(true);

  const stopAudio = useCallback(() => {
    releaseAudioChannel('phone-modal');
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setPlayingAudioId(null);
    setPlayingNoteId(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAudio();
    };
  }, [stopAudio]);

  useEffect(() => {
    if (audioMuted) {
      stopAudio();
    }
  }, [audioMuted, stopAudio]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') {
        stopAudio();
      }
    };
    const handleHide = () => stopAudio();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleHide);
    };
  }, [stopAudio]);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;

    if (!isOpen) {
      stopAudio();
      setExpandedMemberId(null);
      setExpandedNoteId(null);
      setLoggedNotice(null);
      setNoteFeedback(null);
      return;
    }

    if (wasOpen) {
      return;
    }

    const hasUnheard = voiceNotes.some((n) => !heardVoiceNoteIds?.has(n.id));
    if (initialTab) {
      setActiveTab(initialTab);
    } else if (initialMemberId) {
      setActiveTab('directory');
    } else if (hasUnheard) {
      setActiveTab('inbox');
    } else {
      setActiveTab('directory');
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
  }, [
    isOpen,
    initialTab,
    initialMemberId,
    members,
    recentMessagesByMember,
    recentMemoriesByMember,
    stopAudio,
    voiceNotes,
    heardVoiceNoteIds,
  ]);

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
      claimAudioChannel('phone-modal', stopAudio);
      const audio = new Audio(`data:audio/wav;base64,${base64}`);
      audioRef.current = audio;
      setPlayingAudioId(memberId);
      audio.onended = () => {
        releaseAudioChannel('phone-modal');
        if (mountedRef.current) setPlayingAudioId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        releaseAudioChannel('phone-modal');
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
        releaseAudioChannel('phone-modal');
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

    if (audioMuted) {
      setFeedbackByMember((prev) => ({
        ...prev,
        [member.id]: t('phone.mutedHint'),
      }));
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

  const playNoteSource = useCallback(
    (noteId: string, source: string) => {
      stopAudio();
      claimAudioChannel('phone-modal', stopAudio);
      const audio = new Audio(source);
      audioRef.current = audio;
      setPlayingNoteId(noteId);
      audio.onended = () => {
        releaseAudioChannel('phone-modal');
        if (mountedRef.current) setPlayingNoteId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        releaseAudioChannel('phone-modal');
        if (mountedRef.current) {
          setPlayingNoteId(null);
          setNoteFeedback('Audio playback failed on this device.');
        }
        audioRef.current = null;
      };
      void audio.play().catch(() => {
        releaseAudioChannel('phone-modal');
        if (mountedRef.current) {
          setPlayingNoteId(null);
          setNoteFeedback('Tap again to allow audio playback.');
        }
        audioRef.current = null;
      });
    },
    [stopAudio],
  );

  const handleOpenVoiceNote = (note: VoiceNoteItem) => {
    onMarkVoiceNoteHeard?.(note.id);
    setNoteFeedback(null);
    setExpandedNoteId((prev) => (prev === note.id ? null : note.id));
  };

  const handlePlayVoiceNote = async (note: VoiceNoteItem) => {
    onMarkVoiceNoteHeard?.(note.id);
    setExpandedNoteId(note.id);
    setNoteFeedback(null);

    if (playingNoteId === note.id) {
      stopAudio();
      return;
    }

    if (audioMuted) {
      stopAudio();
      setNoteFeedback(t('phone.mutedHint'));
      return;
    }

    const savedSrc =
      note.audioUrl ||
      (note.audioBase64 ? `data:audio/wav;base64,${note.audioBase64}` : null) ||
      (cachedNoteAudio[note.id] ? `data:audio/wav;base64,${cachedNoteAudio[note.id]}` : null);

    if (savedSrc) {
      playNoteSource(note.id, savedSrc);
      return;
    }

    if (!voiceEnabled) {
      setNoteFeedback(t('phone.signUpVoiceNote'));
      return;
    }

    const textToSpeak = (note.translatedText || note.originalText).trim();
    if (!textToSpeak) return;

    setLoadingNoteId(note.id);
    try {
      const result = await translateAndSpeakMessage({
        text: textToSpeak,
        targetLanguageCode: note.languageCode,
        speaker: note.speaker,
      });
      if (!mountedRef.current) return;
      setCachedNoteAudio((prev) => ({ ...prev, [note.id]: result.audioBase64 }));
      playNoteSource(note.id, `data:audio/wav;base64,${result.audioBase64}`);
    } catch (err) {
      if (!mountedRef.current) return;
      setNoteFeedback(
        err instanceof Error ? err.message : 'Could not play voice note right now.',
      );
    } finally {
      if (mountedRef.current) {
        setLoadingNoteId((cur) => (cur === note.id ? null : cur));
      }
    }
  };

  const handleTranslateNoteToMyLang = async (note: VoiceNoteItem) => {
    onMarkVoiceNoteHeard?.(note.id);
    setExpandedNoteId(note.id);
    setNoteFeedback(null);

    const targetLang = translateTargetLang;
    const cacheKey = `${note.id}:${targetLang}`;
    const existing = translatedNoteById[cacheKey];
    if (existing) {
      if (existing.audioBase64 && !audioMuted) {
        playNoteSource(note.id, `data:audio/wav;base64,${existing.audioBase64}`);
      }
      return;
    }

    if (!voiceEnabled) {
      setNoteFeedback(t('phone.signUpTranslate'));
      return;
    }

    const sourceText = (note.originalText || note.translatedText).trim();
    if (!sourceText) return;

    setTranslatingNoteId(note.id);
    try {
      const result = await translateAndSpeakMessage({
        text: sourceText,
        targetLanguageCode: targetLang,
        speaker: note.speaker,
      });
      if (!mountedRef.current) return;
      setTranslatedNoteById((prev) => ({
        ...prev,
        [cacheKey]: {
          lang: targetLang,
          text: result.translatedText,
          audioBase64: result.audioBase64,
        },
      }));
      if (!audioMuted && result.audioBase64) {
        playNoteSource(note.id, `data:audio/wav;base64,${result.audioBase64}`);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setNoteFeedback(
        err instanceof Error ? err.message : 'Could not translate voice note right now.',
      );
    } finally {
      if (mountedRef.current) {
        setTranslatingNoteId((cur) => (cur === note.id ? null : cur));
      }
    }
  };

  const handleTranslateOpenerToMyLang = async (member: FamilyMember) => {
    const targetLang = translateTargetLang;
    const cacheKey = `${member.id}:${targetLang}`;
    const existing = myLangOpenerByMember[cacheKey];
    if (existing) {
      if (existing.audioBase64 && !audioMuted) {
        playBase64Wav(member.id, existing.audioBase64);
      }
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
      const preview = getPreviewLocalizedGreeting(targetLang);
      if (preview) {
        setMyLangOpenerByMember((prev) => ({
          ...prev,
          [cacheKey]: { lang: targetLang, text: preview },
        }));
      }
      setFeedbackByMember((prev) => ({
        ...prev,
        [member.id]: t('phone.signUpTranslate'),
      }));
      return;
    }

    setTranslatingOpenerId(member.id);
    setFeedbackByMember((prev) => ({ ...prev, [member.id]: '' }));
    try {
      const result = await translateAndSpeakMessage({
        text: currentOpener.openerEn,
        targetLanguageCode: targetLang,
        speaker: member.voiceSpeaker,
      });
      if (!mountedRef.current) return;
      setMyLangOpenerByMember((prev) => ({
        ...prev,
        [cacheKey]: {
          lang: targetLang,
          text: result.translatedText,
          audioBase64: result.audioBase64,
        },
      }));
      if (!audioMuted && result.audioBase64) {
        playBase64Wav(member.id, result.audioBase64);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setFeedbackByMember((prev) => ({
        ...prev,
        [member.id]: err instanceof Error ? err.message : 'Could not translate opening line.',
      }));
    } finally {
      if (mountedRef.current) {
        setTranslatingOpenerId((cur) => (cur === member.id ? null : cur));
      }
    }
  };

  const resolveMemberForNote = (note: VoiceNoteItem): FamilyMember | null => {
    return (
      members.find((m) => m.id === note.memberId) ??
      members.find((m) => m.name.toLowerCase() === note.memberName.toLowerCase()) ??
      null
    );
  };

  const handleCallLogged = (member: FamilyMember, kind: 'dialer' | 'whatsapp' | 'demo') => {
    setLoggedNotice({ memberId: member.id, kind });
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
        className="w-full sm:max-w-md bg-[#f6f2e8] border-t-2 border-x-2 sm:border-2 border-[#1d1b18] sm:shadow-[5px_5px_0_#1d1b18] max-h-[min(86dvh,calc(var(--app-vvh,100dvh)-16px))] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b-2 border-[#1d1b18] bg-[#eae4d3] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {activeTab === 'inbox' ? (
              <PixelSpeakerOnIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
            ) : (
              <PixelPhoneIcon className="w-4 h-4 text-[#3e7c67] shrink-0" />
            )}
            <h2 className="font-pixel-display text-[11px] text-[#1d1b18] uppercase truncate">
              {t('phone.modalTitle')}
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

        {/* Two clear tabs separating incoming voice notes from outgoing phone calls */}
        <div
          role="tablist"
          aria-label={t('phone.modalTitle')}
          className="grid grid-cols-2 border-b-2 border-[#1d1b18] shrink-0 bg-[#d5cdba]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inbox'}
            onClick={() => {
              stopAudio();
              setActiveTab('inbox');
            }}
            className={`min-h-[42px] px-2 flex items-center justify-center gap-1.5 font-pixel-display text-[8px] uppercase cursor-pointer border-r-2 border-[#1d1b18] ${
              activeTab === 'inbox'
                ? 'bg-[#f4b41b] text-[#1d1b18]'
                : 'bg-[#eae4d3] text-[#575045] hover:bg-[#f6f2e8]'
            }`}
          >
            <PixelSpeakerOnIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{t('phone.tabInbox')}</span>
            {voiceNotes.filter((n) => !heardVoiceNoteIds?.has(n.id)).length > 0 ? (
              <span className="bg-[#1d1b18] text-[#f4b41b] px-1 py-[1px] font-pixel-display text-[6px] leading-none shrink-0">
                {voiceNotes.filter((n) => !heardVoiceNoteIds?.has(n.id)).length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'directory'}
            onClick={() => {
              stopAudio();
              setActiveTab('directory');
            }}
            className={`min-h-[42px] px-2 flex items-center justify-center gap-1.5 font-pixel-display text-[8px] uppercase cursor-pointer ${
              activeTab === 'directory'
                ? 'bg-[#3e7c67] text-[#f6f2e8]'
                : 'bg-[#eae4d3] text-[#575045] hover:bg-[#f6f2e8]'
            }`}
          >
            <PixelPhoneIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{t('phone.tabDirectory')}</span>
          </button>
        </div>

        <div
          onFocusCapture={(e) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
              requestAnimationFrame(() => target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
            }
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3"
        >
          {activeTab === 'inbox' ? (
            <section
              role="tabpanel"
              aria-label={t('phone.voiceNotes')}
              className="flex flex-col gap-2.5"
            >
              <div className="bg-[#fff6d0] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-base leading-snug text-[#1d1b18]">
                {t('phone.inboxHint')}
              </div>

              <div className="flex items-center gap-2 bg-[#f6f2e8] border-2 border-[#1d1b18] px-2.5 py-1.5">
                <label
                  htmlFor="phone-inbox-translate-lang"
                  className="font-pixel-display text-[7px] text-[#575045] uppercase shrink-0"
                >
                  {t('phone.translateToLabel')}
                </label>
                <select
                  id="phone-inbox-translate-lang"
                  aria-label={t('phone.translateToLabel')}
                  value={translateTargetLang}
                  onChange={(event) =>
                    setTranslateTargetLang(event.target.value as SarvamLanguageCode)
                  }
                  className="min-h-[32px] flex-1 min-w-0 bg-white border-2 border-[#1d1b18] px-1.5 font-pixel-body text-base text-[#1d1b18]"
                >
                  {SARVAM_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.code === 'en-IN'
                        ? lang.label
                        : `${lang.label} (${lang.nativeLabel})`}
                    </option>
                  ))}
                </select>
              </div>

              {noteFeedback ? (
                <p className="font-pixel-body text-base leading-snug text-[#8a3a22] bg-[#fffdf7] border-2 border-[#1d1b18] px-2.5 py-1.5">
                  {noteFeedback}
                </p>
              ) : null}

              {voiceNotes.length === 0 ? (
                <p className="font-pixel-body text-xl text-[#575045] text-center py-4">
                  {t('phone.noVoiceNotes')}
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {voiceNotes.map((note) => {
                    const isUnheard = !heardVoiceNoteIds?.has(note.id);
                    const isExpandedNote = expandedNoteId === note.id;
                    const isNotePlaying = playingNoteId === note.id;
                    const isNoteLoading = loadingNoteId === note.id;
                    const isTranslatingNote = translatingNoteId === note.id;
                    const translatedEntry =
                      translatedNoteById[`${note.id}:${translateTargetLang}`] ?? null;
                    const noteMember = resolveMemberForNote(note);
                    const timeLabel = formatMessageTime(note.createdAtIso);
                    return (
                      <li
                        key={note.id}
                        className={`bg-white border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2 ${
                          isUnheard ? 'ring-2 ring-[#f4b41b]' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenVoiceNote(note)}
                          aria-expanded={isExpandedNote}
                          className="w-full text-left flex flex-col gap-1 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase truncate">
                                {note.memberName}
                              </span>
                              {isUnheard ? (
                                <span className="bg-[#f4b41b] text-[#1d1b18] border border-[#1d1b18] px-1 py-[1px] font-pixel-display text-[6px] uppercase shrink-0">
                                  {t('phone.newBadge')}
                                </span>
                              ) : null}
                            </div>
                            {timeLabel ? (
                              <span className="font-pixel-body text-sm text-[#575045] shrink-0">
                                {timeLabel}
                              </span>
                            ) : null}
                          </div>
                          <p
                            className={`font-pixel-body text-lg leading-snug text-[#1d1b18] ${
                              isExpandedNote ? '' : 'line-clamp-2'
                            }`}
                          >
                            {note.translatedText || note.originalText}
                          </p>
                          {isExpandedNote &&
                          note.originalText &&
                          note.translatedText &&
                          note.originalText.trim() !== note.translatedText.trim() ? (
                            <p className="font-pixel-body text-base leading-snug text-[#575045] border-t border-[#eae4d3] pt-1">
                              {note.originalText}
                            </p>
                          ) : null}
                        </button>

                        {translatedEntry ? (
                          <div className="bg-[#eef6f2] border border-[#3e7c67] px-2 py-1.5 flex flex-col gap-0.5">
                            <span className="font-pixel-display text-[6px] text-[#3e7c67] uppercase">
                              {t('phone.translatedLabel', {
                                lang: getLanguageShortLabel(translatedEntry.lang).toUpperCase(),
                              })}
                            </span>
                            <p className="font-pixel-body text-lg leading-snug text-[#1d1b18]">
                              {translatedEntry.text}
                            </p>
                          </div>
                        ) : null}

                        <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => void handlePlayVoiceNote(note)}
                            disabled={isNoteLoading}
                            className="min-h-[34px] px-2.5 bg-[#f4b41b] border-2 border-[#1d1b18] shadow-[2px_2px_0_#1d1b18] flex items-center justify-center gap-1 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer disabled:opacity-60"
                          >
                            {isNotePlaying ? (
                              <PixelSpeakerOffIcon className="w-3 h-3 shrink-0" />
                            ) : (
                              <PixelSpeakerOnIcon className="w-3 h-3 shrink-0" />
                            )}
                            <span>
                              {isNoteLoading
                                ? t('phone.loadingVoice')
                                : isNotePlaying
                                  ? t('phone.stop')
                                  : t('phone.play')}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleTranslateNoteToMyLang(note)}
                            disabled={isTranslatingNote}
                            className="pixel-btn-surface min-h-[34px] px-2.5 border-2 border-[#1d1b18] flex items-center justify-center gap-1 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer disabled:opacity-60"
                          >
                            <span>
                              {isTranslatingNote
                                ? t('phone.translating')
                                : t('phone.translateBtn')}
                            </span>
                          </button>

                          {onLeaveVoiceNote && noteMember ? (
                            <button
                              type="button"
                              onClick={() => {
                                stopAudio();
                                onClose();
                                onLeaveVoiceNote(noteMember);
                              }}
                              className="pixel-btn-surface min-h-[34px] px-2.5 border-2 border-[#1d1b18] flex items-center justify-center gap-1 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer"
                            >
                              <PixelMicIcon className="w-3 h-3 shrink-0" />
                              <span>{t('phone.leaveNote')}</span>
                            </button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : (
            <section
              role="tabpanel"
              aria-label={t('phone.tabDirectory')}
              className="flex flex-col gap-2.5"
            >
              <div className="bg-[#e8f2ee] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-base leading-snug text-[#1d1b18]">
                {isDemo ? t('phone.directoryHintDemo') : t('phone.directoryHintReal')}
              </div>

              {sortedMembers.length === 0 ? (
                <p className="font-pixel-body text-xl text-[#575045] text-center py-4">
                  {t('phone.noMembers')}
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
                    const myLangOpener =
                      myLangOpenerByMember[`${member.id}:${translateTargetLang}`] ?? null;
                    const feedback = feedbackByMember[member.id];
                    const isLoadingOpener = loadingOpenerId === member.id;
                    const isLoadingAudio = loadingAudioId === member.id;
                    const isTranslatingOpener = translatingOpenerId === member.id;
                    const isPlayingAudio = playingAudioId === member.id;
                    const memberLogged =
                      loggedNotice?.memberId === member.id ? loggedNotice.kind : null;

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
                              {t('phone.addNumber')}
                            </button>
                          ) : (
                            <span className="font-pixel-body text-base text-[#575045] shrink-0">
                              {t('phone.noNumber')}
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
                          <span>{t('phone.beforeYouCall')}</span>
                          <span aria-hidden="true">
                            {isExpanded ? t('phone.hide') : t('phone.openers')}
                          </span>
                        </button>

                        {isExpanded && opener ? (
                          <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-pixel-display text-[7px] text-[#575045] uppercase">
                                {opener.source === 'sarvam'
                                  ? t('phone.sarvamStarters')
                                  : t('phone.suggestedStarters')}
                              </span>
                              {voiceEnabled ? (
                                <button
                                  type="button"
                                  onClick={() => void fetchAiOpener(member)}
                                  disabled={isLoadingOpener}
                                  className="font-pixel-display text-[7px] text-[#3d6b8e] underline cursor-pointer disabled:opacity-50"
                                >
                                  {isLoadingOpener ? t('phone.thinking') : t('phone.aiRefresh')}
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
                                {t('phone.openingLine')}
                              </span>
                              <p className="font-pixel-body text-lg leading-snug text-[#1d1b18]">
                                “{opener.openerEn}”
                              </p>
                              {spoken?.text ? (
                                <p className="font-pixel-body text-lg leading-snug text-[#3e7c67] border-t border-[#d5cdba] pt-1">
                                  {spoken.text}
                                </p>
                              ) : null}
                              {myLangOpener?.text ? (
                                <div className="bg-[#eef6f2] border border-[#3e7c67] px-2 py-1 flex flex-col gap-0.5">
                                  <span className="font-pixel-display text-[6px] text-[#3e7c67] uppercase">
                                    {t('phone.translatedLabel', {
                                      lang: getLanguageShortLabel(myLangOpener.lang).toUpperCase(),
                                    })}
                                  </span>
                                  <p className="font-pixel-body text-lg leading-snug text-[#1d1b18]">
                                    {myLangOpener.text}
                                  </p>
                                </div>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => void handleHearOpener(member)}
                                disabled={isLoadingAudio}
                                className="pixel-btn-surface w-full min-h-[34px] px-2 border-2 border-[#1d1b18] flex items-center justify-center gap-1.5 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer disabled:opacity-60"
                              >
                                {isPlayingAudio ? (
                                  <PixelSpeakerOffIcon className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <PixelSpeakerOnIcon className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>
                                  {isLoadingAudio
                                    ? t('phone.translating')
                                    : isPlayingAudio
                                      ? t('phone.stopAudio')
                                      : t('phone.hearInLang', {
                                          lang: langShort.toUpperCase(),
                                        })}
                                </span>
                              </button>
                              <div className="flex items-center gap-1.5">
                                <select
                                  aria-label={t('phone.translateToLabel')}
                                  value={translateTargetLang}
                                  onChange={(event) =>
                                    setTranslateTargetLang(
                                      event.target.value as SarvamLanguageCode,
                                    )
                                  }
                                  className="min-h-[34px] flex-1 min-w-0 bg-white border-2 border-[#1d1b18] px-1.5 font-pixel-body text-base text-[#1d1b18]"
                                >
                                  {SARVAM_LANGUAGES.map((lang) => (
                                    <option key={lang.code} value={lang.code}>
                                      {lang.code === 'en-IN'
                                        ? lang.label
                                        : `${lang.label} (${lang.nativeLabel})`}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => void handleTranslateOpenerToMyLang(member)}
                                  disabled={isTranslatingOpener}
                                  className="pixel-btn-surface min-h-[34px] px-2.5 border-2 border-[#1d1b18] flex items-center justify-center font-pixel-display text-[7px] text-[#1d1b18] whitespace-nowrap cursor-pointer disabled:opacity-60 shrink-0"
                                >
                                  <span>
                                    {isTranslatingOpener
                                      ? t('phone.translating')
                                      : t('phone.translateBtn')}
                                  </span>
                                </button>
                              </div>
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
                            {memberLogged ? (
                              <p className="font-pixel-body text-base leading-snug text-[#3e7c67]">
                                {memberLogged === 'whatsapp'
                                  ? t('phone.loggedWhatsApp')
                                  : t('phone.loggedDialer')}
                              </p>
                            ) : null}
                            <div className="grid grid-cols-2 gap-2">
                              <a
                                href={telHref}
                                onClick={() => handleCallLogged(member, 'dialer')}
                                className="min-h-[44px] px-2 py-1 bg-[#3e7c67] border-2 border-[#1d1b18] shadow-[inset_-2px_-2px_0_#2b5748,inset_2px_2px_0_#59a087] flex flex-col items-center justify-center gap-0.5 text-[#f6f2e8] no-underline"
                              >
                                <span className="flex items-center gap-1 font-pixel-display text-[8px]">
                                  <PixelPhoneIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span>{t('phone.dialCall')}</span>
                                </span>
                                <span className="font-pixel-body text-xs leading-none text-[#e8f2ee]">
                                  {t('phone.opensDialer')}
                                </span>
                              </a>
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => handleCallLogged(member, 'whatsapp')}
                                className="min-h-[44px] px-2.5 bg-[#2d6a4f] border-2 border-[#1d1b18] shadow-[inset_-2px_-2px_0_#1b4332,inset_2px_2px_0_#52b788] flex items-center justify-center gap-1.5 font-pixel-display text-[8px] text-[#f6f2e8] no-underline"
                              >
                                <PixelWhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                                <span>{t('phone.whatsapp')}</span>
                              </a>
                            </div>
                          </div>
                        ) : isDemo ? (
                          <div className="flex flex-col gap-1.5 pt-0.5">
                            <span className="font-pixel-body text-base leading-none text-[#575045] truncate">
                              {member.phoneNumber || getDemoDialerNumber(member.id)} ·{' '}
                              {memberLogged === 'demo' ? t('phone.loggedDemo') : cadenceLabel}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <a
                                href={
                                  buildTelHref(member.phoneNumber) ??
                                  buildTelHref(getDemoDialerNumber(member.id)) ??
                                  'tel:+12025550100'
                                }
                                onClick={() => handleCallLogged(member, 'demo')}
                                className="min-h-[36px] px-2.5 bg-[#3e7c67] border-2 border-[#1d1b18] shadow-[inset_-2px_-2px_0_#2b5748,inset_2px_2px_0_#59a087] flex items-center gap-1 font-pixel-display text-[7px] text-[#f6f2e8] no-underline shrink-0"
                              >
                                <PixelPhoneIcon className="w-3 h-3 shrink-0" />
                                <span>{t('phone.dialCall')}</span>
                              </a>
                              {onLeaveVoiceNote ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    stopAudio();
                                    onClose();
                                    onLeaveVoiceNote(member);
                                  }}
                                  className="pixel-btn-surface min-h-[36px] px-2.5 border-2 border-[#1d1b18] flex items-center gap-1 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer shrink-0"
                                >
                                  <PixelChatNavIcon className="w-3 h-3 shrink-0" />
                                  <span>{t('phone.leaveNote')}</span>
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => handleCallLogged(member, 'demo')}
                                className="pixel-btn-surface min-h-[36px] px-2.5 border-2 border-[#1d1b18] flex items-center gap-1 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer shrink-0"
                              >
                                <span>
                                  {daysSince === 0 ? t('phone.calledAgain') : t('phone.markCalled')}
                                </span>
                              </button>
                            </div>
                          </div>
                        ) : onLeaveVoiceNote ? (
                          <button
                            type="button"
                            onClick={() => {
                              stopAudio();
                              onClose();
                              onLeaveVoiceNote(member);
                            }}
                            className="pixel-btn-surface w-full min-h-[34px] px-2.5 border-2 border-[#1d1b18] flex items-center justify-center gap-1.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
                          >
                            <PixelMicIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{t('phone.leaveNote')}</span>
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
