import { SarvamLanguageCode } from '../types/family';

export interface TranslateAndSpeakResult {
  requestId: string;
  sourceLanguageCode: string;
  targetLanguageCode: SarvamLanguageCode;
  translatedText: string;
  audioBase64: string;
}

export interface TranscribeAudioResult {
  requestId: string;
  transcript: string;
  languageCode: string;
}

export async function translateAndSpeakMessage(params: {
  text: string;
  targetLanguageCode: SarvamLanguageCode;
  speaker: 'priya' | 'shubh';
}): Promise<TranslateAndSpeakResult> {
  const response = await fetch('/api/sarvam/translate-and-speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const payload = (await response.json()) as Partial<TranslateAndSpeakResult> & {
    error?: string;
  };

  if (!response.ok || !payload.translatedText || !payload.audioBase64) {
    throw new Error(
      payload.error || 'Could not translate and synthesize voice with Sarvam AI.',
    );
  }

  return {
    requestId: payload.requestId || '',
    sourceLanguageCode: payload.sourceLanguageCode || 'auto',
    targetLanguageCode: (payload.targetLanguageCode as SarvamLanguageCode) || params.targetLanguageCode,
    translatedText: payload.translatedText,
    audioBase64: payload.audioBase64,
  };
}

export async function transcribeAudioClip(audioBlob: Blob): Promise<TranscribeAudioResult> {
  const formData = new FormData();
  const ext = audioBlob.type.includes('wav')
    ? 'wav'
    : audioBlob.type.includes('mpeg') || audioBlob.type.includes('mp3')
      ? 'mp3'
      : audioBlob.type.includes('mp4') || audioBlob.type.includes('m4a')
        ? 'm4a'
        : audioBlob.type.includes('ogg')
          ? 'ogg'
          : 'webm';
  formData.append('audio', audioBlob, `voice-note.${ext}`);

  const response = await fetch('/api/sarvam/transcribe', {
    method: 'POST',
    body: formData,
  });

  const payload = (await response.json()) as Partial<TranscribeAudioResult> & {
    error?: string;
  };

  if (!response.ok || !payload.transcript) {
    throw new Error(payload.error || 'Could not transcribe audio clip with Sarvam Saaras.');
  }

  return {
    requestId: payload.requestId || '',
    transcript: payload.transcript,
    languageCode: payload.languageCode || 'unknown',
  };
}
