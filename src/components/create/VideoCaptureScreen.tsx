import React, { useEffect, useRef, useState } from 'react';
import { learnPetBehavior } from '../../services/aiService';
import {
  EphemeralVideoClip,
  PetAppearanceParams,
  PetBehaviorProfile,
  PetPhoto,
  PetSpriteSheet,
  SavedPet,
} from '../../types/pet';
import {
  analyzeVideoMotionFallback,
  probeVideoDuration,
} from '../../utils/localMotionFallback';
import { createPixelSpriteFromPhoto } from '../../utils/pixelSpriteGenerator';
import { PixelLockIcon, PixelTrashIcon, PixelVideoIcon } from '../pixel/PixelIcons';

interface VideoCaptureScreenProps {
  photos: PetPhoto[];
  videoClip: EphemeralVideoClip | null;
  petNameDraft: string;
  onChangePetNameDraft: (name: string) => void;
  onSetVideoClip: (clip: EphemeralVideoClip) => void;
  onClearVideoClip: () => void;
  onPetCreated: (pet: SavedPet) => Promise<void>;
}

type VideoMode = 'upload' | 'camera';
type AnalysisStage =
  | 'idle'
  | 'learning-behavior'
  | 'local-fallback'
  | 'building-sprite'
  | 'awaiting-name'
  | 'saving';

const MAX_VIDEO_SECONDS = 30;
const MIN_RECOMMENDED_SECONDS = 15;
const ALLOWED_UPLOAD_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const VideoCaptureScreen: React.FC<VideoCaptureScreenProps> = ({
  photos,
  videoClip,
  petNameDraft,
  onChangePetNameDraft,
  onSetVideoClip,
  onClearVideoClip,
  onPetCreated,
}) => {
  const [mode, setMode] = useState<VideoMode>('upload');
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [videoDeletedNotice, setVideoDeletedNotice] = useState<string | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);

  const [analysisStage, setAnalysisStage] = useState<AnalysisStage>('idle');
  const [learnedBehavior, setLearnedBehavior] = useState<PetBehaviorProfile | null>(null);
  const [learnedAppearance, setLearnedAppearance] = useState<PetAppearanceParams | null>(
    null,
  );
  const [generatedSprite, setGeneratedSprite] = useState<PetSpriteSheet | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);

  const releaseVideoElement = (video: HTMLVideoElement | null) => {
    if (!video) return;
    try {
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
    } catch {
      // Ignore cleanup errors on detached media elements
    }
  };

  const stopCameraResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    recorderRef.current = null;
    chunksRef.current = [];
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    releaseVideoElement(liveVideoRef.current);
    setCameraActive(false);
    setIsRecording(false);
    setElapsedSeconds(0);
    elapsedRef.current = 0;
  };

  useEffect(() => {
    return () => {
      stopCameraResources();
      releaseVideoElement(previewVideoRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (cameraActive && liveVideoRef.current && streamRef.current) {
      liveVideoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive]);

  const handleModeSwitch = (nextMode: VideoMode) => {
    if (nextMode === mode) return;
    stopCameraResources();
    setErrorMessage(null);
    setWarningMessage(null);
    setMode(nextMode);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setWarningMessage(null);
    setVideoDeletedNotice(null);
    setFallbackReason(null);

    const normalizedMime = (file.type || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_UPLOAD_VIDEO_MIMES.has(normalizedMime)) {
      setErrorMessage('Please select an MP4, WebM, or QuickTime video file.');
      return;
    }

    try {
      const rawDuration = await probeVideoDuration(file);
      const duration = Math.round(rawDuration);

      if (duration > MAX_VIDEO_SECONDS) {
        setWarningMessage(
          `VIDEO IS ${duration}s. MAXIMUM ALLOWED IS ${MAX_VIDEO_SECONDS}s. PLEASE PICK A 15-30s CLIP.`,
        );
        return;
      }

      if (duration > 0 && duration < MIN_RECOMMENDED_SECONDS) {
        setWarningMessage(
          `VIDEO IS ${duration}s. RECOMMENDED LENGTH IS 15-30s FOR BEST BEHAVIOR LEARNING.`,
        );
      }

      const objectUrl = URL.createObjectURL(file);
      onSetVideoClip({
        blob: file,
        objectUrl,
        mimeType: normalizedMime,
        durationSeconds: duration,
        source: 'upload',
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not read video file metadata.',
      );
    }
  };

  const handleEnableCamera = async () => {
    setErrorMessage(null);
    setWarningMessage(null);
    setVideoDeletedNotice(null);
    setFallbackReason(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage('Camera access is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setErrorMessage('Camera unavailable or permission denied.');
    }
  };

  const handleStartRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;

    if (typeof MediaRecorder === 'undefined') {
      setErrorMessage('MediaRecorder is not supported in this browser.');
      return;
    }

    setErrorMessage(null);
    setWarningMessage(null);
    setVideoDeletedNotice(null);
    setFallbackReason(null);
    chunksRef.current = [];
    elapsedRef.current = 0;
    setElapsedSeconds(0);

    try {
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : MediaRecorder.isTypeSupported('video/mp4')
            ? 'video/mp4'
            : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalDuration = elapsedRef.current;
        const resolvedMime = (recorder.mimeType || 'video/webm').split(';')[0].trim();
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        chunksRef.current = [];

        stopCameraResources();

        if (blob.size === 0) {
          setErrorMessage('Recorded clip was empty. Please try again.');
          return;
        }

        if (finalDuration < MIN_RECOMMENDED_SECONDS) {
          setWarningMessage(
            `CLIP IS ${finalDuration}s. RECOMMENDED LENGTH IS 15-30s FOR BEHAVIOR LEARNING.`,
          );
        }

        const objectUrl = URL.createObjectURL(blob);
        onSetVideoClip({
          blob,
          objectUrl,
          mimeType: resolvedMime,
          durationSeconds: finalDuration,
          source: 'camera',
        });
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
        if (elapsedRef.current >= MAX_VIDEO_SECONDS) {
          if (recorderRef.current && recorderRef.current.state === 'recording') {
            recorderRef.current.stop();
          }
        }
      }, 1000);
    } catch {
      stopCameraResources();
      setErrorMessage('Unable to start video recording on this device.');
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const handleClearVideo = () => {
    setWarningMessage(null);
    setErrorMessage(null);
    setFallbackReason(null);
    releaseVideoElement(previewVideoRef.current);
    onClearVideoClip();
  };

  const finalizeAndSavePet = async (
    name: string,
    behavior: PetBehaviorProfile,
    appearance: PetAppearanceParams | null,
    sprite: PetSpriteSheet,
  ) => {
    const cleanName = name.trim();
    if (!cleanName) {
      setAnalysisStage('awaiting-name');
      return;
    }

    setAnalysisStage('saving');
    setErrorMessage(null);

    try {
      const petId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `pet_${Date.now()}`;

      await onPetCreated({
        id: petId,
        name: cleanName,
        behavior,
        appearance: appearance ?? undefined,
        sprite,
        createdAtIso: new Date().toISOString(),
      });
    } catch (err) {
      setAnalysisStage('awaiting-name');
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save pet to IndexedDB.',
      );
    }
  };

  const buildLocalPixelSprite = async (
    behavior: PetBehaviorProfile,
    appearance: PetAppearanceParams | null,
  ) => {
    setAnalysisStage('building-sprite');
    setErrorMessage(null);

    const frontPhoto = photos.find((p) => p.angle === 'front') ?? photos[0];
    if (!frontPhoto) {
      setAnalysisStage('idle');
      setErrorMessage('Front photo is missing. Go back and upload at least 3 photos.');
      return;
    }

    try {
      const sprite = await createPixelSpriteFromPhoto(
        frontPhoto.dataUrl,
        behavior.coatColors,
      );
      setGeneratedSprite(sprite);
      // Always show the confirmation card ("VIDEO DELETED - BEHAVIOR SAVED") before entering the room
      setAnalysisStage('awaiting-name');
    } catch (err) {
      setAnalysisStage('idle');
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to render local 64x64 sprite.',
      );
    } finally {
      if (appearance) {
        setLearnedAppearance(appearance);
      }
    }
  };

  const handleAnalyzeAndCreate = async () => {
    if (!videoClip) return;

    const frontPhoto = photos.find((p) => p.angle === 'front') ?? photos[0];
    if (!frontPhoto) {
      setErrorMessage('Front photo is missing. Go back and upload at least 3 photos.');
      return;
    }

    setErrorMessage(null);
    setWarningMessage(null);
    setVideoDeletedNotice(null);
    setFallbackReason(null);
    setAnalysisStage('learning-behavior');

    // Keep local references strictly inside this call scope so finally wipes everything
    let transientBlob: Blob | null = videoClip.blob;
    const transientMime = videoClip.mimeType;
    const transientDuration = videoClip.durationSeconds;

    let behaviorResult: PetBehaviorProfile | null = null;
    let appearanceResult: PetAppearanceParams | null = null;

    try {
      const response = await learnPetBehavior(
        photos,
        transientBlob,
        transientMime,
        transientDuration,
      );
      behaviorResult = {
        ...response.behavior,
        analysisSource: response.behavior.analysisSource ?? 'gemini',
      };
      appearanceResult = response.appearance;
    } catch (serverErr) {
      const reason =
        serverErr instanceof Error ? serverErr.message : 'Server analysis unavailable.';
      setFallbackReason(reason);
      setAnalysisStage('local-fallback');

      try {
        const localResult = await analyzeVideoMotionFallback(
          frontPhoto.dataUrl,
          transientBlob,
          transientDuration,
        );
        behaviorResult = localResult.behavior;
        appearanceResult = localResult.appearance;
      } catch (fallbackErr) {
        setAnalysisStage('idle');
        setErrorMessage(
          fallbackErr instanceof Error
            ? fallbackErr.message
            : 'Both server and local motion analysis failed.',
        );
      }
    } finally {
      // Unconditionally release camera tracks, preview video element, blob ref, and object URL
      transientBlob = null;
      stopCameraResources();
      releaseVideoElement(previewVideoRef.current);
      onClearVideoClip();

      if (behaviorResult) {
        setVideoDeletedNotice('VIDEO DELETED - BEHAVIOR SAVED');
      } else {
        setVideoDeletedNotice('VIDEO DELETED FROM MEMORY');
      }
    }

    if (behaviorResult) {
      setLearnedBehavior(behaviorResult);
      setLearnedAppearance(appearanceResult);
      await buildLocalPixelSprite(behaviorResult, appearanceResult);
    }
  };

  const handleNameSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!learnedBehavior || !generatedSprite) return;
    if (!petNameDraft.trim()) {
      setErrorMessage('Enter a name for your pet.');
      return;
    }
    await finalizeAndSavePet(
      petNameDraft,
      learnedBehavior,
      learnedAppearance,
      generatedSprite,
    );
  };

  const handleResetBehavior = () => {
    setLearnedBehavior(null);
    setLearnedAppearance(null);
    setGeneratedSprite(null);
    setVideoDeletedNotice(null);
    setFallbackReason(null);
    setErrorMessage(null);
    setAnalysisStage('idle');
  };

  const isBusy =
    analysisStage === 'learning-behavior' ||
    analysisStage === 'local-fallback' ||
    analysisStage === 'building-sprite' ||
    analysisStage === 'saving';

  const formattedSizeMb = videoClip
    ? `${(videoClip.blob.size / (1024 * 1024)).toFixed(2)} MB`
    : '';

  return (
    <div className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-y-auto">
      {/* Privacy notice */}
      <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex items-start gap-2.5 shrink-0">
        <PixelLockIcon className="w-4 h-4 text-[#1d1b18] shrink-0 mt-0.5" />
        <p className="font-pixel-display text-[9px] leading-relaxed text-[#1d1b18]">
          VIDEO STAYS IN MEMORY ONLY AND IS DELETED RIGHT AFTER ANALYSIS.
        </p>
      </div>

      {videoDeletedNotice ? (
        <div
          role="status"
          className="bg-[#d4deb3] text-[#1e2819] border-2 border-[#1d1b18] px-3 py-2 font-pixel-display text-[10px] text-center shrink-0"
        >
          {videoDeletedNotice}
        </div>
      ) : null}

      {fallbackReason && learnedBehavior ? (
        <div
          role="status"
          className="bg-[#eae4d3] text-[#1d1b18] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-tight shrink-0"
        >
          LOCAL MOTION ANALYSIS USED ({fallbackReason})
        </div>
      ) : null}

      {warningMessage ? (
        <div
          role="status"
          className="bg-[#f4b41b] text-[#1d1b18] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-tight shrink-0"
        >
          {warningMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="bg-[#b93524] text-white border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-tight shrink-0"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* Busy status */}
      {isBusy ? (
        <div className="flex-1 bg-[#d4deb3] border-2 border-[#1d1b18] p-5 flex flex-col items-center justify-center gap-3 text-center">
          <p className="font-pixel-display text-xs text-[#1e2819] leading-relaxed">
            {analysisStage === 'learning-behavior'
              ? 'LEARNING BEHAVIOR FROM VIDEO...'
              : analysisStage === 'local-fallback'
                ? 'RUNNING LOCAL MOTION ANALYSIS...'
                : analysisStage === 'building-sprite'
                  ? 'PIXELATING 64x64 SPRITE LOCALLY...'
                  : 'SAVING TO DEVICE...'}
          </p>
          <p className="font-pixel-body text-xl text-[#1e2819]">
            {analysisStage === 'learning-behavior'
              ? 'Video buffer is wiped from memory right after.'
              : analysisStage === 'local-fallback'
                ? 'Measuring frame motion and coat tones on device.'
                : analysisStage === 'building-sprite'
                  ? 'Quantizing coat colors on HTML5 Canvas.'
                  : 'Saving name, behavior, appearance, and sprite only.'}
          </p>
        </div>
      ) : analysisStage === 'awaiting-name' && learnedBehavior && generatedSprite ? (
        <form
          onSubmit={handleNameSubmit}
          className="flex-1 bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col justify-between gap-3"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-pixel-display text-[11px] text-[#1d1b18]">
                NAME YOUR PIXELPET
              </h2>
              <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
                {learnedBehavior.analysisSource === 'local-motion' ? 'LOCAL' : 'SERVER'}
              </span>
            </div>

            <div className="bg-[#d4deb3] border-2 border-[#1d1b18] p-3 flex items-center gap-3">
              <div className="w-24 h-24 bg-[#f6f2e8] border-2 border-[#1d1b18] flex items-center justify-center shrink-0 p-2">
                <img
                  src={generatedSprite.spriteDataUrl}
                  alt={learnedBehavior.species}
                  className="pixel-img w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex flex-col gap-1">
                <p className="font-pixel-display text-[10px] text-[#1e2819] uppercase truncate">
                  {learnedBehavior.species}
                </p>
                <p className="font-pixel-body text-lg leading-tight text-[#1e2819]">
                  {learnedBehavior.personalitySummary}
                </p>
                <div className="flex items-center gap-1 pt-0.5">
                  {learnedBehavior.coatColors.map((hex) => (
                    <span
                      key={hex}
                      title={hex}
                      className="w-3.5 h-3.5 border border-[#1d1b18] inline-block"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white border-2 border-[#1d1b18] p-2.5 grid grid-cols-2 gap-x-3 gap-y-1 font-pixel-body text-lg leading-tight text-[#1d1b18]">
              <span>ENERGY: {learnedBehavior.energyStyle.toUpperCase()}</span>
              <span>SOCIAL: {learnedBehavior.socialStyle.toUpperCase()}</span>
              <span>IDLE: {learnedBehavior.idleHabit.replace(/_/g, ' ').toUpperCase()}</span>
              <span>
                SCORE: {Math.round(learnedBehavior.energyLevel * 100)}%
              </span>
            </div>

            {learnedAppearance ? (
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[8px] text-[#575045]">
                  3D APPEARANCE PARAMS
                </span>
                <div className="grid grid-cols-3 gap-x-2 gap-y-1 font-pixel-body text-lg leading-tight text-[#1d1b18] uppercase">
                  <span>COAT: {learnedAppearance.coat}</span>
                  <span>EARS: {learnedAppearance.ears}</span>
                  <span>TAIL: {learnedAppearance.tail}</span>
                  <span>SIZE: {learnedAppearance.size}</span>
                  <span>VOICE: {learnedAppearance.voice}</span>
                  <span>COLLAR: {learnedAppearance.collar}</span>
                </div>
              </div>
            ) : null}

            <label className="flex flex-col gap-1.5">
              <span className="font-pixel-display text-[10px] text-[#1d1b18]">
                PET NAME
              </span>
              <input
                type="text"
                maxLength={18}
                value={petNameDraft}
                onChange={(e) => onChangePetNameDraft(e.target.value)}
                placeholder="E.G. MOCHI"
                autoFocus
                className="w-full min-h-[44px] bg-white border-2 border-[#1d1b18] px-3 py-2 font-pixel-display text-xs text-[#1d1b18] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
              />
            </label>
          </div>

          <button
            type="submit"
            className="pixel-btn-primary w-full min-h-[48px] px-4 py-3 font-pixel-display text-xs cursor-pointer"
          >
            SAVE &amp; ENTER ROOM
          </button>
        </form>
      ) : learnedBehavior && !generatedSprite ? (
        <div className="flex-1 bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-2.5">
            <h2 className="font-pixel-display text-[10px] text-[#1d1b18]">
              LEARNED BEHAVIOR PROFILE
            </h2>
            <div className="bg-[#d4deb3] border-2 border-[#1d1b18] p-3 flex flex-col gap-2 font-pixel-body text-xl text-[#1e2819]">
              <p className="leading-tight">
                <strong>SPECIES:</strong> {learnedBehavior.species}
              </p>
              <p className="leading-tight">
                <strong>STYLE:</strong> {learnedBehavior.energyStyle} / {learnedBehavior.socialStyle} / {learnedBehavior.idleHabit}
              </p>
              <p className="leading-tight">
                <strong>QUIRKS:</strong> {learnedBehavior.signatureQuirks.join(', ')}
              </p>
              <p className="leading-tight">{learnedBehavior.personalitySummary}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => buildLocalPixelSprite(learnedBehavior, learnedAppearance)}
              className="pixel-btn-primary w-full min-h-[48px] px-4 py-3 font-pixel-display text-[11px] cursor-pointer"
            >
              RETRY PIXEL SPRITE
            </button>
            <button
              type="button"
              onClick={handleResetBehavior}
              className="pixel-btn-surface w-full min-h-[44px] px-4 py-2 font-pixel-display text-[10px] cursor-pointer"
            >
              RECORD NEW VIDEO
            </button>
          </div>
        </div>
      ) : videoClip ? (
        <div className="flex-1 flex flex-col gap-3">
          <div className="bg-[#36332d] border-2 border-[#1d1b18] p-2">
            <div className="bg-[#1d1b18] border-2 border-[#1d1b18] aspect-video w-full overflow-hidden flex items-center justify-center">
              <video
                ref={previewVideoRef}
                src={videoClip.objectUrl}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] px-3 py-2 flex items-center justify-between font-pixel-body text-xl text-[#1d1b18]">
            <span>
              {videoClip.source === 'camera' ? 'CAMERA CLIP' : 'UPLOADED CLIP'} ({videoClip.durationSeconds}s)
            </span>
            <span>{formattedSizeMb} / RAM ONLY</span>
          </div>

          <label className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-1.5">
            <span className="font-pixel-display text-[9px] text-[#1d1b18]">
              PET NAME (OPTIONAL NOW)
            </span>
            <input
              type="text"
              maxLength={18}
              value={petNameDraft}
              onChange={(e) => onChangePetNameDraft(e.target.value)}
              placeholder="E.G. MOCHI"
              className="w-full min-h-[40px] bg-white border-2 border-[#1d1b18] px-2.5 py-1.5 font-pixel-display text-xs text-[#1d1b18] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            />
          </label>

          <div className="flex flex-col gap-2 mt-auto pt-1">
            <button
              type="button"
              onClick={handleAnalyzeAndCreate}
              className="pixel-btn-primary w-full min-h-[48px] px-4 py-3 font-pixel-display text-xs tracking-wide cursor-pointer whitespace-nowrap"
            >
              ANALYZE &amp; CREATE PET
            </button>

            <button
              type="button"
              onClick={handleClearVideo}
              className="pixel-btn-surface w-full min-h-[44px] px-4 py-2 font-pixel-display text-[10px] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <PixelTrashIcon className="w-3.5 h-3.5 text-[#1d1b18]" />
              <span>CLEAR / DELETE VIDEO</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleModeSwitch('upload')}
              className={`min-h-[44px] font-pixel-display text-[9px] sm:text-[10px] border-2 border-[#1d1b18] cursor-pointer px-2 ${
                mode === 'upload'
                  ? 'bg-[#1d1b18] text-[#f6f2e8]'
                  : 'bg-[#f6f2e8] text-[#1d1b18]'
              }`}
            >
              UPLOAD VIDEO
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('camera')}
              className={`min-h-[44px] font-pixel-display text-[9px] sm:text-[10px] border-2 border-[#1d1b18] cursor-pointer px-2 ${
                mode === 'camera'
                  ? 'bg-[#1d1b18] text-[#f6f2e8]'
                  : 'bg-[#f6f2e8] text-[#1d1b18]'
              }`}
            >
              LIVE CAMERA
            </button>
          </div>

          {mode === 'upload' ? (
            <div className="flex-1 bg-[#f6f2e8] border-2 border-[#1d1b18] p-4 flex flex-col items-center justify-center gap-4 text-center">
              <input
                ref={uploadInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={handleFileUpload}
                className="hidden"
                aria-label="Upload short pet video"
              />

              <div className="w-full flex-1 min-h-[180px] bg-[#d4deb3] border-2 border-dashed border-[#1e2819] flex flex-col items-center justify-center gap-3 p-4">
                <PixelVideoIcon className="w-8 h-8 text-[#1e2819]" />
                <p className="font-pixel-display text-[10px] leading-relaxed text-[#1e2819]">
                  15-30 SECOND CLIP
                </p>
                <p className="font-pixel-body text-xl leading-tight text-[#1e2819]">
                  MP4, WebM, or MOV. Held in memory only.
                </p>
              </div>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="pixel-btn-primary w-full min-h-[48px] px-4 py-3 font-pixel-display text-xs cursor-pointer whitespace-nowrap"
              >
                CHOOSE VIDEO FILE
              </button>
            </div>
          ) : (
            <div className="flex-1 bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col justify-between gap-3">
              <div className="bg-[#36332d] border-2 border-[#1d1b18] p-2 flex-1 min-h-[200px] flex flex-col">
                <div className="bg-[#d4deb3] border-2 border-[#1d1b18] flex-1 flex items-center justify-center overflow-hidden">
                  {cameraActive ? (
                    <video
                      ref={liveVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="p-4 text-center flex flex-col items-center gap-2">
                      <PixelVideoIcon className="w-8 h-8 text-[#1e2819]" />
                      <p className="font-pixel-display text-[10px] text-[#1e2819]">
                        RECORD 15-30 SECONDS
                      </p>
                      <p className="font-pixel-body text-xl leading-tight text-[#1e2819]">
                        Camera turns off right after capture.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {isRecording ? (
                <div className="flex flex-col gap-2">
                  <div className="bg-[#1d1b18] text-[#f6f2e8] border-2 border-[#1d1b18] px-3 py-2 flex items-center justify-between font-pixel-display text-[10px]">
                    <span>REC</span>
                    <span>
                      {String(elapsedSeconds).padStart(2, '0')}s / {MAX_VIDEO_SECONDS}s
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="pixel-btn-primary w-full min-h-[48px] px-4 py-3 font-pixel-display text-xs cursor-pointer"
                  >
                    STOP RECORDING
                  </button>
                </div>
              ) : cameraActive ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={stopCameraResources}
                    className="pixel-btn-surface min-h-[48px] px-3 font-pixel-display text-[10px] cursor-pointer"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="pixel-btn-primary min-h-[48px] px-3 font-pixel-display text-[10px] cursor-pointer"
                  >
                    RECORD (15-30s)
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleEnableCamera}
                  className="pixel-btn-primary w-full min-h-[48px] px-4 py-3 font-pixel-display text-xs cursor-pointer"
                >
                  ENABLE CAMERA
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
