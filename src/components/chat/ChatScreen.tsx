import React, { useEffect, useRef, useState } from 'react';
import { transcribeAudioClip, translateAndSpeakMessage } from '../../services/sarvamService';
import {
  FamilyMember,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
} from '../../types/family';
import {
  PixelChatNavIcon,
  PixelMicIcon,
  PixelSendIcon,
  PixelSpeakerOnIcon,
} from '../pixel/PixelIcons';

const STORAGE_KEY = 'aangan_chat_messages_v1';

interface ChatMessage {
  id: string;
  memberId: string;
  memberName: string;
  originalText: string;
  translatedText: string;
  targetLanguageCode: SarvamLanguageCode;
  audioBase64: string;
  createdAtIso: string;
}

interface ChatScreenProps {
  members: FamilyMember[];
  onVisitMemberRoom: (member: FamilyMember) => void;
}

function getLanguageLabel(code: SarvamLanguageCode): string {
  return SARVAM_LANGUAGES.find((item) => item.code === code)?.label || code;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const ChatScreen: React.FC<ChatScreenProps> = ({
  members,
  onVisitMemberRoom,
}) => {
  const [selectedMemberId, setSelectedMemberId] = useState<string>(members[0]?.id || 'amma');
  const selectedMember =
    members.find((item) => item.id === selectedMemberId) || members[0];

  const [targetLanguage, setTargetLanguage] = useState<SarvamLanguageCode>(
    selectedMember?.defaultLanguageCode || 'hi-IN',
  );
  const [draftText, setDraftText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ChatMessage[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore storage quota issues
    }
  }, [messages]);

  useEffect(() => {
    return () => {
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

  const handleSelectMember = (member: FamilyMember) => {
    setSelectedMemberId(member.id);
    setTargetLanguage(member.defaultLanguageCode);
    setErrorMessage(null);
  };

  const stopAudioPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingMessageId(null);
  };

  const handlePlayAudio = (message: ChatMessage) => {
    if (playingMessageId === message.id) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    const audio = new Audio(`data:audio/wav;base64,${message.audioBase64}`);
    audioRef.current = audio;
    setPlayingMessageId(message.id);

    audio.onended = () => {
      setPlayingMessageId(null);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setPlayingMessageId(null);
      audioRef.current = null;
      setErrorMessage('Could not play synthesized voice audio.');
    };
    audio.play().catch(() => {
      setPlayingMessageId(null);
      audioRef.current = null;
    });
  };

  const handleSendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed || sending || !selectedMember) return;

    setSending(true);
    setErrorMessage(null);

    try {
      const result = await translateAndSpeakMessage({
        text: trimmed,
        targetLanguageCode: targetLanguage,
        speaker: selectedMember.voiceSpeaker,
      });

      const nextMessage: ChatMessage = {
        id: result.requestId || `${Date.now()}`,
        memberId: selectedMember.id,
        memberName: selectedMember.name,
        originalText: trimmed,
        translatedText: result.translatedText,
        targetLanguageCode: result.targetLanguageCode,
        audioBase64: result.audioBase64,
        createdAtIso: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, nextMessage]);
      setDraftText('');
      window.setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to send message through Sarvam AI.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleToggleRecording = async () => {
    if (transcribing || sending) return;

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMessage('Microphone recording is not supported in this browser.');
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
            err instanceof Error ? err.message : 'Sarvam Saaras transcription failed.',
          );
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
    } catch {
      setErrorMessage('Microphone access was denied.');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#eae4d3]">
      {/* Recipient & Target Language Selector */}
      <div className="shrink-0 bg-[#f6f2e8] border-b-2 border-[#1d1b18] px-3 py-2.5">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
            {members.map((member) => {
              const isSelected = member.id === selectedMember?.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleSelectMember(member)}
                  className={`min-h-[40px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
                    isSelected
                      ? 'bg-[#1d1b18] text-[#f6f2e8]'
                      : 'bg-[#eae4d3] text-[#1d1b18] hover:bg-[#ffffff]'
                  }`}
                >
                  {member.name}
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-2 shrink-0">
            <span className="font-pixel-body text-lg text-[#575045] whitespace-nowrap">
              Voice:
            </span>
            <select
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value as SarvamLanguageCode)}
              aria-label="Target language"
              className="min-h-[40px] bg-[#ffffff] border-2 border-[#1d1b18] px-2.5 font-pixel-body text-xl text-[#1d1b18] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            >
              {SARVAM_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4">
        <div className="max-w-3xl mx-auto flex flex-col gap-3">
          {messages.length === 0 ? (
            <div className="bg-[#f6f2e8] pixel-box p-6 flex flex-col items-center text-center gap-3 my-6">
              <div className="w-12 h-12 bg-[#d4deb3] border-2 border-[#1d1b18] flex items-center justify-center">
                <PixelChatNavIcon className="w-6 h-6 text-[#1e2819]" />
              </div>
              <h2 className="font-pixel-display text-xs text-[#1d1b18]">
                FAMILY VOICE &amp; TRANSLATION
              </h2>
              <p className="font-pixel-body text-2xl leading-snug text-[#575045] max-w-md">
                Write or speak a note below. Sarvam AI translates it into{' '}
                {getLanguageLabel(targetLanguage)} for {selectedMember?.name} and generates natural
                voice playback.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const targetMember = members.find((item) => item.id === msg.memberId);
              const isPlaying = playingMessageId === msg.id;

              return (
                <article
                  key={msg.id}
                  className="bg-[#f6f2e8] pixel-box p-3.5 sm:p-4 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[#575045] font-pixel-body text-lg">
                    <span>
                      To {msg.memberName} · {getLanguageLabel(msg.targetLanguageCode)}
                    </span>
                    <span className="tabular-nums">{formatMessageTime(msg.createdAtIso)}</span>
                  </div>

                  <p className="font-pixel-body text-2xl leading-snug text-[#1d1b18] break-words">
                    {msg.translatedText}
                  </p>

                  {msg.originalText !== msg.translatedText ? (
                    <p className="font-pixel-body text-lg leading-snug text-[#575045] border-t border-[#d5cdba] pt-1.5 break-words">
                      Original: {msg.originalText}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePlayAudio(msg)}
                      className={`min-h-[44px] px-3.5 flex items-center gap-2 font-pixel-display text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
                        isPlaying ? 'pixel-btn-primary' : 'pixel-btn-surface'
                      }`}
                    >
                      <PixelSpeakerOnIcon className="w-4 h-4" />
                      <span>{isPlaying ? 'STOP VOICE' : 'PLAY VOICE'}</span>
                    </button>

                    {targetMember ? (
                      <button
                        type="button"
                        onClick={() => onVisitMemberRoom(targetMember)}
                        className="pixel-btn-surface min-h-[44px] px-3.5 font-pixel-display text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
                      >
                        VISIT {targetMember.name.toUpperCase()}&apos;S ROOM
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>
      </div>

      {/* Inline Error Banner (when API returns an error or missing key) */}
      {errorMessage ? (
        <div
          role="alert"
          className="shrink-0 bg-[#fbe8e5] border-t-2 border-[#1d1b18] px-3 py-2 text-center font-pixel-body text-xl text-[#701c11]"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* Message Composer */}
      <form
        onSubmit={handleSendMessage}
        className="shrink-0 bg-[#f6f2e8] border-t-2 border-[#1d1b18] p-2.5 sm:p-3"
      >
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleRecording}
            disabled={transcribing || sending}
            aria-label={recording ? 'Stop voice recording' : 'Record voice note'}
            className={`min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
              recording ? 'pixel-btn-primary' : 'pixel-btn-surface'
            }`}
          >
            <PixelMicIcon className="w-5 h-5" />
          </button>

          <input
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            maxLength={1000}
            disabled={sending || transcribing}
            placeholder={
              recording
                ? 'Listening... tap mic to stop'
                : transcribing
                  ? 'Transcribing with Sarvam Saaras...'
                  : `Message ${selectedMember?.name || 'family'}...`
            }
            className="flex-1 min-w-0 min-h-[44px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356] focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
          />

          <button
            type="submit"
            disabled={!draftText.trim() || sending || transcribing || recording}
            className="pixel-btn-primary min-h-[44px] px-4 flex items-center gap-2 font-pixel-display text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
          >
            <PixelSendIcon className="w-3.5 h-3.5" />
            <span>{sending ? 'SENDING' : 'SEND'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
