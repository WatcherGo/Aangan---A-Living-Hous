import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Phone } from 'lucide-react';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import {
  AskAanganAction,
  askAanganPlan,
  dictateAudioClip,
  TalkOpenScreenTarget,
} from '../../services/sarvamService';
import {
  ChatThreadId,
  FAMILY_GROUP_ID,
  FAMILY_GROUP_NAME,
  getLanguageLabel,
} from '../../types/chat';
import {
  buildTelHref,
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

const AUTO_SEND_SECONDS = 5;

interface AskAanganModalProps {
  isOpen: boolean;
  isDemo?: boolean;
  isOwner?: boolean;
  claimedMemberId?: string | null;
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
  onNavigateScreen?: (target: {
    screen: TalkOpenScreenTarget;
    memberId?: string;
  }) => void;
  onAddNumber?: (member: FamilyMember) => void;
}

interface PendingSendState {
  threadId: ChatThreadId;
  recipientLabel: string;
  messageText: string;
  targetLanguageCode: SarvamLanguageCode;
  speaker: 'priya' | 'shubh';
}

interface DraftEditState extends PendingSendState {
  languageEdited: boolean;
}

interface SentSummary {
  threadId: ChatThreadId;
  recipientLabel: string;
  targetLanguageCode: SarvamLanguageCode;
}

type TalkSheetView =
  | { kind: 'input' }
  | {
      kind: 'pick_send_recipient';
      requestedName?: string;
      messageText: string;
      explicitLanguageCode?: SarvamLanguageCode;
    }
  | {
      kind: 'auto_send';
      draft: PendingSendState;
      secondsLeft: number;
    }
  | {
      kind: 'edit_send';
      draft: DraftEditState;
      notice?: string;
    }
  | {
      kind: 'sent';
      summary: SentSummary;
    }
  | {
      kind: 'pick_call_member';
      requestedName?: string;
    }
  | {
      kind: 'call_member';
      memberId: string;
    }
  | {
      kind: 'pick_open_member';
      screen: 'room' | 'chat';
      requestedName?: string;
    }
  | {
      kind: 'reminder_coming_next';
      reminderText: string;
    }
  | {
      kind: 'unknown';
      reply: string;
    };

export const AskAanganModal: React.FC<AskAanganModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <TalkBottomSheet {...props} />;
};

const TalkBottomSheet: React.FC<AskAanganModalProps> = ({
  isDemo = false,
  isOwner = false,
  claimedMemberId = null,
  members,
  petNames = [],
  onClose,
  onSendMessage,
  onOpenChatTab,
  onNavigateScreen,
  onAddNumber,
}) => {
  const maxChars = isDemo ? 240 : 1000;
  const [promptText, setPromptText] = useState('');
  const [planning, setPlanning] = useState(false);
  const [sending, setSending] = useState(false);
  const [view, setView] = useState<TalkSheetView>({ kind: 'input' });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const closedRef = useRef(false);
  const requestSeqRef = useRef(0);
  const promptRef = useRef(promptText);
  promptRef.current = promptText;
  const countdownTimerRef = useRef<number | null>(null);

  const clearCountdownTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    closedRef.current = false;
    return () => {
      mountedRef.current = false;
      closedRef.current = true;
      requestSeqRef.current += 1;
      clearCountdownTimer();
    };
  }, [clearCountdownTimer]);

  const handleClose = useCallback(() => {
    closedRef.current = true;
    requestSeqRef.current += 1;
    clearCountdownTimer();
    onClose();
  }, [clearCountdownTimer, onClose]);

  const executeSend = useCallback(
    async (draft: PendingSendState) => {
      clearCountdownTimer();
      if (closedRef.current || !mountedRef.current) return;
      const trimmed = draft.messageText.trim().slice(0, maxChars);
      if (!trimmed) {
        setErrorMessage('Please enter a message before sending.');
        return;
      }

      setSending(true);
      setErrorMessage(null);
      try {
        await onSendMessage({
          threadId: draft.threadId,
          recipientLabel: draft.recipientLabel,
          text: trimmed,
          targetLanguageCode: draft.targetLanguageCode,
          speaker: draft.speaker,
        });
        if (!mountedRef.current || closedRef.current) return;
        setView({
          kind: 'sent',
          summary: {
            threadId: draft.threadId,
            recipientLabel: draft.recipientLabel,
            targetLanguageCode: draft.targetLanguageCode,
          },
        });
      } catch (err) {
        if (!mountedRef.current || closedRef.current) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to translate and send message.',
        );
        setView({
          kind: 'edit_send',
          draft: { ...draft, languageEdited: true },
        });
      } finally {
        if (mountedRef.current) {
          setSending(false);
        }
      }
    },
    [clearCountdownTimer, maxChars, onSendMessage],
  );

  // Manage 5s Undo countdown when view.kind === 'auto_send'
  const autoSendDraft = view.kind === 'auto_send' ? view.draft : null;
  useEffect(() => {
    clearCountdownTimer();
    if (!autoSendDraft) return;

    const startedAt = Date.now();
    countdownTimerRef.current = window.setInterval(() => {
      if (!mountedRef.current || closedRef.current) {
        clearCountdownTimer();
        return;
      }
      const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
      const remaining = Math.max(0, AUTO_SEND_SECONDS - elapsedSec);
      if (remaining <= 0) {
        clearCountdownTimer();
        void executeSend(autoSendDraft);
        return;
      }
      setView((prev) =>
        prev.kind === 'auto_send' ? { ...prev, secondsLeft: remaining } : prev,
      );
    }, 250);

    return () => {
      clearCountdownTimer();
    };
  }, [autoSendDraft, clearCountdownTimer, executeSend]);

  // Leaving the app / backgrounding cancels auto-send immediately
  useEffect(() => {
    if (view.kind !== 'auto_send') return;

    const cancelOnLeave = () => {
      clearCountdownTimer();
      setView((prev) =>
        prev.kind === 'auto_send'
          ? {
              kind: 'edit_send',
              draft: { ...prev.draft, languageEdited: false },
              notice: 'Auto-send cancelled because you left the app.',
            }
          : prev,
      );
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        cancelOnLeave();
      }
    };
    const onPageHide = () => {
      cancelOnLeave();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [clearCountdownTimer, view.kind]);

  const applyPlanAction = useCallback(
    (action: AskAanganAction) => {
      if (action.action === 'send_message') {
        const cleanText = action.messageText.slice(0, maxChars);
        if (action.recipientUnclear) {
          setView({
            kind: 'pick_send_recipient',
            requestedName: action.requestedName,
            messageText: cleanText,
            explicitLanguageCode: action.explicitLanguageCode,
          });
          return;
        }
        setView({
          kind: 'auto_send',
          draft: {
            threadId: action.threadId,
            recipientLabel: action.recipientLabel,
            messageText: cleanText,
            targetLanguageCode: action.targetLanguageCode,
            speaker: action.speaker,
          },
          secondsLeft: AUTO_SEND_SECONDS,
        });
        return;
      }

      if (action.action === 'call') {
        if (action.recipientUnclear) {
          setView({
            kind: 'pick_call_member',
            requestedName: action.requestedName,
          });
          return;
        }
        setView({ kind: 'call_member', memberId: action.memberId });
        return;
      }

      if (action.action === 'open_screen') {
        if (
          action.recipientUnclear &&
          (action.screen === 'room' || action.screen === 'chat')
        ) {
          setView({
            kind: 'pick_open_member',
            screen: action.screen,
            requestedName: action.requestedName,
          });
          return;
        }
        onNavigateScreen?.({ screen: action.screen, memberId: action.memberId });
        handleClose();
        return;
      }

      if (action.action === 'schedule_reminder') {
        setView({
          kind: 'reminder_coming_next',
          reminderText: action.reminderText.slice(0, maxChars),
        });
        return;
      }

      setView({
        kind: 'unknown',
        reply: action.reply,
      });
    },
    [handleClose, maxChars, onNavigateScreen],
  );

  const runPlan = useCallback(
    async (rawPrompt: string) => {
      const trimmed = rawPrompt.trim().slice(0, maxChars);
      if (!trimmed || closedRef.current || !mountedRef.current) return;

      const reqId = requestSeqRef.current + 1;
      requestSeqRef.current = reqId;
      clearCountdownTimer();
      setPlanning(true);
      setErrorMessage(null);

      try {
        const nextPlan = await askAanganPlan(trimmed, members);
        if (!mountedRef.current || closedRef.current || requestSeqRef.current !== reqId) {
          return;
        }
        applyPlanAction(nextPlan);
      } catch (err) {
        if (!mountedRef.current || closedRef.current || requestSeqRef.current !== reqId) {
          return;
        }
        setErrorMessage(err instanceof Error ? err.message : 'Could not run Talk right now.');
      } finally {
        if (mountedRef.current && requestSeqRef.current === reqId) {
          setPlanning(false);
        }
      }
    },
    [applyPlanAction, clearCountdownTimer, maxChars, members],
  );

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
      if (closedRef.current || !mountedRef.current) return;
      setErrorMessage(null);
      const current = promptRef.current.trim();
      const combined = (current ? `${current} ${result.transcript}` : result.transcript)
        .trim()
        .slice(0, maxChars);
      setPromptText(combined);
      if (combined) {
        void runPlan(combined);
      }
    },
    onError: (message) => {
      if (closedRef.current || !mountedRef.current) return;
      setErrorMessage(message);
    },
  });

  const isBusy = planning || sending || transcribing;

  const resetToInput = () => {
    clearCountdownTimer();
    setPromptText('');
    setPlanning(false);
    setSending(false);
    setErrorMessage(null);
    setView({ kind: 'input' });
  };

  const handlePlanSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!promptText.trim() || isBusy || recording) return;
    await runPlan(promptText);
  };

  const handlePickSendRecipient = (threadId: ChatThreadId) => {
    if (view.kind !== 'pick_send_recipient') return;
    const messageText = view.messageText.trim().slice(0, maxChars);
    if (!messageText) {
      setErrorMessage('Please enter a message before sending.');
      return;
    }

    if (threadId === FAMILY_GROUP_ID) {
      setView({
        kind: 'auto_send',
        draft: {
          threadId: FAMILY_GROUP_ID,
          recipientLabel: FAMILY_GROUP_NAME,
          messageText,
          targetLanguageCode: view.explicitLanguageCode || 'hi-IN',
          speaker: 'priya',
        },
        secondsLeft: AUTO_SEND_SECONDS,
      });
      return;
    }

    const member = members.find((item) => item.id === threadId);
    if (!member) return;
    setView({
      kind: 'auto_send',
      draft: {
        threadId: member.id,
        recipientLabel: member.name,
        messageText,
        targetLanguageCode: view.explicitLanguageCode || member.defaultLanguageCode,
        speaker: member.voiceSpeaker,
      },
      secondsLeft: AUTO_SEND_SECONDS,
    });
  };

  const handleEditRecipientChange = (nextThreadId: string) => {
    if (view.kind !== 'edit_send') return;
    if (nextThreadId === FAMILY_GROUP_ID) {
      setView({
        kind: 'edit_send',
        draft: {
          ...view.draft,
          threadId: FAMILY_GROUP_ID,
          recipientLabel: FAMILY_GROUP_NAME,
          speaker: 'priya',
          targetLanguageCode: view.draft.languageEdited
            ? view.draft.targetLanguageCode
            : 'hi-IN',
        },
      });
      return;
    }
    const member = members.find((item) => item.id === nextThreadId);
    if (!member) return;
    setView({
      kind: 'edit_send',
      draft: {
        ...view.draft,
        threadId: member.id,
        recipientLabel: member.name,
        speaker: member.voiceSpeaker,
        targetLanguageCode: view.draft.languageEdited
          ? view.draft.targetLanguageCode
          : member.defaultLanguageCode,
      },
    });
  };

  const stopEvent = (event: React.SyntheticEvent) => {
    event.stopPropagation();
  };

  const callMember =
    view.kind === 'call_member'
      ? members.find((item) => item.id === view.memberId) ?? null
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="talk-sheet-title"
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
      onPointerUp={stopEvent}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
      className="fixed inset-0 z-50 bg-[#1d1b18]/60 flex items-end sm:items-center justify-center sm:p-4"
    >
      <div
        onPointerDown={stopEvent}
        onPointerUp={stopEvent}
        onClick={stopEvent}
        className="w-full sm:max-w-[480px] max-h-[82dvh] bg-[#f6f2e8] border-t-2 border-x-2 sm:border-2 border-[#1d1b18] sm:shadow-[5px_5px_0_#1d1b18] flex flex-col overflow-hidden"
      >
        <header className="shrink-0 bg-[#eae4d3] border-b-2 border-[#1d1b18] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PixelMicIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
            <h2
              id="talk-sheet-title"
              className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18] uppercase truncate"
            >
              TALK
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Talk sheet"
            className="pixel-btn-surface min-h-[34px] min-w-[34px] flex items-center justify-center cursor-pointer"
          >
            <PixelCloseIcon className="w-4 h-4 text-[#1d1b18]" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3">
          {view.kind === 'sent' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#d4deb3] border-2 border-[#1d1b18] p-3 flex flex-col gap-1">
                <span className="font-pixel-display text-[10px] text-[#1e2819]">
                  MESSAGE SENT
                </span>
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
                  Translated to {getLanguageLabel(view.summary.targetLanguageCode)} with voice playback and sent to {view.summary.recipientLabel}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenChatTab ? (
                  <button
                    type="button"
                    onClick={() => {
                      const targetThread = view.summary.threadId;
                      handleClose();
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
                  onClick={resetToInput}
                  className="pixel-btn-surface flex-1 min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
                >
                  TALK AGAIN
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
          ) : view.kind === 'auto_send' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-pixel-display text-[8px] text-[#575045] block uppercase">
                    TO {view.draft.recipientLabel} · {getLanguageLabel(view.draft.targetLanguageCode)}
                  </span>
                  <span className="font-pixel-display text-[10px] text-[#1d1b18] block mt-1">
                    {sending ? 'SENDING...' : `SENDING IN ${view.secondsLeft}S...`}
                  </span>
                </div>
              </div>

              <div className="w-full h-2.5 bg-white border-2 border-[#1d1b18] overflow-hidden">
                <div
                  className="h-full bg-[#f4b41b]"
                  style={{
                    width: `${Math.max(0, Math.min(100, (view.secondsLeft / AUTO_SEND_SECONDS) * 100))}%`,
                  }}
                />
              </div>

              <div className="bg-white border-2 border-[#1d1b18] p-2.5">
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18] break-words">
                  {view.draft.messageText}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    clearCountdownTimer();
                    setView({
                      kind: 'edit_send',
                      draft: { ...view.draft, languageEdited: false },
                    });
                  }}
                  className="pixel-btn-surface min-h-[44px] px-4 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
                >
                  UNDO
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void executeSend(view.draft)}
                  className="pixel-btn-primary flex-1 min-h-[44px] px-3 flex items-center justify-center gap-2 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
                >
                  <PixelSendIcon className="w-3.5 h-3.5" />
                  <span>{sending ? 'SENDING...' : 'SEND NOW'}</span>
                </button>
              </div>
            </div>
          ) : view.kind === 'pick_send_recipient' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase">
                  PICK WHO TO MESSAGE
                </span>
                {view.requestedName ? (
                  <p className="font-pixel-body text-lg leading-tight text-[#575045]">
                    I was not sure who &quot;{view.requestedName}&quot; is. Tap a recipient below:
                  </p>
                ) : (
                  <p className="font-pixel-body text-lg leading-tight text-[#575045]">
                    No recipient was mentioned. Tap who should get this message:
                  </p>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-pixel-display text-[8px] text-[#575045]">
                  MESSAGE TEXT
                </span>
                <textarea
                  rows={2}
                  maxLength={maxChars}
                  value={view.messageText}
                  onChange={(event) =>
                    setView({
                      ...view,
                      messageText: event.target.value,
                    })
                  }
                  className="w-full bg-white border-2 border-[#1d1b18] p-2 font-pixel-body text-xl leading-snug text-[#1d1b18] resize-none focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!view.messageText.trim()}
                  onClick={() => handlePickSendRecipient(FAMILY_GROUP_ID)}
                  className="pixel-btn-surface min-h-[40px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer disabled:opacity-50"
                >
                  {FAMILY_GROUP_NAME}
                </button>
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    disabled={!view.messageText.trim()}
                    onClick={() => handlePickSendRecipient(member.id)}
                    className="pixel-btn-primary min-h-[40px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer disabled:opacity-50"
                  >
                    {member.name}
                  </button>
                ))}
              </div>

              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={resetToInput}
                  className="pixel-btn-surface min-h-[38px] px-3 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
                >
                  BACK
                </button>
              </div>
            </div>
          ) : view.kind === 'edit_send' ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void executeSend(view.draft);
              }}
              className="flex flex-col gap-3"
            >
              {view.notice ? (
                <div className="bg-[#eae4d3] border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-lg text-[#1d1b18]">
                  {view.notice}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-pixel-display text-[8px] text-[#575045]">
                    SEND TO
                  </span>
                  <select
                    value={view.draft.threadId}
                    onChange={(event) => handleEditRecipientChange(event.target.value)}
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
                    value={view.draft.targetLanguageCode}
                    onChange={(event) =>
                      setView({
                        kind: 'edit_send',
                        draft: {
                          ...view.draft,
                          targetLanguageCode: event.target.value as SarvamLanguageCode,
                          languageEdited: true,
                        },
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
                  value={view.draft.messageText}
                  onChange={(event) =>
                    setView({
                      kind: 'edit_send',
                      draft: { ...view.draft, messageText: event.target.value },
                    })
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
                  onClick={resetToInput}
                  className="pixel-btn-surface min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={!view.draft.messageText.trim() || sending}
                  className="pixel-btn-primary flex-1 min-h-[42px] px-3 flex items-center justify-center gap-2 font-pixel-display text-[9px] cursor-pointer disabled:opacity-50"
                >
                  <PixelSendIcon className="w-3.5 h-3.5" />
                  <span>{sending ? 'SENDING...' : 'SEND NOW'}</span>
                </button>
              </div>
            </form>
          ) : view.kind === 'pick_call_member' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase">
                  WHO DO YOU WANT TO CALL?
                </span>
                {view.requestedName ? (
                  <p className="font-pixel-body text-lg leading-tight text-[#575045]">
                    I could not match &quot;{view.requestedName}&quot;. Tap a family member:
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setView({ kind: 'call_member', memberId: member.id })}
                    className="pixel-btn-primary min-h-[42px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer"
                  >
                    {member.name}
                  </button>
                ))}
              </div>

              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={resetToInput}
                  className="pixel-btn-surface min-h-[38px] px-3 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
                >
                  BACK
                </button>
              </div>
            </div>
          ) : view.kind === 'call_member' && callMember ? (
            (() => {
              const telHref = isDemo ? null : buildTelHref(callMember.phoneNumber);
              const canEditPhone =
                !isDemo && (isOwner || callMember.id === claimedMemberId);

              return (
                <div className="flex flex-col gap-3">
                  <div className="bg-white border-2 border-[#1d1b18] p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 font-pixel-display text-xs text-[#f6f2e8]"
                        style={{ backgroundColor: callMember.badgeColor }}
                        aria-hidden="true"
                      >
                        {callMember.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex flex-col">
                        <span className="font-pixel-display text-[10px] text-[#1d1b18] uppercase truncate">
                          {callMember.name}
                        </span>
                        <span className="font-pixel-body text-lg leading-none text-[#575045] truncate">
                          {!isDemo && callMember.phoneNumber
                            ? callMember.phoneNumber
                            : callMember.relation}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isDemo ? (
                    <p className="bg-[#eae4d3] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-snug text-[#575045]">
                      Calling is available in a signed-in house. Demo mode does not store phone numbers or open call links.
                    </p>
                  ) : !telHref ? (
                    <p className="bg-[#eae4d3] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-snug text-[#575045]">
                      No phone number saved for {callMember.name}.
                    </p>
                  ) : null}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={resetToInput}
                      className="pixel-btn-surface min-h-[44px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
                    >
                      BACK
                    </button>

                    {!isDemo && telHref ? (
                      <a
                        href={telHref}
                        onClick={handleClose}
                        className="flex-1 min-h-[44px] px-3 bg-[#15803d] hover:bg-[#166534] active:bg-[#14532d] text-white border-2 border-[#1d1b18] shadow-[inset_-2px_-2px_0_rgba(0,0,0,0.22),inset_2px_2px_0_rgba(255,255,255,0.24)] flex items-center justify-center gap-2 font-pixel-display text-[9px] uppercase no-underline"
                      >
                        <Phone className="w-4 h-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                        <span>CALL {callMember.name}</span>
                      </a>
                    ) : canEditPhone && onAddNumber ? (
                      <button
                        type="button"
                        onClick={() => {
                          handleClose();
                          onAddNumber(callMember);
                        }}
                        className="flex-1 min-h-[44px] px-3 bg-[#15803d] hover:bg-[#166534] text-white border-2 border-[#1d1b18] font-pixel-display text-[9px] uppercase cursor-pointer"
                      >
                        ADD NUMBER
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="flex-1 min-h-[44px] px-3 bg-[#9ca3af] text-[#1d1b18] border-2 border-[#575045] font-pixel-display text-[9px] uppercase cursor-not-allowed"
                      >
                        CALL
                      </button>
                    )}
                  </div>
                </div>
              );
            })()
          ) : view.kind === 'pick_open_member' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase">
                  {view.screen === 'room' ? 'WHICH ROOM?' : 'WHICH CHAT?'}
                </span>
                {view.requestedName ? (
                  <p className="font-pixel-body text-lg leading-tight text-[#575045]">
                    I could not match &quot;{view.requestedName}&quot;. Pick one below:
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateScreen?.(
                      view.screen === 'room'
                        ? { screen: 'home' }
                        : { screen: 'chat', memberId: FAMILY_GROUP_ID },
                    );
                    handleClose();
                  }}
                  className="pixel-btn-surface min-h-[40px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer"
                >
                  {view.screen === 'room' ? 'LIVING ROOM' : FAMILY_GROUP_NAME}
                </button>
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      onNavigateScreen?.({
                        screen: view.screen,
                        memberId: member.id,
                      });
                      handleClose();
                    }}
                    className="pixel-btn-primary min-h-[40px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer"
                  >
                    {member.name}
                  </button>
                ))}
              </div>

              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={resetToInput}
                  className="pixel-btn-surface min-h-[38px] px-3 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
                >
                  BACK
                </button>
              </div>
            </div>
          ) : view.kind === 'reminder_coming_next' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-3 flex flex-col gap-1.5">
                <span className="font-pixel-display text-[10px] text-[#1d1b18] uppercase">
                  COMING NEXT
                </span>
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
                  Scheduled reminders are coming next in Step 2.
                </p>
                {view.reminderText ? (
                  <p className="font-pixel-body text-lg leading-snug text-[#575045] border-t border-[#d5cdba] pt-1.5">
                    &quot;{view.reminderText}&quot;
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetToInput}
                  className="pixel-btn-primary flex-1 min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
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
          ) : view.kind === 'unknown' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-white border-2 border-[#1d1b18] p-3">
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
                  {view.reply}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetToInput}
                  className="pixel-btn-primary flex-1 min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
                >
                  TRY AGAIN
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
          ) : (
            <form onSubmit={handlePlanSubmit} className="flex flex-col gap-3">
              <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                Speak or type what you need: message someone, call a family member, or open a room.
              </p>

              <textarea
                rows={3}
                maxLength={maxChars}
                value={promptText}
                onChange={(event) => setPromptText(event.target.value)}
                disabled={isBusy}
                placeholder={
                  recording
                    ? 'Listening (auto-stops at 25s)...'
                    : transcribing
                      ? 'Transcribing speech...'
                      : planning
                        ? 'Planning action...'
                        : 'e.g. Tell Amma I reached safely, Call Appa, or Open Chat'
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
                      ? 'bg-[#b93524] text-white'
                      : 'pixel-btn-surface text-[#1d1b18]'
                  }`}
                >
                  <PixelMicIcon className="w-4 h-4" />
                  <span>
                    {recording
                      ? 'STOP'
                      : transcribing
                        ? 'HEARING...'
                        : 'VOICE'}
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={!promptText.trim() || isBusy || recording}
                  className="pixel-btn-primary flex-1 min-h-[44px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
                >
                  {planning ? 'THINKING...' : 'GO'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
