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
  readonly reason?: string;
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopSpeech(): void {
  if (typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined') {
    window.speechSynthesis.cancel();
  }
}

/**
 * Reads aloud sanitized UI text or safe field instructions using the local browser Web Speech API.
 * Strictly user-initiated, cancellable, and scrubs personal patterns before speaking.
 */
export function speakSafeText(rawText: string, locale: SupportedLocale): SpeechResult {
  if (!isSpeechSupported()) {
    return { started: false, usedFallback: false, reason: 'Speech synthesis is not available in this browser.' };
  }

  const safeText = sanitizeUntrustedText(rawText, 360);
  if (!safeText) {
    return { started: false, usedFallback: false, reason: 'Nothing safe to read aloud.' };
  }

  window.speechSynthesis.cancel();

  const voices = window.speechSynthesis.getVoices();
  const candidates = LOCALE_VOICE_FALLBACKS[locale];
  let chosenVoice: SpeechSynthesisVoice | undefined;
  let usedLang = candidates[0] ?? 'en-US';
  let usedFallback = false;

  for (let i = 0; i < candidates.length; i++) {
    const tag = candidates[i]!.toLowerCase();
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(tag));
    if (match) {
      chosenVoice = match;
      usedLang = match.lang;
      usedFallback = i > 0 && !match.lang.toLowerCase().startsWith(locale);
      break;
    }
  }

  const utterance = new SpeechSynthesisUtterance(safeText);
  utterance.lang = usedLang;
  if (chosenVoice) {
    utterance.voice = chosenVoice;
  }
  utterance.rate = 0.95;

  window.speechSynthesis.speak(utterance);
  return { started: true, usedLang, usedFallback };
}
