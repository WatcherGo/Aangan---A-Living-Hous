import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { transcribeAudioClip, translateAndSpeakMessage } from '../../services/sarvamService';
import {
  ChatMessage,
  ChatThreadId,
  FAMILY_GROUP_ID,
  FAMILY_GROUP_NAME,
  getLanguageLabel,
} from '../../types/chat';
import {
  FamilyMember,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
} from '../../types/family';
import {
  PixelBackIcon,
  PixelChatNavIcon,
  PixelFamilyNavIcon,
  PixelMicIcon,
  PixelSendIcon,
} from '../pixel/PixelIcons';
import { ChatMessageBubble } from './ChatMessageBubble';
import { ChatThreadList } from './ChatThreadList';
import { getScopedName } from '../../services/storageScope';
import { setGlobalAudioRecording } from '../../utils/demoVoicePreference';
import {
  claimAudioChannel,
  releaseAudioChannel,
} from '../../utils/roomAudioController';

const STORAGE_KEY_BASE = 'aangan_chat_messages_v2';
const MAX_RECORDING_MS = 25000;

export interface ChatSyncAdapter {
  messages: ChatMessage[];
  isLoading: boolean;
  sendTranslatedMessage: (input: {
    threadId: ChatThreadId;
    recipientLabel: string;
    originalText: string;
    translatedText: string;
    targetLanguageCode: SarvamLanguageCode;
    speaker: 'priya' | 'shubh';
    audioBase64: string;
  }) => Promise<void>;
}

interface ChatScreenProps {
  members: FamilyMember[];
  initialMemberId?: string | null;
  autoStartRecordNonce?: number;
  onConsumeAutoStartRecord?: () => void;
  chatSync?: ChatSyncAdapter;
  isDemo?: boolean;
  onVisitMemberRoom: (member: FamilyMember) => void;
}

function loadInitialMessages(): ChatMessage[] {
  try {
    const rawV2 = window.localStorage.getItem(getScopedName(STORAGE_KEY_BASE));
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as ChatMessage[];
      return Array.isArray(parsed) ? parsed : [];
    }
    return [];
  } catch {
    return [];
  }
}

export const ChatScreen: React.FC<ChatScreenProps> = ({
  members,
  initialMemberId,
  autoStartRecordNonce = 0,
  onConsumeAutoStartRecord,
  chatSync,
  isDemo = false,
  onVisitMemberRoom,
}) => {
  const { t } = useI18n();
  const initialThread: ChatThreadId =
    initialMemberId && members.some((item) => item.id === initialMemberId)
      ? initialMemberId
      : FAMILY_GROUP_ID;

  const [activeThreadId, setActiveThreadId] = useState<ChatThreadId>(initialThread);
  const [showMobileThread, setShowMobileThread] = useState<boolean>(Boolean(initialMemberId));

  const isGroupThread = activeThreadId === FAMILY_GROUP_ID;
  const activeMember = isGroupThread
    ? undefined
    : members.find((item) => item.id === activeThreadId) || members[0];

  const [targetLanguage, setTargetLanguage] = useState<SarvamLanguageCode>(
    activeMember?.defaultLanguageCode || 'hi-IN',
  );
  const [draftText, setDraftText] = useState('');
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>(() =>
    chatSync ? [] : loadInitialMessages(),
  );
  const messages = chatSync ? chatSync.messages : localMessages;
  const isLoadingMessages = Boolean(chatSync?.isLoading);

  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const maxRecordTimerRef = useRef<number | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const recordButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastConsumedAutoNonceRef = useRef<number>(0);

  useEffect(() => {
    setGlobalAudioRecording(recording);
    return () => {
      setGlobalAudioRecording(false);
    };
  }, [recording]);

  const threadMessages = useMemo(
    () => messages.filter((msg) => msg.threadId === activeThreadId),
    [messages, activeThreadId],
  );

  useEffect(() => {
    if (!initialMemberId) return;
    const match = members.find((item) => item.id === initialMemberId);
    if (!match) return;
    setActiveThreadId(match.id);
    setTargetLanguage(match.defaultLanguageCode);
    setShowMobileThread(true);
    setErrorMessage(null);
  }, [initialMemberId, members]);

  useEffect(() => {
    if (chatSync) return;
    try {
      window.localStorage.setItem(
        getScopedName(STORAGE_KEY_BASE),
        JSON.stringify(localMessages.slice(-50)),
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [chatSync, localMessages]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [activeThreadId, threadMessages.length]);

  useEffect(() => {
    return () => {
      if (maxRecordTimerRef.current !== null) {
        window.clearTimeout(maxRecordTimerRef.current);
        maxRecordTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  const stopAudioPlayback = useCallback(() => {
    releaseAudioChannel('chat-screen');
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingMessageId(null);
  }, []);

  const handleSelectThread = (threadId: ChatThreadId) => {
    stopAudioPlayback();
    setActiveThreadId(threadId);
    setShowMobileThread(true);
    setErrorMessage(null);

    if (threadId === FAMILY_GROUP_ID) {
      setTargetLanguage('hi-IN');
    } else {
      const member = members.find((item) => item.id === threadId);
      if (member) {
        setTargetLanguage(member.defaultLanguageCode);
      }
    }
  };

  const handlePlayAudio = (message: ChatMessage) => {
    if (playingMessageId === message.id) {
      stopAudioPlayback();
      return;
    }

    const source = message.audioUrl
      ? message.audioUrl
      : message.audioBase64
        ? `data:audio/wav;base64,${message.audioBase64}`
        : null;

    if (!source) {
      setErrorMessage(t('chat.err.audioUnavailable'));
      return;
    }

    stopAudioPlayback();
    claimAudioChannel('chat-screen', stopAudioPlayback);
    const audio = new Audio(source);
    audioRef.current = audio;
    setPlayingMessageId(message.id);

    audio.onended = () => {
      releaseAudioChannel('chat-screen');
      setPlayingMessageId(null);
      audioRef.current = null;
    };
    audio.onerror = () => {
      releaseAudioChannel('chat-screen');
      setPlayingMessageId(null);
      audioRef.current = null;
      setErrorMessage(t('chat.err.playFailed'));
    };
    audio.play().catch(() => {
      releaseAudioChannel('chat-screen');
      setPlayingMessageId(null);
      audioRef.current = null;
    });
  };

  const handleSendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!chatSync) return;
    const trimmed = draftText.trim();
    if (!trimmed || sending) return;

    const recipientLabel = isGroupThread
      ? FAMILY_GROUP_NAME
      : activeMember?.name || FAMILY_GROUP_NAME;
    const speaker = isGroupThread ? 'priya' : activeMember?.voiceSpeaker || 'priya';

    setSending(true);
    setErrorMessage(null);

    try {
      const result = await translateAndSpeakMessage({
        text: trimmed,
        targetLanguageCode: targetLanguage,
        speaker,
      });

      if (chatSync) {
        await chatSync.sendTranslatedMessage({
          threadId: activeThreadId,
          recipientLabel,
          originalText: trimmed,
          translatedText: result.translatedText,
          targetLanguageCode: result.targetLanguageCode,
          speaker,
          audioBase64: result.audioBase64,
        });
      } else {
        const nextMessage: ChatMessage = {
          id: result.requestId || `${Date.now()}`,
          threadId: activeThreadId,
          recipientLabel,
          originalText: trimmed,
          translatedText: result.translatedText,
          targetLanguageCode: result.targetLanguageCode,
          audioBase64: result.audioBase64,
          createdAtIso: new Date().toISOString(),
        };

        setLocalMessages((prev) => [...prev, nextMessage]);
      }
      setDraftText('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t('chat.err.sendFailed'),
      );
    } finally {
      setSending(false);
    }
  };

  const clearMaxRecordTimer = () => {
    if (maxRecordTimerRef.current !== null) {
      window.clearTimeout(maxRecordTimerRef.current);
      maxRecordTimerRef.current = null;
    }
  };

  const handleToggleRecording = async () => {
    if (!chatSync || transcribing || sending) return;

    if (recording && mediaRecorderRef.current) {
      clearMaxRecordTimer();
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMessage(t('chat.err.micUnsupported'));
      return;
    }

    setErrorMessage(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        clearMaxRecordTimer();
        for (const track of stream.getTracks()) {
          track.stop();
        }
        streamRef.current = null;

        const audioBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        chunksRef.current = [];

        if (audioBlob.size === 0) return;

        setTranscribing(true);
        try {
          const result = await transcribeAudioClip(audioBlob);
          setDraftText((prev) => (prev ? `${prev} ${result.transcript}` : result.transcript));
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : t('chat.err.transcribeFailed'),
          );
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
      clearMaxRecordTimer();
      maxRecordTimerRef.current = window.setTimeout(() => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        setRecording(false);
      }, MAX_RECORDING_MS);
    } catch {
      setErrorMessage(t('chat.err.micDenied'));
    }
  };

  useEffect(() => {
    if (!autoStartRecordNonce || autoStartRecordNonce === lastConsumedAutoNonceRef.current) {
      return;
    }
    lastConsumedAutoNonceRef.current = autoStartRecordNonce;
    onConsumeAutoStartRecord?.();
    if (chatSync) {
      recordButtonRef.current?.focus();
      if (!recording && !transcribing && !sending) {
        void handleToggleRecording();
      }
    }
    // Only run when a new autoStartRecordNonce arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartRecordNonce, chatSync]);

  const threadTitle = isGroupThread
    ? t('chat.familyGroup')
    : activeMember?.name || t('chat.title');
  const langLabel = getLanguageLabel(targetLanguage);
  const threadSubtitle = isGroupThread
    ? t('chat.membersSubtitle', { count: members.length, lang: langLabel })
    : t('chat.memberSubtitle', { relation: activeMember?.relation || t('chat.familyFallback'), lang: langLabel });

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[272px_1fr] bg-[#eae4d3] overflow-hidden">
      {/* Left Pane: Family Group + Member Threads */}
      <div className={`${showMobileThread ? 'hidden md:block' : 'block'} min-h-0 h-full overflow-hidden`}>
        <ChatThreadList
          members={members}
          activeThreadId={activeThreadId}
          messages={messages}
          onSelectThread={handleSelectThread}
        />
      </div>

      {/* Right Pane: Active Conversation */}
      <section
        aria-label={threadTitle}
        className={`${showMobileThread ? 'flex' : 'hidden md:flex'} flex-col min-h-0 h-full overflow-hidden bg-[#eae4d3]`}
      >
        {/* Thread Header */}
        <header className="shrink-0 bg-[#f6f2e8] border-b-2 border-[#1d1b18] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setShowMobileThread(false)}
              aria-label={t('chat.backToList')}
              className="md:hidden pixel-btn-surface min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            >
              <PixelBackIcon className="w-4 h-4 text-[#1d1b18]" />
            </button>

            <div
              className="w-10 h-10 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 text-[#f6f2e8] font-pixel-display text-xs"
              style={{
                backgroundColor: isGroupThread ? '#2e4a3d' : activeMember?.badgeColor || '#1d1b18',
              }}
              aria-hidden="true"
            >
              {isGroupThread ? (
                <PixelFamilyNavIcon className="w-5 h-5" />
              ) : (
                activeMember?.name.slice(0, 1).toUpperCase()
              )}
            </div>

            <div className="flex flex-col min-w-0">
              <h2 className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18] truncate leading-tight">
                {threadTitle}
              </h2>
              <span className="font-pixel-body text-lg leading-tight text-[#575045] truncate">
                {threadSubtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {chatSync ? (
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value as SarvamLanguageCode)}
                aria-label={t('chat.languageAria')}
                className="min-h-[40px] max-w-[120px] sm:max-w-none bg-[#ffffff] border-2 border-[#1d1b18] px-2 font-pixel-body text-lg sm:text-xl text-[#1d1b18] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
              >
                {SARVAM_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            ) : null}

            {!isGroupThread && activeMember ? (
              <button
                type="button"
                onClick={() => onVisitMemberRoom(activeMember)}
                className="hidden sm:flex pixel-btn-surface min-h-[40px] px-3 py-1.5 items-center font-pixel-display text-[9px] leading-tight shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
              >
                {t('chat.profile')}
              </button>
            ) : null}
          </div>
        </header>

        {/* Scrollable Message Thread */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4">
          <div className="max-w-2xl mx-auto flex flex-col gap-3">
            {isLoadingMessages ? (
              <div className="bg-[#f6f2e8] pixel-box p-6 text-center my-8">
                <p className="font-pixel-display text-[10px] text-[#575045] leading-tight">
                  {t('chat.loadingMessages')}
                </p>
              </div>
            ) : threadMessages.length === 0 ? (
              <div className="bg-[#f6f2e8] pixel-box p-6 flex flex-col items-center text-center gap-3 my-8">
                <div
                  className="w-14 h-14 border-2 border-[#1d1b18] flex items-center justify-center text-[#1e2819]"
                  style={{ backgroundColor: isGroupThread ? '#d4deb3' : '#eae4d3' }}
                >
                  {isGroupThread ? (
                    <PixelFamilyNavIcon className="w-7 h-7" />
                  ) : (
                    <PixelChatNavIcon className="w-7 h-7" />
                  )}
                </div>
                <h3 className="font-pixel-display text-xs text-[#1d1b18] leading-snug">
                  {isGroupThread
                    ? t('chat.emptyGroupTitle')
                    : t('chat.emptyDirectTitle', { name: threadTitle })}
                </h3>
                <p className="font-pixel-body text-2xl leading-snug text-[#575045] max-w-md">
                  {isGroupThread
                    ? t('chat.emptyGroupBody', { lang: langLabel })
                    : t('chat.emptyDirectBody', { name: threadTitle, lang: langLabel })}
                </p>
              </div>
            ) : (
              threadMessages.map((msg) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  isPlaying={playingMessageId === msg.id}
                  onTogglePlay={handlePlayAudio}
                />
              ))
            )}
            <div ref={listEndRef} />
          </div>
        </div>

        {/* Inline Error Banner */}
        {errorMessage ? (
          <div
            role="alert"
            className="shrink-0 bg-[#fbe8e5] border-t-2 border-[#1d1b18] px-3 py-2 text-center font-pixel-body text-xl leading-snug text-[#701c11]"
          >
            {errorMessage}
          </div>
        ) : null}

        {/* Composer */}
        {chatSync ? (
          <form
            onSubmit={handleSendMessage}
            className="shrink-0 bg-[#f6f2e8] border-t-2 border-[#1d1b18] p-2 sm:p-3"
          >
            <div className="max-w-2xl mx-auto flex items-center gap-2">
              <button
                ref={recordButtonRef}
                type="button"
                onClick={handleToggleRecording}
                disabled={transcribing || sending}
                aria-label={recording ? t('chat.stopRecordAria') : t('chat.startRecordAria')}
                className={`min-h-[42px] sm:min-h-[44px] min-w-[42px] sm:min-w-[44px] px-2.5 py-1.5 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
                  recording ? 'pixel-btn-primary' : 'pixel-btn-surface'
                }`}
              >
                <PixelMicIcon className="w-5 h-5 shrink-0" />
                {recording ? (
                  <span className="font-pixel-display text-[8px] leading-tight">{t('chat.stop')}</span>
                ) : null}
              </button>

              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onFocus={() => {
                  requestAnimationFrame(() =>
                    listEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' }),
                  );
                }}
                maxLength={isDemo ? 240 : 1000}
                disabled={sending || transcribing}
                placeholder={
                  recording
                    ? t('chat.placeholderListening')
                    : transcribing
                      ? t('chat.placeholderTranscribing')
                      : t('chat.placeholderMessage', { name: threadTitle })
                }
                className="flex-1 min-w-0 min-h-[42px] sm:min-h-[44px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356] focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
              />

              <button
                type="submit"
                disabled={!draftText.trim() || sending || transcribing || recording}
                className="pixel-btn-primary min-h-[42px] sm:min-h-[44px] px-3 sm:px-4 py-1.5 flex items-center gap-1.5 font-pixel-display text-[10px] leading-tight shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
              >
                <PixelSendIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden min-[380px]:inline">
                  {sending ? t('chat.sending') : t('chat.send')}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <div className="shrink-0 bg-[#f6f2e8] border-t-2 border-[#1d1b18] px-3 py-3 text-center">
            <p className="font-pixel-display text-[9px] leading-tight text-[#575045] uppercase">
              {t('chat.demoVoiceNote')}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
