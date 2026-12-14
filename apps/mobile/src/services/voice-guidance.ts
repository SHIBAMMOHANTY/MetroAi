import type { SupportedLocale } from '@metroai/domain';

interface SpeechOptionsLike {
  language?: string;
  rate?: number;
  pitch?: number;
  onDone?: () => void;
  onStopped?: () => void;
  onError?: () => void;
}

interface SpeechModuleLike {
  speak(text: string, options?: SpeechOptionsLike): void;
  stop(): void;
}

function getSpeechModule(): SpeechModuleLike | null {
  try {
    // Dynamic require preserves Node/Vitest compatibility when native expo-speech is unavailable.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech') as Partial<SpeechModuleLike>;
    if (typeof mod.speak === 'function' && typeof mod.stop === 'function') {
      return mod as SpeechModuleLike;
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveSpeechLanguage(locale: SupportedLocale): string {
  switch (locale) {
    case 'hi':
      return 'hi-IN';
    case 'mr':
      return 'mr-IN';
    case 'ta':
      return 'ta-IN';
    case 'te':
      return 'te-IN';
    case 'kn':
      return 'kn-IN';
    case 'bn':
      return 'bn-IN';
    case 'ml':
      return 'ml-IN';
    case 'gu':
      return 'gu-IN';
    default:
      return 'en-IN';
  }
}

/**
 * Speaks turn-by-turn transit guidance via device TTS in the user's preferred language.
 * Invokes `onDone` when speech completes (or immediately returns `false` if unavailable).
 */
export function speakGuidance(
  text: string,
  locale: SupportedLocale,
  enabled: boolean,
  callbacks?: {
    readonly onDone?: () => void;
    readonly onError?: () => void;
  },
): boolean {
  if (!enabled || text.trim().length === 0) return false;
  const speech = getSpeechModule();
  if (!speech) return false;

  try {
    speech.stop();
    speech.speak(text, {
      language: resolveSpeechLanguage(locale),
      rate: 0.96,
      pitch: 1.0,
      ...(callbacks?.onDone ? { onDone: callbacks.onDone } : {}),
      ...(callbacks?.onError ? { onError: callbacks.onError } : {}),
    });
    return true;
  } catch {
    return false;
  }
}

export function stopVoiceGuidance(): void {
  const speech = getSpeechModule();
  if (!speech) return;
  try {
    speech.stop();
  } catch {
    // Ignore cleanup failures
  }
}

export function buildInterchangeVoicePrompt(params: {
  readonly stationName: string;
  readonly targetLineLabel: string;
  readonly towards: string | null;
  readonly stepInstruction: string;
  readonly locale: SupportedLocale;
}): string {
  if (params.locale === 'hi') {
    return `आगे ${params.stationName} इंटरचेंज है। ${params.targetLineLabel}${params.towards ? `, ${params.towards} की ओर` : ''} जाने के लिए ${params.stepInstruction}`;
  }
  return `Approaching ${params.stationName} interchange for ${params.targetLineLabel}${params.towards ? ` towards ${params.towards}` : ''}. ${params.stepInstruction}`;
}
