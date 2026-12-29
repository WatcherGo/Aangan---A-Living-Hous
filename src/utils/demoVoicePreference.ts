const DEMO_VOICE_ENABLED_KEY = 'aangan_demo_voice_enabled_v1';

let globalRecordingActive = false;
const recordingListeners = new Set<(active: boolean) => void>();

export function loadDemoVoiceEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(DEMO_VOICE_ENABLED_KEY);
    if (raw === 'false' || raw === '0') {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function saveDemoVoiceEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(DEMO_VOICE_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function getGlobalAudioRecording(): boolean {
  return globalRecordingActive;
}

export function setGlobalAudioRecording(active: boolean): void {
  if (globalRecordingActive === active) return;
  globalRecordingActive = active;
  for (const listener of recordingListeners) {
    listener(active);
  }
}

export function subscribeGlobalAudioRecording(
  listener: (active: boolean) => void,
): () => void {
  recordingListeners.add(listener);
  return () => {
    recordingListeners.delete(listener);
  };
}
