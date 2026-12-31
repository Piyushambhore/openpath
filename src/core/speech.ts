import { sanitizeUntrustedText } from './privacy';
import type { SupportedLocale } from './schema';

const LOCALE_VOICE_FALLBACKS: Readonly<Record<SupportedLocale, readonly string[]>> = {
  en: ['en-IN', 'en-US', 'en-GB', 'en'],
  hi: ['hi-IN', 'hi'],
  mr: ['mr-IN', 'mr', 'hi-IN'],
};

export interface SpeechResult {
  readonly started: boolean;
  readonly usedLang?: string;
  readonly usedFallback: boolean;
  readonly localOnly: boolean;
  readonly reason?: string;
}

export interface SpeechOptions {
  /** Playback rate clamped safely between 0.75 and 1.5. */
  readonly rate?: number;
  /** Optional callbacks for UI pause/resume/end state. */
  readonly onEnd?: () => void;
}

let activeGeneration = 0;
let lastSpokenText = '';
let lastSpokenLocale: SupportedLocale = 'en';
let lastSpokenRate = 0.95;

function clampRate(rate?: number): number {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return 0.95;
  return Math.min(Math.max(rate, 0.75), 1.5);
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Selects only local (on-device) voices when voice metadata is provided.
 * Never requests remote cloud synthesis voices.
 */
function pickLocalVoice(
  voices: readonly SpeechSynthesisVoice[],
  locale: SupportedLocale
): { voice?: SpeechSynthesisVoice; usedLang: string; usedFallback: boolean } {
  const candidates = LOCALE_VOICE_FALLBACKS[locale];
  const localVoices = voices.filter((v) => v.localService === true);

  for (let i = 0; i < candidates.length; i++) {
    const tag = candidates[i]!.toLowerCase();
    const match = localVoices.find((v) => v.lang.toLowerCase().startsWith(tag));
    if (match) {
      return {
        voice: match,
        usedLang: match.lang,
        usedFallback: i > 0 && !match.lang.toLowerCase().startsWith(locale),
      };
    }
  }

  // Fallback to default local lang tag without picking any remote voice.
  return {
    voice: undefined,
    usedLang: candidates[0] ?? 'en-US',
    usedFallback: localVoices.length === 0,
  };
}

export function stopSpeech(): void {
  activeGeneration += 1;
  lastSpokenText = '';
  if (typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined') {
    window.speechSynthesis.cancel();
  }
}

export function pauseSpeech(): boolean {
  if (!isSpeechSupported()) return false;
  if (typeof window.speechSynthesis.pause !== 'function') return false;
  window.speechSynthesis.pause();
  return true;
}

export function resumeSpeech(): boolean {
  if (!isSpeechSupported()) return false;
  if (typeof window.speechSynthesis.resume !== 'function') return false;
  window.speechSynthesis.resume();
  return true;
}

/**
 * Reads aloud sanitized UI text or safe field instructions using local browser Web Speech API only.
 * Includes a generation-guarded micro-delay after cancel() to avoid the Firefox stop/restart bug
 * where calling speak() synchronously after cancel() is silently dropped.
 */
export function speakSafeText(
  rawText: string,
  locale: SupportedLocale,
  options: SpeechOptions = {}
): SpeechResult {
  if (!isSpeechSupported()) {
    return {
      started: false,
      usedFallback: false,
      localOnly: true,
      reason: 'Speech synthesis is not available in this browser.',
    };
  }

  const safeText = sanitizeUntrustedText(rawText, 360);
  if (!safeText) {
    return {
      started: false,
      usedFallback: false,
      localOnly: true,
      reason: 'Nothing safe to read aloud.',
    };
  }

  const rate = clampRate(options.rate);
  lastSpokenText = safeText;
  lastSpokenLocale = locale;
  lastSpokenRate = rate;

  activeGeneration += 1;
  const myGen = activeGeneration;

  const voices = window.speechSynthesis.getVoices();
  const picked = pickLocalVoice(voices, locale);

  if (!picked.voice) return { started: false, usedFallback: false, localOnly: true };
  const wasActive = window.speechSynthesis.speaking || window.speechSynthesis.pending;
  window.speechSynthesis.cancel();

  const dispatch = () => {
    if (myGen !== activeGeneration) return;
    const utterance = new SpeechSynthesisUtterance(safeText);
    utterance.lang = picked.usedLang;
    if (picked.voice) {
      utterance.voice = picked.voice;
    }
    utterance.rate = rate;
    utterance.onend = () => {
      if (myGen === activeGeneration) {
        options.onEnd?.();
      }
    };
    utterance.onerror = () => {
      if (myGen === activeGeneration) {
        options.onEnd?.();
      }
    };
    window.speechSynthesis.speak(utterance);
  };

  if (wasActive) {
    // Firefox-safe restart gap: wait one short tick after cancel() before speak().
    setTimeout(dispatch, 30);
  } else {
    dispatch();
  }

  return {
    started: true,
    usedLang: picked.usedLang,
    usedFallback: picked.usedFallback,
    localOnly: true,
  };
}

export function restartSpeech(options: { rate?: number; onEnd?: () => void } = {}): SpeechResult {
  if (!lastSpokenText) {
    return {
      started: false,
      usedFallback: false,
      localOnly: true,
      reason: 'Nothing to restart yet.',
    };
  }
  return speakSafeText(lastSpokenText, lastSpokenLocale, {
    rate: options.rate ?? lastSpokenRate,
    onEnd: options.onEnd,
  });
}
