import { describe, expect, it } from 'vitest';
import { GLOSSARY_ENTRIES, UI_STRINGS, matchGlossaryForText } from '@openpath/core/i18n';

describe('localization and glossary', () => {
  it('provides complete UI strings for en, hi, and mr with explicit non-translation disclaimer', () => {
    for (const locale of ['en', 'hi', 'mr'] as const) {
      expect(UI_STRINGS[locale].startGuiding.length).toBeGreaterThan(0);
      expect(UI_STRINGS[locale].showMeWhere.length).toBeGreaterThan(0);
      expect(UI_STRINGS[locale].languageNote.length).toBeGreaterThan(10);
      expect(UI_STRINGS[locale].safetyGuarantees.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('matches multilingual glossary terms cleanly', () => {
    const matches = matchGlossaryForText('Please bring your अधिवास प्रमाणपत्र and nominee details');
    const ids = matches.map((m) => m.id);
    expect(ids).toContain('domicile');
    expect(ids).toContain('nominee');
  });

  it('contains EN, HI, and MR definitions for every glossary entry', () => {
    for (const entry of GLOSSARY_ENTRIES) {
      expect(entry.term.en.length).toBeGreaterThan(0);
      expect(entry.term.hi.length).toBeGreaterThan(0);
      expect(entry.term.mr.length).toBeGreaterThan(0);
      expect(entry.plainDefinition.en.length).toBeGreaterThan(0);
      expect(entry.plainDefinition.hi.length).toBeGreaterThan(0);
      expect(entry.plainDefinition.mr.length).toBeGreaterThan(0);
    }
  });
});
