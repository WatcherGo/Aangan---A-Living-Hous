import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeAudioClip, TranscribeAudioResult } from '../services/sarvamService';
import { setGlobalAudioRecording } from '../utils/demoVoicePreference';

export const PART_DURATION_MS = 25000;
export const MAX_RECORDING_PARTS = 3;
export const MAX_RECORDING_MS = PART_DURATION_MS * MAX_RECORDING_PARTS;

interface UseVoiceRecorderOptions {
  onTranscribed: (result: TranscribeAudioResult) => void;
  onError: (message: string) => void;
  uploadAudio?: (audioBlob: Blob) => Promise<TranscribeAudioResult>;
  maxDurationMs?: number;
  maxParts?: number;
}

interface RecordingSession {
  id: number;
  stream: MediaStream;
  stopRequested: boolean;
  finishing: boolean;
  partBlobs: Array<Blob | undefined>;
  stopPromises: Promise<void>[];
}

/**
 * Records audio in up to 3 sequential 25-second MediaRecorder parts on a shared mic stream
 * (75 seconds max), transcribes each valid part in order, and emits one joined result.
 */
export function useVoiceRecorder({
  onTranscribed,
  onError,
  uploadAudio,
  maxDurationMs = PART_DURATION_MS,
  maxParts = MAX_RECORDING_PARTS,
}: UseVoiceRecorderOptions) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  useEffect(() => {
    setGlobalAudioRecording(recording);
    return () => {
      setGlobalAudioRecording(false);
    };
  }, [recording]);

  const sessionRef = useRef<RecordingSession | null>(null);
  const sessionSeqRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const partTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const onTranscribedRef = useRef(onTranscribed);
  const onErrorRef = useRef(onError);
  const uploadAudioRef = useRef(uploadAudio);
  onTranscribedRef.current = onTranscribed;
  onErrorRef.current = onError;
  uploadAudioRef.current = uploadAudio;

  const clearPartTimer = useCallback(() => {
    if (partTimerRef.current !== null) {
      window.clearTimeout(partTimerRef.current);
      partTimerRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    clearPartTimer();
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, [clearPartTimer]);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  const finishSession = useCallback(
    async (session: RecordingSession) => {
      if (session.finishing) return;
      session.finishing = true;
      session.stopRequested = true;
      clearTimers();

      if (mountedRef.current) {
        setRecording(false);
        setRemainingSeconds(null);
      }

      const activeRecorder = recorderRef.current;
      recorderRef.current = null;
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        try {
          activeRecorder.stop();
        } catch {
          // Ignore stop errors if recorder already inactive
        }
      }

      try {
        await Promise.all(session.stopPromises);
      } catch {
        // Ignore recorder flush failures; check blobs below
      }

      stopTracks();
      if (sessionRef.current === session) {
        sessionRef.current = null;
      }

      if (!mountedRef.current || sessionSeqRef.current !== session.id) {
        return;
      }

      const validBlobs = session.partBlobs.filter(
        (blob): blob is Blob => Boolean(blob && blob.size > 0),
      );
      if (validBlobs.length === 0) {
        return;
      }

      setTranscribing(true);
      try {
        const uploadFn = uploadAudioRef.current ?? transcribeAudioClip;
        const results: TranscribeAudioResult[] = [];
        for (const blob of validBlobs) {
          if (!mountedRef.current || sessionSeqRef.current !== session.id) {
            return;
          }
          const result = await uploadFn(blob);
          results.push(result);
        }
        if (!mountedRef.current || sessionSeqRef.current !== session.id) {
          return;
        }

        const joinedTranscript = results
          .map((item) => item.transcript.trim())
          .filter(Boolean)
          .join(' ')
          .trim();
        const primaryResult =
          results.find((item) => item.transcript.trim().length > 0) ?? results[0];

        onTranscribedRef.current({
          requestId: primaryResult.requestId,
          transcript: joinedTranscript,
          languageCode: primaryResult.languageCode,
        });
      } catch (err) {
        if (mountedRef.current && sessionSeqRef.current === session.id) {
          onErrorRef.current(
            err instanceof Error ? err.message : 'Sarvam speech transcription failed.',
          );
        }
      } finally {
        if (mountedRef.current) {
          setTranscribing(false);
        }
      }
    },
    [clearTimers, stopTracks],
  );

  const abortSessionWithError = useCallback(
    (session: RecordingSession, message: string) => {
      session.stopRequested = true;
      session.finishing = true;
      sessionSeqRef.current += 1;
      clearTimers();

      const activeRecorder = recorderRef.current;
      recorderRef.current = null;
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        try {
          activeRecorder.stop();
        } catch {
          // Ignore stop errors after failure
        }
      }
      stopTracks();
      if (sessionRef.current === session) {
        sessionRef.current = null;
      }
      if (mountedRef.current) {
        setRecording(false);
        setRemainingSeconds(null);
        onErrorRef.current(message);
      }
    },
    [clearTimers, stopTracks],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionSeqRef.current += 1;
      clearTimers();
      if (sessionRef.current) {
        sessionRef.current.stopRequested = true;
        sessionRef.current.finishing = true;
        sessionRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore stop errors during unmount
        }
      }
      recorderRef.current = null;
      stopTracks();
    };
  }, [clearTimers, stopTracks]);

  const toggleRecording = useCallback(async () => {
    if (transcribing) return;

    if (recording && sessionRef.current) {
      void finishSession(sessionRef.current);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onErrorRef.current('Microphone recording is not supported in this browser.');
      return;
    }

    const effectivePartMs =
      maxDurationMs && maxDurationMs > 0 ? maxDurationMs : PART_DURATION_MS;
    const effectiveMaxParts =
      maxParts && maxParts > 0 ? Math.min(MAX_RECORDING_PARTS, maxParts) : MAX_RECORDING_PARTS;
    const totalMaxMs = effectivePartMs * effectiveMaxParts;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;
      const sessionId = sessionSeqRef.current + 1;
      sessionSeqRef.current = sessionId;
      const session: RecordingSession = {
        id: sessionId,
        stream,
        stopRequested: false,
        finishing: false,
        partBlobs: [],
        stopPromises: [],
      };
      sessionRef.current = session;

      const startPart = (partIdx: number) => {
        if (
          !mountedRef.current ||
          sessionSeqRef.current !== session.id ||
          sessionRef.current !== session ||
          session.stopRequested
        ) {
          return;
        }

        const recorder = new MediaRecorder(session.stream);
        const partChunks: Blob[] = [];

        let resolveStop: () => void = () => {};
        const partStopped = new Promise<void>((resolve) => {
          resolveStop = resolve;
        });

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            partChunks.push(event.data);
          }
        };

        recorder.onstop = () => {
          if (partChunks.length > 0) {
            session.partBlobs[partIdx] = new Blob(partChunks, {
              type: recorder.mimeType || 'audio/webm',
            });
          }
          resolveStop();
        };

        recorder.onerror = () => {
          resolveStop();
          if (sessionRef.current === session && !session.finishing) {
            abortSessionWithError(session, 'Recording failed. Please try again.');
          }
        };

        recorder.start();
        recorderRef.current = recorder;
        session.stopPromises.push(partStopped);

        clearPartTimer();
        partTimerRef.current = window.setTimeout(() => {
          if (
            !mountedRef.current ||
            sessionSeqRef.current !== session.id ||
            sessionRef.current !== session ||
            session.stopRequested
          ) {
            return;
          }

          if (partIdx + 1 < effectiveMaxParts) {
            if (recorder.state !== 'inactive') {
              try {
                recorder.stop();
              } catch {
                resolveStop();
              }
            }
            try {
              startPart(partIdx + 1);
            } catch {
              void partStopped.then(() => {
                if (
                  mountedRef.current &&
                  sessionSeqRef.current === session.id &&
                  sessionRef.current === session &&
                  !session.stopRequested
                ) {
                  try {
                    startPart(partIdx + 1);
                  } catch {
                    abortSessionWithError(session, 'Recording failed. Please try again.');
                  }
                }
              });
            }
            return;
          }

          void finishSession(session);
        }, effectivePartMs);
      };

      startPart(0);
      setRecording(true);

      const deadlineMs = Date.now() + totalMaxMs;
      setRemainingSeconds(Math.ceil(totalMaxMs / 1000));
      if (countdownIntervalRef.current !== null) {
        window.clearInterval(countdownIntervalRef.current);
      }
      countdownIntervalRef.current = window.setInterval(() => {
        if (!mountedRef.current || sessionSeqRef.current !== session.id) {
          clearTimers();
          return;
        }
        const leftMs = Math.max(0, deadlineMs - Date.now());
        setRemainingSeconds(Math.max(0, Math.ceil(leftMs / 1000)));
      }, 250);
    } catch (err) {
      clearTimers();
      stopTracks();
      sessionRef.current = null;
      recorderRef.current = null;
      if (mountedRef.current) {
        setRecording(false);
        setRemainingSeconds(null);
      }
      const errorName = err instanceof DOMException ? err.name : '';
      if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
        onErrorRef.current('No microphone was found on this device.');
      } else if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
        onErrorRef.current('Microphone is already in use by another app.');
      } else if (errorName === 'SecurityError') {
        onErrorRef.current('Microphone access is blocked by browser or frame permissions.');
      } else {
        onErrorRef.current(
          'Microphone access was denied. Allow microphone permission in your browser site settings and reload.',
        );
      }
    }
  }, [
    abortSessionWithError,
    clearPartTimer,
    clearTimers,
    finishSession,
    maxDurationMs,
    maxParts,
    recording,
    stopTracks,
    transcribing,
  ]);

  return { recording, transcribing, remainingSeconds, toggleRecording };
}
