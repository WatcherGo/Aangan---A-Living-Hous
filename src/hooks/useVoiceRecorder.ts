import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeAudioClip, TranscribeAudioResult } from '../services/sarvamService';

interface UseVoiceRecorderOptions {
  onTranscribed: (result: TranscribeAudioResult) => void;
  onError: (message: string) => void;
}

/**
 * Reuses the Chat MediaRecorder + Sarvam Saaras transcription pattern
 * for recording short voice clips cleanly with microphone cleanup on unmount.
 */
export function useVoiceRecorder({ onTranscribed, onError }: UseVoiceRecorderOptions) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(true);
  const onTranscribedRef = useRef(onTranscribed);
  const onErrorRef = useRef(onError);
  onTranscribedRef.current = onTranscribed;
  onErrorRef.current = onError;

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore stop errors during unmount
        }
      }
      stopTracks();
    };
  }, [stopTracks]);

  const toggleRecording = useCallback(async () => {
    if (transcribing) return;

    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onErrorRef.current('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopTracks();
        const audioBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        chunksRef.current = [];

        if (!mountedRef.current || audioBlob.size === 0) return;

        setTranscribing(true);
        try {
          const result = await transcribeAudioClip(audioBlob);
          if (mountedRef.current) {
            onTranscribedRef.current(result);
          }
        } catch (err) {
          if (mountedRef.current) {
            onErrorRef.current(
              err instanceof Error ? err.message : 'Sarvam Saaras transcription failed.',
            );
          }
        } finally {
          if (mountedRef.current) {
            setTranscribing(false);
          }
        }
      };

      recorder.start();
      setRecording(true);
    } catch (err) {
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
  }, [recording, stopTracks, transcribing]);

  return { recording, transcribing, toggleRecording };
}
