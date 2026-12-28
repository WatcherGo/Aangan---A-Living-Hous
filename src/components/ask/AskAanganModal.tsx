import React, { useEffect, useState } from 'react';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import {
  AskAanganAction,
  askAanganPlan,
  dictateAudioClip,
} from '../../services/sarvamService';
import {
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
  PixelChatNavIcon,
  PixelCloseIcon,
  PixelMicIcon,
  PixelSendIcon,
} from '../pixel/PixelIcons';

interface AskAanganModalProps {
  isOpen: boolean;
  isDemo?: boolean;
  members: FamilyMember[];
  petNames?: string[];
  onClose: () => void;
  onSendMessage: (input: {
    threadId: ChatThreadId;
    recipientLabel: string;
    text: string;
    targetLanguageCode: SarvamLanguageCode;
    speaker: 'priya' | 'shubh';
  }) => Promise<void>;
  onOpenChatTab?: (threadId: ChatThreadId) => void;
}

interface DraftSendState {
  threadId: ChatThreadId;
  recipientLabel: string;
  messageText: string;
  targetLanguageCode: SarvamLanguageCode;
  speaker: 'priya' | 'shubh';
  languageEdited: boolean;
}

interface SentSummary {
  threadId: ChatThreadId;
  recipientLabel: string;
  targetLanguageCode: SarvamLanguageCode;
}

export const AskAanganModal: React.FC<AskAanganModalProps> = ({
  isOpen,
  isDemo = false,
  members,
  petNames = [],
  onClose,
  onSendMessage,
  onOpenChatTab,
}) => {
  const maxChars = isDemo ? 240 : 1000;
  const [promptText, setPromptText] = useState('');
  const [planning, setPlanning] = useState(false);
  const [sending, setSending] = useState(false);
  const [plan, setPlan] = useState<AskAanganAction | null>(null);
  const [draftSend, setDraftSend] = useState<DraftSendState | null>(null);
  const [sentSummary, setSentSummary] = useState<SentSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetModalState = () => {
    setPromptText('');
    setPlanning(false);
    setSending(false);
    setPlan(null);
    setDraftSend(null);
    setSentSummary(null);
    setErrorMessage(null);
  };

  useEffect(() => {
    if (!isOpen) {
      resetModalState();
    }
  }, [isOpen]);

  const { recording, transcribing, toggleRecording } = useVoiceRecorder({
    maxDurationMs: 25000,
    uploadAudio: async (audioBlob) => {
      const vocabulary = [
        ...members.map((member) => member.name),
        ...petNames,
      ];
      const dictated = await dictateAudioClip(audioBlob, vocabulary);
      return {
        requestId: dictated.requestId,
        transcript: dictated.text,
        languageCode: dictated.languageCode,
      };
    },
    onTranscribed: (result) => {
      setErrorMessage(null);
      setPromptText((prev) => {
        const next = prev.trim()
          ? `${prev.trim()} ${result.transcript}`
          : result.transcript;
        return next.slice(0, maxChars);
      });
    },
    onError: (message) => {
      setErrorMessage(message);
    },
  });

  if (!isOpen) return null;

  const isBusy = planning || sending || transcribing;

  const handleClose = () => {
    if (planning || sending) return;
    resetModalState();
    onClose();
  };

  const handlePlanSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = promptText.trim();
    if (!trimmed || isBusy || recording) return;

    setPlanning(true);
    setErrorMessage(null);
    setSentSummary(null);

    try {
      const nextPlan = await askAanganPlan(trimmed, members);
      setPlan(nextPlan);
      if (nextPlan.action === 'send_message') {
        setDraftSend({
          threadId: nextPlan.threadId,
          recipientLabel: nextPlan.recipientLabel,
          messageText: nextPlan.messageText,
          targetLanguageCode: nextPlan.targetLanguageCode,
          speaker: nextPlan.speaker,
          languageEdited: false,
        });
      } else {
        setDraftSend(null);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not ask Aangan right now.',
      );
    } finally {
      setPlanning(false);
    }
  };

  const handleChangeRecipient = (nextThreadId: string) => {
    if (!draftSend) return;
    if (nextThreadId === FAMILY_GROUP_ID) {
      setDraftSend({
        ...draftSend,
        threadId: FAMILY_GROUP_ID,
        recipientLabel: FAMILY_GROUP_NAME,
        speaker: 'priya',
        targetLanguageCode: draftSend.languageEdited
          ? draftSend.targetLanguageCode
          : 'hi-IN',
      });
      return;
    }

    const member = members.find((item) => item.id === nextThreadId);
    if (!member) return;
    setDraftSend({
      ...draftSend,
      threadId: member.id,
      recipientLabel: member.name,
      speaker: member.voiceSpeaker,
      targetLanguageCode: draftSend.languageEdited
        ? draftSend.targetLanguageCode
        : member.defaultLanguageCode,
    });
  };

  const handleUseIdeaAsMessage = (idea: string) => {
    if (!plan || plan.action !== 'call_ideas') return;
    setErrorMessage(null);
    setDraftSend({
      threadId: plan.memberId,
      recipientLabel: plan.recipientLabel,
      messageText: idea.slice(0, maxChars),
      targetLanguageCode: plan.targetLanguageCode,
      speaker: plan.speaker,
      languageEdited: false,
    });
  };

  const handleConfirmSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draftSend || sending) return;

    const trimmed = draftSend.messageText.trim();
    if (!trimmed) {
      setErrorMessage('Please enter a message before sending.');
      return;
    }

    setSending(true);
    setErrorMessage(null);

    try {
      await onSendMessage({
        threadId: draftSend.threadId,
        recipientLabel: draftSend.recipientLabel,
        text: trimmed,
        targetLanguageCode: draftSend.targetLanguageCode,
        speaker: draftSend.speaker,
      });
      setSentSummary({
        threadId: draftSend.threadId,
        recipientLabel: draftSend.recipientLabel,
        targetLanguageCode: draftSend.targetLanguageCode,
      });
      setDraftSend(null);
      setPlan(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to translate and send message.',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-aangan-title"
      className="fixed inset-0 z-50 bg-[#1d1b18]/65 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-[480px] max-h-[90dvh] bg-[#f6f2e8] pixel-box flex flex-col overflow-hidden">
        <header className="shrink-0 bg-[#eae4d3] border-b-2 border-[#1d1b18] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PixelMicIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
            <h2
              id="ask-aangan-title"
              className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18] truncate"
            >
              ASK AANGAN
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={planning || sending}
            aria-label="Close Ask Aangan"
            className="pixel-btn-surface min-h-[34px] min-w-[34px] flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <PixelCloseIcon className="w-4 h-4 text-[#1d1b18]" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 flex flex-col gap-3">
          {sentSummary ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#d4deb3] border-2 border-[#1d1b18] p-3 flex flex-col gap-1">
                <span className="font-pixel-display text-[10px] text-[#1e2819]">
                  MESSAGE SENT
                </span>
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
                  Translated to {getLanguageLabel(sentSummary.targetLanguageCode)} with voice playback and sent to {sentSummary.recipientLabel}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenChatTab ? (
                  <button
                    type="button"
                    onClick={() => {
                      const targetThread = sentSummary.threadId;
                      resetModalState();
                      onClose();
                      onOpenChatTab(targetThread);
                    }}
                    className="pixel-btn-primary flex-1 min-h-[42px] px-3 flex items-center justify-center gap-2 font-pixel-display text-[9px] cursor-pointer"
                  >
                    <PixelChatNavIcon className="w-4 h-4" />
                    <span>OPEN CHAT</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={resetModalState}
                  className="pixel-btn-surface flex-1 min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
                >
                  ASK AGAIN
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="pixel-btn-surface min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
            </div>
          ) : draftSend ? (
            <form onSubmit={handleConfirmSend} className="flex flex-col gap-3">
              <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                Review recipient, language, and wording before sending.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-pixel-display text-[8px] text-[#575045]">
                    SEND TO
                  </span>
                  <select
                    value={draftSend.threadId}
                    onChange={(e) => handleChangeRecipient(e.target.value)}
                    disabled={sending}
                    className="min-h-[40px] bg-white border-2 border-[#1d1b18] px-2 font-pixel-body text-xl text-[#1d1b18]"
                  >
                    <option value={FAMILY_GROUP_ID}>{FAMILY_GROUP_NAME}</option>
                    {members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name} ({member.relation})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-pixel-display text-[8px] text-[#575045]">
                    TRANSLATE & VOICE
                  </span>
                  <select
                    value={draftSend.targetLanguageCode}
                    onChange={(e) =>
                      setDraftSend({
                        ...draftSend,
                        targetLanguageCode: e.target.value as SarvamLanguageCode,
                        languageEdited: true,
                      })
                    }
                    disabled={sending}
                    className="min-h-[40px] bg-white border-2 border-[#1d1b18] px-2 font-pixel-body text-xl text-[#1d1b18]"
                  >
                    {SARVAM_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-pixel-display text-[8px] text-[#575045]">
                  MESSAGE TEXT
                </span>
                <textarea
                  rows={3}
                  maxLength={maxChars}
                  value={draftSend.messageText}
                  onChange={(e) =>
                    setDraftSend({ ...draftSend, messageText: e.target.value })
                  }
                  disabled={sending}
                  className="w-full bg-white border-2 border-[#1d1b18] p-2.5 font-pixel-body text-xl leading-snug text-[#1d1b18] resize-none focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
                />
              </label>

              {errorMessage ? (
                <div
                  role="alert"
                  className="bg-[#fbe8e5] border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#701c11]"
                >
                  {errorMessage}
                </div>
              ) : null}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    setErrorMessage(null);
                    if (plan?.action === 'call_ideas') {
                      setDraftSend(null);
                    } else {
                      setDraftSend(null);
                      setPlan(null);
                    }
                  }}
                  className="pixel-btn-surface min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
                >
                  BACK
                </button>
                <button
                  type="submit"
                  disabled={!draftSend.messageText.trim() || sending}
                  className="pixel-btn-primary flex-1 min-h-[42px] px-3 flex items-center justify-center gap-2 font-pixel-display text-[9px] cursor-pointer disabled:opacity-50"
                >
                  <PixelSendIcon className="w-3.5 h-3.5" />
                  <span>{sending ? 'SENDING...' : 'CONFIRM & SEND'}</span>
                </button>
              </div>
            </form>
          ) : plan && plan.action === 'call_ideas' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
                  CALL IDEAS FOR {plan.recipientLabel}
                </span>
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
                  {plan.topicSummary}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {plan.ideas.map((idea, index) => (
                  <div
                    key={`${index}-${idea.slice(0, 16)}`}
                    className="bg-white border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2"
                  >
                    <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
                      {index + 1}. {idea}
                    </p>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleUseIdeaAsMessage(idea)}
                        className="pixel-btn-primary min-h-[34px] px-2.5 font-pixel-display text-[8px] cursor-pointer"
                      >
                        USE AS MESSAGE
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  className="bg-[#fbe8e5] border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#701c11]"
                >
                  {errorMessage}
                </div>
              ) : null}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPlan(null);
                    setErrorMessage(null);
                  }}
                  className="pixel-btn-surface flex-1 min-h-[40px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
                >
                  ASK AGAIN
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="pixel-btn-surface min-h-[40px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
                >
                  DONE
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePlanSubmit} className="flex flex-col gap-3">
              <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                Speak or type what you want to say. Aangan will draft a family message or suggest call topics for you to confirm.
              </p>

              <textarea
                rows={3}
                maxLength={maxChars}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                disabled={isBusy}
                placeholder={
                  recording
                    ? 'Listening (auto-stops at 25s)...'
                    : transcribing
                      ? 'Converting voice note with Sarvam Dictate...'
                      : 'e.g. Tell Amma I reached home safely, or give me ideas to talk with Dadi'
                }
                className="w-full bg-white border-2 border-[#1d1b18] p-2.5 font-pixel-body text-xl leading-snug text-[#1d1b18] placeholder:text-[#6b6356] resize-none focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
              />

              {errorMessage ? (
                <div
                  role="alert"
                  className="bg-[#fbe8e5] border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#701c11]"
                >
                  {errorMessage}
                </div>
              ) : null}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={transcribing || planning}
                  className={`min-h-[44px] px-3 flex items-center justify-center gap-2 border-2 border-[#1d1b18] font-pixel-display text-[9px] cursor-pointer disabled:opacity-50 shrink-0 ${
                    recording
                      ? 'pixel-btn-primary text-[#1d1b18]'
                      : 'pixel-btn-surface text-[#1d1b18]'
                  }`}
                >
                  <PixelMicIcon className="w-4 h-4" />
                  <span>
                    {recording
                      ? 'STOP'
                      : transcribing
                        ? 'DICTATING...'
                        : 'VOICE'}
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={!promptText.trim() || isBusy || recording}
                  className="pixel-btn-primary flex-1 min-h-[44px] px-3 font-pixel-display text-[9px] cursor-pointer disabled:opacity-50"
                >
                  {planning ? 'THINKING...' : 'ASK AANGAN'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
