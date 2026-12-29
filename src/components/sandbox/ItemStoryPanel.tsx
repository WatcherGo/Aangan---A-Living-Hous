import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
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
  maxChars?: number;
  onClose: () => void;
  onSaveStory: (id: string, story: ItemVoiceStory, audioBlob?: Blob) => Promise<void> | void;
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
  maxChars = 1000,
  onClose,
  onSaveStory,
  onDeleteItem,
}) => {
  const { t } = useI18n();
  const [targetLanguage, setTargetLanguage] = useState<SarvamLanguageCode>(() =>
    resolveDefaultLanguage(item.story?.languageCode),
  );
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [loadingOriginal, setLoadingOriginal] = useState(false);
  const [playingOriginal, setPlayingOriginal] = useState(false);
  const [loadingTranslate, setLoadingTranslate] = useState(false);
  const [playingTranslate, setPlayingTranslate] = useState(false);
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
    setPlayingOriginal(false);
    setLoadingOriginal(false);
    setPlayingTranslate(false);
    setLoadingTranslate(false);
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
    uploadAudio: async (audioBlob) => {
      const result = await transcribeAudioClip(audioBlob);
      const clipped = result.transcript.trim().slice(0, maxChars);
      await onSaveStory(
        item.id,
        {
          transcript: clipped,
          languageCode: result.languageCode,
          recordedAtIso: new Date().toISOString(),
        },
        audioBlob,
      );
      return { ...result, transcript: clipped };
    },
    onTranscribed: () => {
      setErrorMessage(null);
      setTranslatedText(null);
    },
    onError: (message) => {
      setErrorMessage(message);
    },
  });

  const handleRecordClick = () => {
    if (!voiceEnabled || item.canEditVoice === false) return;
    stopAudio();
    setErrorMessage(null);
    void toggleRecording();
  };

  const handleAudioFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!voiceEnabled || item.canEditVoice === false) return;
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorMessage('Audio clip must be 4 MB or smaller.');
      return;
    }

    stopAudio();
    setErrorMessage(null);
    setUploadingAudio(true);
    try {
      const result = await transcribeAudioClip(file);
      if (!mountedRef.current) return;
      const clipped = result.transcript.trim().slice(0, maxChars);
      await onSaveStory(
        item.id,
        {
          transcript: clipped,
          languageCode: result.languageCode,
          recordedAtIso: new Date().toISOString(),
        },
        file,
      );
      if (!mountedRef.current) return;
      setTranslatedText(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not save uploaded voice note.',
      );
    } finally {
      if (mountedRef.current) {
        setUploadingAudio(false);
      }
    }
  };

  const handlePlayOriginalClick = async () => {
    if (playingOriginal || loadingOriginal) {
      stopAudio();
      return;
    }
    const audioUrl = item.voiceAudioUrl;
    if (!audioUrl) return;

    stopAudio();
    setErrorMessage(null);
    setLoadingOriginal(true);
    const reqId = playRequestIdRef.current;

    try {
      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        if (mountedRef.current) {
          setPlayingOriginal(false);
        }
      };

      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        if (mountedRef.current) {
          setLoadingOriginal(false);
          setPlayingOriginal(false);
          setErrorMessage('Could not play original voice note.');
        }
      };

      await audio.play();
      if (!mountedRef.current || playRequestIdRef.current !== reqId) {
        audio.pause();
        return;
      }
      setLoadingOriginal(false);
      setPlayingOriginal(true);
    } catch (err) {
      if (!mountedRef.current || playRequestIdRef.current !== reqId) return;
      stopAudio();
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not play original voice note.',
      );
    }
  };

  const handleTranslatePlayClick = async () => {
    if (!voiceEnabled) return;
    if (playingTranslate || loadingTranslate) {
      stopAudio();
      return;
    }
    const transcript = item.story?.transcript?.trim();
    if (!transcript) return;

    stopAudio();
    setErrorMessage(null);
    setLoadingTranslate(true);
    const reqId = playRequestIdRef.current;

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
          setPlayingTranslate(false);
        }
      };

      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        if (mountedRef.current) {
          setPlayingTranslate(false);
          setErrorMessage('Could not play translated voice audio.');
        }
      };

      setLoadingTranslate(false);
      setPlayingTranslate(true);
      await audio.play();
    } catch (err) {
      if (!mountedRef.current || playRequestIdRef.current !== reqId) return;
      stopAudio();
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not translate and play voice note.',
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
  const hasOriginalAudio = Boolean(item.voiceAudioUrl);
  const canEditVoice = item.canEditVoice !== false;
  const canDelete = item.canDelete !== false;
  const busySaving = transcribing || uploadingAudio;

  return (
    <div
      role="dialog"
      aria-label={`Voice story for ${item.name}`}
      className="absolute bottom-2 inset-x-3 z-30 bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2 max-w-[420px] sm:left-auto sm:right-3 sm:w-[356px]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#1d1b18] pb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase truncate">
            {item.name}
          </span>
          {item.story?.languageCode && item.story.languageCode !== 'unknown' ? (
            <span className="bg-[#d5cdba] border border-[#1d1b18] px-1 py-0.5 font-pixel-display text-[6px] text-[#1d1b18] uppercase shrink-0">
              {item.story.languageCode}
            </span>
          ) : null}
          {item.story?.recordedByName ? (
            <span className="font-pixel-body text-sm leading-none text-[#575045] truncate shrink-0">
              {t('story.recordedBy', { name: item.story.recordedByName })}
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

      <div className="flex items-start gap-2">
        {item.pngDataUrl ? (
          <div className="w-[84px] h-[64px] shrink-0 bg-[#eae4d3] border-2 border-[#1d1b18] p-0.5 flex items-center justify-center overflow-hidden">
            <img
              src={item.pngDataUrl}
              alt={item.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
        ) : null}
        <div className="flex-1 min-w-0 bg-white border border-[#1d1b18] px-2 py-1.5 max-h-[88px] overflow-y-auto">
          {hasStory ? (
            <p className="font-pixel-body text-base leading-snug text-[#1d1b18] break-words">
              {item.story?.transcript}
            </p>
          ) : (
            <p className="font-pixel-body text-base leading-snug text-[#575045]">
              {t('story.noStory')}
            </p>
          )}
          {translatedText ? (
            <p className="font-pixel-body text-base leading-snug text-[#2f5d50] border-t border-[#d5cdba] mt-1 pt-1 break-words">
              {translatedText}
            </p>
          ) : null}
        </div>
      </div>

      {errorMessage ? (
        <p className="font-pixel-body text-sm leading-tight text-[#b93524] bg-[#fae9e7] border border-[#b93524] px-2 py-1">
          {errorMessage}
        </p>
      ) : null}

      {/* Original voice playback (no Sarvam quota required) + Translate & Play */}
      {(hasOriginalAudio || (voiceEnabled && hasStory)) ? (
        <div className="flex items-center gap-1.5 flex-wrap">
          {hasOriginalAudio ? (
            <button
              type="button"
              onClick={() => void handlePlayOriginalClick()}
              disabled={recording || busySaving}
              className={`min-h-[32px] px-2.5 flex items-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                playingOriginal || loadingOriginal
                  ? 'bg-[#1d1b18] text-[#f6f2e8]'
                  : 'bg-[#f4b41b] text-[#1d1b18]'
              }`}
            >
              <PixelSpeakerOnIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {loadingOriginal
                  ? t('story.wait')
                  : playingOriginal
                    ? t('story.stopOriginal')
                    : t('story.playOriginal')}
              </span>
            </button>
          ) : null}

          {voiceEnabled && hasStory ? (
            <>
              <select
                aria-label="Playback language"
                value={targetLanguage}
                onChange={(event) => {
                  setTargetLanguage(event.target.value as SarvamLanguageCode);
                  setTranslatedText(null);
                }}
                disabled={recording || busySaving}
                className="min-h-[32px] flex-1 min-w-[92px] bg-white border-2 border-[#1d1b18] px-1.5 font-pixel-body text-base text-[#1d1b18] disabled:opacity-60"
              >
                {SARVAM_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void handleTranslatePlayClick()}
                disabled={recording || busySaving}
                className={`min-h-[32px] px-2.5 flex items-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  playingTranslate || loadingTranslate
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'pixel-btn-surface text-[#1d1b18]'
                }`}
              >
                <PixelSpeakerOnIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {loadingTranslate
                    ? t('story.wait')
                    : playingTranslate
                      ? t('story.stopTranslate')
                      : t('story.translateAndPlay')}
                </span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {voiceEnabled && canEditVoice ? (
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={handleRecordClick}
            disabled={busySaving}
            className={`min-h-[32px] px-2.5 flex items-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0 ${
              recording
                ? 'bg-[#b93524] text-white'
                : 'pixel-btn-surface text-[#1d1b18]'
            }`}
          >
            <PixelMicIcon className="w-3.5 h-3.5 shrink-0" />
            <span>
              {busySaving
                ? t('story.saving')
                : recording
                  ? t('story.stop')
                  : t('story.record')}
            </span>
          </button>

          <input
            type="file"
            accept="audio/*"
            disabled={recording || busySaving}
            onClick={(event) => {
              event.currentTarget.value = '';
            }}
            onChange={(event) => void handleAudioFileSelected(event)}
            aria-label="Upload audio clip for voice story"
            className="min-w-0 flex-1 bg-white border border-[#1d1b18] p-0.5 font-pixel-body text-sm text-[#1d1b18] cursor-pointer disabled:opacity-60 file:mr-2 file:min-h-[24px] file:px-1.5 file:border file:border-[#1d1b18] file:bg-[#eae4d3] file:text-[#1d1b18] file:font-pixel-display file:text-[6px] file:uppercase file:cursor-pointer"
          />

          {canDelete ? (
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-[28px] px-2 flex items-center gap-1 bg-[#b93524] border border-[#1d1b18] text-white font-pixel-display text-[7px] uppercase cursor-pointer shrink-0"
            >
              <PixelTrashIcon className="w-3 h-3 shrink-0" />
              <span>{t('story.delete')}</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          {!voiceEnabled ? (
            <span className="font-pixel-display text-[7px] text-[#575045] uppercase">
              {t('story.signUpVoice')}
            </span>
          ) : (
            <span />
          )}
          {canDelete ? (
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-[28px] px-2 flex items-center gap-1 bg-[#b93524] border border-[#1d1b18] text-white font-pixel-display text-[7px] uppercase cursor-pointer shrink-0"
            >
              <PixelTrashIcon className="w-3 h-3 shrink-0" />
              <span>{t('story.delete')}</span>
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};
