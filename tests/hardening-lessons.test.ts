import { describe, expect, it, vi } from 'vitest';
import { GLOSSARY_ENTRIES, UI_STRINGS } from '@openpath/core/i18n';
import { validateContentEvent } from '@openpath/core/messages';
import { scanDocument } from '@openpath/core/parser';
import {
  pauseSpeech,
  restartSpeech,
  resumeSpeech,
  speakSafeText,
  stopSpeech,
} from '@openpath/core/speech';

describe('ClearPath lessons regression guards', () => {
  it('contains zero literal Unicode escape sequences (\\uXXXX) in EN/HI/MR UI or glossary strings', () => {
    const literalEscapeRe = /\\u[0-9a-fA-F]{4}/;
    for (const locale of ['en', 'hi', 'mr'] as const) {
      const uiJson = JSON.stringify(UI_STRINGS[locale]);
      expect(literalEscapeRe.test(uiJson)).toBe(false);
    }
    expect(literalEscapeRe.test(JSON.stringify(GLOSSARY_ENTRIES))).toBe(false);
  });

  it('rejects remote voices and handles Firefox-safe cancel+restart speech lifecycle', () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const speak = vi.fn();
    const pause = vi.fn();
    const resume = vi.fn();
    const mockVoices = [
      { lang: 'en-US', localService: false, name: 'Remote Cloud Voice' },
      { lang: 'en-IN', localService: true, name: 'Local Device Voice' },
    ];

    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    const origSynth = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
    const origUtt = Object.getOwnPropertyDescriptor(window, 'SpeechSynthesisUtterance');

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel,
        speak,
        pause,
        resume,
        speaking: true,
        pending: false,
        getVoices: () => mockVoices,
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: MockUtterance,
    });

    try {
      const first = speakSafeText('Contact Email', 'en', { rate: 1.25 });
      expect(first.started).toBe(true);
      expect(first.localOnly).toBe(true);
      expect(cancel).toHaveBeenCalledTimes(1);
      // Should wait for Firefox-safe restart tick before speaking.
      expect(speak).toHaveBeenCalledTimes(0);

      vi.advanceTimersByTime(40);
      expect(speak).toHaveBeenCalledTimes(1);
      const utt = speak.mock.calls[0]?.[0] as MockUtterance;
      expect((utt.voice as { name: string })?.name).toBe('Local Device Voice');
      expect(utt.rate).toBe(1.25);

      expect(pauseSpeech()).toBe(true);
      expect(resumeSpeech()).toBe(true);
      expect(pause).toHaveBeenCalledTimes(1);
      expect(resume).toHaveBeenCalledTimes(1);

      const restarted = restartSpeech({ rate: 0.8 });
      expect(restarted.started).toBe(true);
      vi.advanceTimersByTime(40);
      expect(speak).toHaveBeenCalledTimes(2);
      stopSpeech();
      mockVoices.pop();
      expect(speakSafeText('Local only', 'en').started).toBe(false);
      vi.advanceTimersByTime(40);
      expect(speak).toHaveBeenCalledTimes(2);
    } finally {
      if (origSynth) Object.defineProperty(window, 'speechSynthesis', origSynth);
      else delete (window as unknown as Record<string, unknown>).speechSynthesis;
      if (origUtt) Object.defineProperty(window, 'SpeechSynthesisUtterance', origUtt);
      else delete (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance;
      vi.useRealTimers();
    }
  });

  it('rejects untrusted messages lacking the OpenPath namespace', () => {
    expect(validateContentEvent({ type: 'SNAPSHOT_UPDATED', tabOrigin: 'https://example.org' })).toBeNull();
    expect(validateContentEvent('malicious string')).toBeNull();
    expect(validateContentEvent(null)).toBeNull();
  });

  it('reports zero supported fields honestly on informational pages with no forms', () => {
    document.body.innerHTML = `<article><h1>Notice</h1><p>No inputs here.</p></article>`;
    const snap = scanDocument(document, { originOverride: 'https://info.example.org' });
    expect(snap.fields).toHaveLength(0);
    expect(snap.taskGraph.counts.requiredFields).toBe(0);
    expect(snap.taskGraph.allVisibleRequiredComplete).toBe(false);
  });
});
