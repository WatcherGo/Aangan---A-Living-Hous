import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { transcribeAudioClip, translateAndSpeakMessage } from '../../services/sarvamService';
import { SARVAM_LANGUAGES, SarvamLanguageCode } from '../../types/family';
import { ItemVoiceStory, PlacedRoomItem } from '../../types/itemCapture';
import {
  PixelCloseIcon,
  PixelMicIcon,
  PixelSpeakerOnIcon,
  PixelTrashIcon,
} from '../pixel/PixelIcons';

interface ItemStoryPanelProps {
  item: PlacedRoomItem;
  voiceEnabled?: boolean;
  onClose: () => void;
  onSaveStory: (id: string, story: ItemVoiceStory) => void;
  onDeleteItem: (id: string) => void;
}

function resolveDefaultLanguage(languageCode?: string): SarvamLanguageCode {
  if (languageCode) {
    const matched = SARVAM_LANGUAGES.find((lang) => lang.code === languageCode);
    if (matched) return matched.code;
  }
  return 'hi-IN';
}

export const ItemStoryPanel: React.FC<ItemStoryPanelProps> = ({
  item,
  voiceEnabled = true,
  onClose,
  onSaveStory,
  onDeleteItem,
}) => {
  const [targetLanguage, setTargetLanguage] = useState<SarvamLanguageCode>(() =>
    resolveDefaultLanguage(item.story?.languageCode),
  );
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(true);
  const playRequestIdRef = useRef(0);

  const stopAudio = useCallback(() => {
    playRequestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setPlayingAudio(false);
    setLoadingAudio(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAudio();
    };
  }, [stopAudio]);

  useEffect(() => {
    stopAudio();
    setTranslatedText(null);
    setErrorMessage(null);
    setTargetLanguage(resolveDefaultLanguage(item.story?.languageCode));
  }, [item.id, item.story?.languageCode, stopAudio]);

  const { recording, transcribing, toggleRecording } = useVoiceRecorder({
    maxDurationMs: 25000,
    onTranscribed: (result) => {
      setErrorMessage(null);
      setTranslatedText(null);
      onSaveStory(item.id, {
        transcript: result.transcript,
        languageCode: result.languageCode,
        recordedAtIso: new Date().toISOString(),
      });
    },
    onError: (message) => {
      setErrorMessage(message);
    },
  });

  const handleRecordClick = () => {
    if (!voiceEnabled) return;
    stopAudio();
    setErrorMessage(null);
    void toggleRecording();
  };

  const handleAudioFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!voiceEnabled) return;
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('Audio clip must be 10 MB or smaller.');
      return;
    }

    stopAudio();
    setErrorMessage(null);
    setUploadingAudio(true);
    try {
      const result = await transcribeAudioClip(file);
      if (!mountedRef.current) return;
      setTranslatedText(null);
      onSaveStory(item.id, {
        transcript: result.transcript,
        languageCode: result.languageCode,
        recordedAtIso: new Date().toISOString(),
      });
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not transcribe uploaded audio clip.',
      );
    } finally {
      if (mountedRef.current) {
        setUploadingAudio(false);
      }
    }
  };

  const handlePlayClick = async () => {
    if (!voiceEnabled) return;
    if (playingAudio || loadingAudio) {
      stopAudio();
      return;
    }
    const transcript = item.story?.transcript?.trim();
    if (!transcript) return;

    setErrorMessage(null);
    setLoadingAudio(true);
    const reqId = playRequestIdRef.current + 1;
    playRequestIdRef.current = reqId;

    try {
      const result = await translateAndSpeakMessage({
        text: transcript,
        targetLanguageCode: targetLanguage,
        speaker: 'priya',
      });
      if (!mountedRef.current || playRequestIdRef.current !== reqId) return;

      setTranslatedText(result.translatedText);

      const audio = new Audio(`data:audio/wav;base64,${result.audioBase64}`);
      audioRef.current = audio;

      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        if (mountedRef.current) {
          setPlayingAudio(false);
        }
      };

      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        if (mountedRef.current) {
          setPlayingAudio(false);
          setErrorMessage('Could not play generated voice audio.');
        }
      };

      setLoadingAudio(false);
      setPlayingAudio(true);
      await audio.play();
    } catch (err) {
      if (!mountedRef.current || playRequestIdRef.current !== reqId) return;
      stopAudio();
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not translate and play voice story.',
      );
    }
  };

  const handleDelete = () => {
    stopAudio();
    onDeleteItem(item.id);
  };

  const handleClose = () => {
    stopAudio();
    onClose();
  };

  const hasStory = Boolean(item.story?.transcript?.trim());

  return (
    <div
      role="dialog"
      aria-label={`Voice story for ${item.name}`}
      className="absolute bottom-2 inset-x-3 z-30 bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2 max-w-[420px] sm:left-auto sm:right-3 sm:w-[340px]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#1d1b18] pb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase truncate">
            {item.name}
          </span>
          {item.story?.languageCode ? (
            <span className="bg-[#d5cdba] border border-[#1d1b18] px-1 py-0.5 font-pixel-display text-[6px] text-[#1d1b18] uppercase shrink-0">
              {item.story.languageCode}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close item story panel"
          className="pixel-btn-surface min-h-[26px] min-w-[26px] flex items-center justify-center border border-[#1d1b18] text-[#1d1b18] cursor-pointer shrink-0"
        >
          <PixelCloseIcon className="w-3 h-3" />
        </button>
      </div>

      <div className="bg-white border border-[#1d1b18] px-2 py-1.5 max-h-[84px] overflow-y-auto">
        {hasStory ? (
          <p className="font-pixel-body text-base leading-snug text-[#1d1b18] break-words">
            {item.story?.transcript}
          </p>
        ) : (
          <p className="font-pixel-body text-base leading-snug text-[#575045]">
            No story recorded yet.
          </p>
        )}
        {translatedText ? (
          <p className="font-pixel-body text-base leading-snug text-[#2f5d50] border-t border-[#d5cdba] mt-1 pt-1 break-words">
            {translatedText}
          </p>
        ) : null}
      </div>

      {errorMessage ? (
        <p className="font-pixel-body text-sm leading-tight text-[#b93524] bg-[#fae9e7] border border-[#b93524] px-2 py-1">
          {errorMessage}
        </p>
      ) : null}

      {voiceEnabled ? (
        <>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleRecordClick}
              disabled={transcribing || uploadingAudio}
              className={`min-h-[32px] px-2.5 flex items-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                recording
                  ? 'bg-[#b93524] text-white'
                  : 'pixel-btn-surface text-[#1d1b18]'
              }`}
            >
              <PixelMicIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {transcribing || uploadingAudio ? 'SAVING...' : recording ? 'STOP' : 'RECORD'}
              </span>
            </button>

            <select
              aria-label="Playback language"
              value={targetLanguage}
              onChange={(event) => {
                setTargetLanguage(event.target.value as SarvamLanguageCode);
                setTranslatedText(null);
              }}
              disabled={!hasStory || recording || transcribing || uploadingAudio}
              className="min-h-[32px] flex-1 min-w-[96px] bg-white border-2 border-[#1d1b18] px-1.5 font-pixel-body text-base text-[#1d1b18] disabled:opacity-60"
            >
              {SARVAM_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handlePlayClick()}
              disabled={!hasStory || recording || transcribing || uploadingAudio}
              className={`min-h-[32px] px-2.5 flex items-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                playingAudio || loadingAudio
                  ? 'bg-[#1d1b18] text-[#f6f2e8]'
                  : 'pixel-btn-surface text-[#1d1b18]'
              }`}
            >
              <PixelSpeakerOnIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {loadingAudio ? 'WAIT...' : playingAudio ? 'STOP' : 'PLAY'}
              </span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <input
              type="file"
              accept="audio/*"
              disabled={recording || transcribing || uploadingAudio}
              onClick={(event) => {
                event.currentTarget.value = '';
              }}
              onChange={(event) => void handleAudioFileSelected(event)}
              aria-label="Upload audio clip for voice story"
              className="min-w-0 flex-1 bg-white border border-[#1d1b18] p-0.5 font-pixel-body text-sm text-[#1d1b18] cursor-pointer disabled:opacity-60 file:mr-2 file:min-h-[24px] file:px-1.5 file:border file:border-[#1d1b18] file:bg-[#eae4d3] file:text-[#1d1b18] file:font-pixel-display file:text-[6px] file:uppercase file:cursor-pointer"
            />
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-[28px] px-2 flex items-center gap-1 bg-[#b93524] border border-[#1d1b18] text-white font-pixel-display text-[7px] uppercase cursor-pointer shrink-0"
            >
              <PixelTrashIcon className="w-3 h-3 shrink-0" />
              <span>DELETE</span>
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="font-pixel-display text-[7px] text-[#575045] uppercase">
            Sign up to use voice
          </span>
          <button
            type="button"
            onClick={handleDelete}
            className="min-h-[28px] px-2 flex items-center gap-1 bg-[#b93524] border border-[#1d1b18] text-white font-pixel-display text-[7px] uppercase cursor-pointer shrink-0"
          >
            <PixelTrashIcon className="w-3 h-3 shrink-0" />
            <span>DELETE</span>
          </button>
        </div>
      )}
    </div>
  );
};
