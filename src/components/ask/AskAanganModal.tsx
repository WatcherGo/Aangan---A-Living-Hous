import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Clock, Phone } from 'lucide-react';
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

export interface ScheduledReminderItem {
  id: string;
  threadId: ChatThreadId;
  recipientLabel: string;
  creatorName: string;
  originalText: string;
  translatedText: string;
  targetLanguageCode: SarvamLanguageCode;
  remindAt: number;
  canCancel: boolean;
}

interface AskAanganModalProps {
  isOpen: boolean;
  isDemo?: boolean;
  isOwner?: boolean;
  claimedMemberId?: string | null;
  members: FamilyMember[];
  petNames?: string[];
  reminders?: ScheduledReminderItem[];
  onClose: () => void;
  onSendMessage: (input: {
    threadId: ChatThreadId;
    recipientLabel: string;
    text: string;
    targetLanguageCode: SarvamLanguageCode;
    speaker: 'priya' | 'shubh';
  }) => Promise<void>;
  onScheduleReminder?: (input: {
    threadId: ChatThreadId;
    recipientLabel: string;
    text: string;
    targetLanguageCode: SarvamLanguageCode;
    speaker: 'priya' | 'shubh';
    remindAt: number;
  }) => Promise<void>;
  onCancelReminder?: (reminderId: string) => Promise<void>;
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

interface ReminderRecipientDraft {
  threadId: ChatThreadId;
  recipientLabel: string;
  reminderText: string;
  targetLanguageCode: SarvamLanguageCode;
  speaker: 'priya' | 'shubh';
}

interface PendingReminderState extends ReminderRecipientDraft {
  remindAt: number;
}

interface DraftReminderEditState extends PendingReminderState {
  languageEdited: boolean;
}

interface SavedReminderSummary {
  threadId: ChatThreadId;
  recipientLabel: string;
  targetLanguageCode: SarvamLanguageCode;
  remindAt: number;
}

function formatLocalReminderDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZoneName: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function toLocalDateTimeInputValue(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getQuickReminderChips(): Array<{ label: string; remindAt: number }> {
  const now = Date.now();
  const chips: Array<{ label: string; remindAt: number }> = [
    { label: 'IN 15 MIN', remindAt: now + 15 * 60_000 },
    { label: 'IN 1 HOUR', remindAt: now + 60 * 60_000 },
  ];

  const tonight8 = new Date(now);
  tonight8.setHours(20, 0, 0, 0);
  if (tonight8.getTime() > now + 2 * 60_000) {
    chips.push({ label: 'TONIGHT 8 PM', remindAt: tonight8.getTime() });
  }

  const tomorrow9 = new Date(now);
  tomorrow9.setDate(tomorrow9.getDate() + 1);
  tomorrow9.setHours(9, 0, 0, 0);
  chips.push({ label: 'TOMORROW 9 AM', remindAt: tomorrow9.getTime() });

  const tomorrow19 = new Date(now);
  tomorrow19.setDate(tomorrow19.getDate() + 1);
  tomorrow19.setHours(19, 0, 0, 0);
  chips.push({ label: 'TOMORROW 7 PM', remindAt: tomorrow19.getTime() });

  return chips;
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
      kind: 'pick_reminder_recipient';
      requestedName?: string;
      reminderText: string;
      explicitLanguageCode?: SarvamLanguageCode;
      remindAt?: number;
      timeUnclear: boolean;
    }
  | {
      kind: 'pick_reminder_time';
      draft: ReminderRecipientDraft;
      customLocalValue: string;
    }
  | {
      kind: 'auto_reminder';
      draft: PendingReminderState;
      secondsLeft: number;
    }
  | {
      kind: 'edit_reminder';
      draft: DraftReminderEditState;
      notice?: string;
    }
  | {
      kind: 'reminder_saved';
      summary: SavedReminderSummary;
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
  reminders = [],
  onClose,
  onSendMessage,
  onScheduleReminder,
  onCancelReminder,
  onOpenChatTab,
  onNavigateScreen,
  onAddNumber,
}) => {
  const maxChars = isDemo ? 240 : 1000;
  const [promptText, setPromptText] = useState('');
  const [planning, setPlanning] = useState(false);
  const [sending, setSending] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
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

  const executeSaveReminder = useCallback(
    async (draft: PendingReminderState) => {
      clearCountdownTimer();
      if (closedRef.current || !mountedRef.current) return;
      const trimmed = draft.reminderText.trim().slice(0, maxChars);
      if (!trimmed) {
        setErrorMessage('Please enter a reminder before saving.');
        return;
      }
      if (!Number.isFinite(draft.remindAt) || draft.remindAt <= Date.now() + 5_000) {
        setErrorMessage('Please choose a future date and time.');
        setView({
          kind: 'edit_reminder',
          draft: { ...draft, languageEdited: true },
        });
        return;
      }
      if (!onScheduleReminder) {
        setErrorMessage('Reminders require an active house connection.');
        return;
      }

      setSending(true);
      setErrorMessage(null);
      try {
        await onScheduleReminder({
          threadId: draft.threadId,
          recipientLabel: draft.recipientLabel,
          text: trimmed,
          targetLanguageCode: draft.targetLanguageCode,
          speaker: draft.speaker,
          remindAt: draft.remindAt,
        });
        if (!mountedRef.current || closedRef.current) return;
        setView({
          kind: 'reminder_saved',
          summary: {
            threadId: draft.threadId,
            recipientLabel: draft.recipientLabel,
            targetLanguageCode: draft.targetLanguageCode,
            remindAt: draft.remindAt,
          },
        });
      } catch (err) {
        if (!mountedRef.current || closedRef.current) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to schedule reminder.',
        );
        setView({
          kind: 'edit_reminder',
          draft: { ...draft, languageEdited: true },
        });
      } finally {
        if (mountedRef.current) {
          setSending(false);
        }
      }
    },
    [clearCountdownTimer, maxChars, onScheduleReminder],
  );

  // Manage 5s Undo countdown for auto_send AND auto_reminder
  const autoSendDraft = view.kind === 'auto_send' ? view.draft : null;
  const autoReminderDraft = view.kind === 'auto_reminder' ? view.draft : null;
  useEffect(() => {
    clearCountdownTimer();
    if (!autoSendDraft && !autoReminderDraft) return;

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
        if (autoSendDraft) {
          void executeSend(autoSendDraft);
        } else if (autoReminderDraft) {
          void executeSaveReminder(autoReminderDraft);
        }
        return;
      }
      setView((prev) =>
        prev.kind === 'auto_send' || prev.kind === 'auto_reminder'
          ? { ...prev, secondsLeft: remaining }
          : prev,
      );
    }, 250);

    return () => {
      clearCountdownTimer();
    };
  }, [autoReminderDraft, autoSendDraft, clearCountdownTimer, executeSaveReminder, executeSend]);

  // Leaving the app / backgrounding cancels pending auto_send or auto_reminder before saving
  useEffect(() => {
    if (view.kind !== 'auto_send' && view.kind !== 'auto_reminder') return;

    const cancelOnLeave = () => {
      clearCountdownTimer();
      setView((prev) => {
        if (prev.kind === 'auto_send') {
          return {
            kind: 'edit_send',
            draft: { ...prev.draft, languageEdited: false },
            notice: 'Auto-send cancelled because you left the app.',
          };
        }
        if (prev.kind === 'auto_reminder') {
          return {
            kind: 'edit_reminder',
            draft: { ...prev.draft, languageEdited: false },
            notice: 'Auto-save cancelled because you left the app.',
          };
        }
        return prev;
      });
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

      if (action.action === 'schedule_reminder') {
        const cleanText = action.reminderText.slice(0, maxChars);
        const parsedMs = action.remindAtIso ? Date.parse(action.remindAtIso) : NaN;
        const hasClearTime =
          !action.timeUnclear &&
          Number.isFinite(parsedMs) &&
          parsedMs > Date.now() + 5_000;

        if (action.recipientUnclear) {
          setView({
            kind: 'pick_reminder_recipient',
            requestedName: action.requestedName,
            reminderText: cleanText,
            explicitLanguageCode: action.explicitLanguageCode,
            ...(hasClearTime ? { remindAt: parsedMs } : {}),
            timeUnclear: !hasClearTime,
          });
          return;
        }

        const draft: ReminderRecipientDraft = {
          threadId: action.threadId,
          recipientLabel: action.recipientLabel,
          reminderText: cleanText,
          targetLanguageCode: action.targetLanguageCode,
          speaker: action.speaker,
        };

        if (!hasClearTime) {
          setView({
            kind: 'pick_reminder_time',
            draft,
            customLocalValue: toLocalDateTimeInputValue(Date.now() + 15 * 60_000),
          });
          return;
        }

        setView({
          kind: 'auto_reminder',
          draft: { ...draft, remindAt: parsedMs },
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
        const nextPlan = await askAanganPlan(trimmed, members, {
          callerMemberId: claimedMemberId,
        });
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
    [applyPlanAction, claimedMemberId, clearCountdownTimer, maxChars, members],
  );

  const { recording, transcribing, remainingSeconds, toggleRecording } = useVoiceRecorder({
    maxDurationMs: 25000,
    maxParts: 3,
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
      const current = promptRef.current.trim();
      const combined = (current ? `${current} ${result.transcript}` : result.transcript).trim();
      if (!combined) return;

      setPromptText(combined);
      if (combined.length > maxChars) {
        setErrorMessage(
          `Message is ${combined.length}/${maxChars} characters. Edit it down to ${maxChars} characters before sending.`,
        );
        return;
      }

      setErrorMessage(null);
      void runPlan(combined);
    },
    onError: (message) => {
      if (closedRef.current || !mountedRef.current) return;
      setErrorMessage(message);
    },
  });

  const isBusy = planning || sending || transcribing;
  const trimmedPrompt = promptText.trim();
  const isOverCharLimit = trimmedPrompt.length > maxChars;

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
    if (!trimmedPrompt || isBusy || recording) return;
    if (trimmedPrompt.length > maxChars) {
      setErrorMessage(
        `Message is ${trimmedPrompt.length}/${maxChars} characters. Edit it down to ${maxChars} characters before sending.`,
      );
      return;
    }
    await runPlan(trimmedPrompt);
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

  const handlePickReminderRecipient = (threadId: ChatThreadId) => {
    if (view.kind !== 'pick_reminder_recipient') return;
    const reminderText = view.reminderText.trim().slice(0, maxChars);
    if (!reminderText) {
      setErrorMessage('Please enter a reminder before continuing.');
      return;
    }

    let draft: ReminderRecipientDraft | null = null;
    if (threadId === FAMILY_GROUP_ID) {
      draft = {
        threadId: FAMILY_GROUP_ID,
        recipientLabel: FAMILY_GROUP_NAME,
        reminderText,
        targetLanguageCode: view.explicitLanguageCode || 'hi-IN',
        speaker: 'priya',
      };
    } else {
      const member = members.find((item) => item.id === threadId);
      if (!member) return;
      draft = {
        threadId: member.id,
        recipientLabel: member.name,
        reminderText,
        targetLanguageCode: view.explicitLanguageCode || member.defaultLanguageCode,
        speaker: member.voiceSpeaker,
      };
    }

    setErrorMessage(null);
    if (!view.timeUnclear && view.remindAt && view.remindAt > Date.now() + 5_000) {
      setView({
        kind: 'auto_reminder',
        draft: { ...draft, remindAt: view.remindAt },
        secondsLeft: AUTO_SEND_SECONDS,
      });
      return;
    }

    setView({
      kind: 'pick_reminder_time',
      draft,
      customLocalValue: toLocalDateTimeInputValue(Date.now() + 15 * 60_000),
    });
  };

  const handleSelectReminderTime = (remindAtMs: number) => {
    if (view.kind !== 'pick_reminder_time') return;
    if (!Number.isFinite(remindAtMs) || remindAtMs <= Date.now() + 5_000) {
      setErrorMessage('Pick a date and time in the future.');
      return;
    }
    setErrorMessage(null);
    setView({
      kind: 'auto_reminder',
      draft: { ...view.draft, remindAt: remindAtMs },
      secondsLeft: AUTO_SEND_SECONDS,
    });
  };

  const handleEditReminderRecipientChange = (nextThreadId: string) => {
    if (view.kind !== 'edit_reminder') return;
    if (nextThreadId === FAMILY_GROUP_ID) {
      setView({
        kind: 'edit_reminder',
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
      kind: 'edit_reminder',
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

  const handleCancelSavedReminder = async (reminderId: string) => {
    if (!onCancelReminder || cancellingId) return;
    setCancellingId(reminderId);
    setErrorMessage(null);
    try {
      await onCancelReminder(reminderId);
    } catch (err) {
      if (mountedRef.current && !closedRef.current) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not cancel reminder.');
      }
    } finally {
      if (mountedRef.current) {
        setCancellingId(null);
      }
    }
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
        className="w-full sm:max-w-[480px] max-h-[min(86dvh,calc(var(--app-vvh,100dvh)-16px))] bg-[#f6f2e8] border-t-2 border-x-2 sm:border-2 border-[#1d1b18] sm:shadow-[5px_5px_0_#1d1b18] flex flex-col overflow-hidden"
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

        <div
          onFocusCapture={(e) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
              requestAnimationFrame(() => target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
            }
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3"
        >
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
          ) : view.kind === 'reminder_saved' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#d4deb3] border-2 border-[#1d1b18] p-3 flex flex-col gap-1.5">
                <span className="font-pixel-display text-[10px] text-[#1e2819] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  <span>REMINDER SCHEDULED</span>
                </span>
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18]">
                  Will post in {view.summary.recipientLabel} ({getLanguageLabel(view.summary.targetLanguageCode)}) on {formatLocalReminderDateTime(view.summary.remindAt)}.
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
          ) : view.kind === 'auto_reminder' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[8px] text-[#575045] block uppercase">
                  REMINDER FOR {view.draft.recipientLabel} · {getLanguageLabel(view.draft.targetLanguageCode)}
                </span>
                <span className="font-pixel-body text-xl leading-tight text-[#1d1b18] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 shrink-0 text-[#575045]" strokeWidth={2.2} aria-hidden="true" />
                  <span>{formatLocalReminderDateTime(view.draft.remindAt)}</span>
                </span>
                <span className="font-pixel-display text-[10px] text-[#1d1b18] block mt-0.5">
                  {sending ? 'SAVING...' : `SAVING IN ${view.secondsLeft}S...`}
                </span>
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
                  {view.draft.reminderText}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    clearCountdownTimer();
                    setView({
                      kind: 'edit_reminder',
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
                  onClick={() => void executeSaveReminder(view.draft)}
                  className="pixel-btn-primary flex-1 min-h-[44px] px-3 flex items-center justify-center gap-2 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
                >
                  <Bell className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
                  <span>{sending ? 'SAVING...' : 'SAVE NOW'}</span>
                </button>
              </div>
            </div>
          ) : view.kind === 'pick_reminder_recipient' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase">
                  WHO IS THIS REMINDER FOR?
                </span>
                {view.requestedName ? (
                  <p className="font-pixel-body text-lg leading-tight text-[#575045]">
                    I was not sure who &quot;{view.requestedName}&quot; is. Tap a recipient below:
                  </p>
                ) : (
                  <p className="font-pixel-body text-lg leading-tight text-[#575045]">
                    Pick who should receive this reminder:
                  </p>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-pixel-display text-[8px] text-[#575045]">
                  REMINDER TEXT
                </span>
                <textarea
                  rows={2}
                  maxLength={maxChars}
                  value={view.reminderText}
                  onChange={(event) =>
                    setView({
                      ...view,
                      reminderText: event.target.value,
                    })
                  }
                  className="w-full bg-white border-2 border-[#1d1b18] p-2 font-pixel-body text-xl leading-snug text-[#1d1b18] resize-none focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!view.reminderText.trim()}
                  onClick={() => handlePickReminderRecipient(FAMILY_GROUP_ID)}
                  className="pixel-btn-surface min-h-[40px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer disabled:opacity-50"
                >
                  {FAMILY_GROUP_NAME}
                </button>
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    disabled={!view.reminderText.trim()}
                    onClick={() => handlePickReminderRecipient(member.id)}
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
          ) : view.kind === 'pick_reminder_time' ? (
            <div className="flex flex-col gap-3">
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase">
                  WHEN SHOULD I REMIND {view.draft.recipientLabel}?
                </span>
                <p className="font-pixel-body text-lg leading-tight text-[#575045]">
                  Times use your device timezone. Pick a quick time or enter a date and time:
                </p>
              </div>

              <div className="bg-white border-2 border-[#1d1b18] p-2.5">
                <p className="font-pixel-body text-xl leading-snug text-[#1d1b18] break-words">
                  {view.draft.reminderText}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {getQuickReminderChips().map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleSelectReminderTime(chip.remindAt)}
                    className="pixel-btn-primary min-h-[40px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const parsed = Date.parse(view.customLocalValue);
                  handleSelectReminderTime(parsed);
                }}
                className="flex flex-col gap-2 border-t border-[#d5cdba] pt-2.5"
              >
                <label className="flex flex-col gap-1">
                  <span className="font-pixel-display text-[8px] text-[#575045]">
                    OR CUSTOM DATE &amp; TIME (LOCAL)
                  </span>
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="datetime-local"
                      value={view.customLocalValue}
                      min={toLocalDateTimeInputValue(Date.now() + 60_000)}
                      onChange={(event) =>
                        setView({
                          ...view,
                          customLocalValue: event.target.value,
                        })
                      }
                      className="flex-1 min-w-0 min-h-[42px] bg-white border-2 border-[#1d1b18] px-2 font-pixel-body text-xl text-[#1d1b18]"
                    />
                    <button
                      type="submit"
                      className="pixel-btn-surface min-h-[42px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer shrink-0"
                    >
                      NEXT
                    </button>
                  </div>
                </label>
              </form>

              {errorMessage ? (
                <div
                  role="alert"
                  className="bg-[#fbe8e5] border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#701c11]"
                >
                  {errorMessage}
                </div>
              ) : null}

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
          ) : view.kind === 'edit_reminder' ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void executeSaveReminder(view.draft);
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
                    REMIND WHO
                  </span>
                  <select
                    value={view.draft.threadId}
                    onChange={(event) => handleEditReminderRecipientChange(event.target.value)}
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
                    TRANSLATE &amp; VOICE
                  </span>
                  <select
                    value={view.draft.targetLanguageCode}
                    onChange={(event) =>
                      setView({
                        kind: 'edit_reminder',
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
                  DATE &amp; TIME (LOCAL)
                </span>
                <input
                  type="datetime-local"
                  value={toLocalDateTimeInputValue(view.draft.remindAt)}
                  min={toLocalDateTimeInputValue(Date.now() + 60_000)}
                  onChange={(event) => {
                    const nextMs = Date.parse(event.target.value);
                    if (Number.isFinite(nextMs)) {
                      setView({
                        kind: 'edit_reminder',
                        draft: { ...view.draft, remindAt: nextMs },
                      });
                    }
                  }}
                  disabled={sending}
                  className="min-h-[42px] bg-white border-2 border-[#1d1b18] px-2 font-pixel-body text-xl text-[#1d1b18]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-pixel-display text-[8px] text-[#575045]">
                  REMINDER TEXT
                </span>
                <textarea
                  rows={3}
                  maxLength={maxChars}
                  value={view.draft.reminderText}
                  onChange={(event) =>
                    setView({
                      kind: 'edit_reminder',
                      draft: { ...view.draft, reminderText: event.target.value },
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
                  disabled={!view.draft.reminderText.trim() || sending}
                  className="pixel-btn-primary flex-1 min-h-[42px] px-3 flex items-center justify-center gap-2 font-pixel-display text-[9px] cursor-pointer disabled:opacity-50"
                >
                  <Bell className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
                  <span>{sending ? 'SAVING...' : 'SAVE REMINDER'}</span>
                </button>
              </div>
            </form>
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
            <div className="flex flex-col gap-3.5">
              <form onSubmit={handlePlanSubmit} className="flex flex-col gap-3">
                <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                  Speak or type what you need: message someone, schedule a reminder, call a family member, or open a room.
                </p>

                <div className="flex flex-col gap-1">
                  <textarea
                    rows={3}
                    value={promptText}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setPromptText(nextValue);
                      if (errorMessage && nextValue.trim().length <= maxChars) {
                        setErrorMessage(null);
                      }
                    }}
                    disabled={isBusy}
                    placeholder={
                      recording
                        ? `Listening (${remainingSeconds ?? 75}s left)...`
                        : transcribing
                          ? 'Transcribing speech...'
                          : planning
                            ? 'Planning action...'
                            : 'e.g. Remind Amma at 8pm to take medicine, or Tell Appa I reached'
                    }
                    className="w-full bg-white border-2 border-[#1d1b18] p-2.5 font-pixel-body text-xl leading-snug text-[#1d1b18] placeholder:text-[#6b6356] resize-none focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
                  />
                  {promptText.length > 0 ? (
                    <div className="flex justify-end">
                      <span
                        className={`font-pixel-display text-[8px] ${
                          isOverCharLimit ? 'text-[#b93524]' : 'text-[#575045]'
                        }`}
                      >
                        {trimmedPrompt.length}/{maxChars}
                      </span>
                    </div>
                  ) : null}
                </div>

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
                        ? `STOP (${remainingSeconds ?? 75}S)`
                        : transcribing
                          ? 'HEARING...'
                          : 'VOICE'}
                    </span>
                  </button>

                  <button
                    type="submit"
                    disabled={!trimmedPrompt || isOverCharLimit || isBusy || recording}
                    className="pixel-btn-primary flex-1 min-h-[44px] px-3 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
                  >
                    {planning ? 'THINKING...' : 'GO'}
                  </button>
                </div>
              </form>

              {reminders.length > 0 ? (
                <section className="border-t-2 border-[#d5cdba] pt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
                      <span>UPCOMING REMINDERS</span>
                    </span>
                    <span className="font-pixel-display text-[8px] text-[#575045]">
                      {isDemo ? `${reminders.length}/5 ACTIVE` : `${reminders.length} ACTIVE`}
                    </span>
                  </div>

                  <ul className="flex flex-col gap-2">
                    {reminders.map((rem) => (
                      <li
                        key={rem.id}
                        className="bg-white border-2 border-[#1d1b18] p-2.5 flex items-start justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                          <span className="font-pixel-display text-[8px] text-[#575045] uppercase truncate">
                            TO {rem.recipientLabel} · {getLanguageLabel(rem.targetLanguageCode)}
                          </span>
                          <span className="font-pixel-body text-lg leading-tight text-[#1d1b18]">
                            {formatLocalReminderDateTime(rem.remindAt)}
                          </span>
                          <p className="font-pixel-body text-xl leading-snug text-[#1d1b18] break-words">
                            {rem.originalText}
                          </p>
                        </div>
                        {rem.canCancel && onCancelReminder ? (
                          <button
                            type="button"
                            disabled={cancellingId === rem.id}
                            onClick={() => void handleCancelSavedReminder(rem.id)}
                            className="pixel-btn-surface min-h-[34px] px-2.5 font-pixel-display text-[8px] text-[#701c11] shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {cancellingId === rem.id ? 'WAIT...' : 'CANCEL'}
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
