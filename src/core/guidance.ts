import { matchAdapterHint, resolveSiteAdapter } from './adapters';
import type { SafeFieldDescriptor, SupportedLocale } from './schema';

export interface LocalizedGuidance {
  readonly sentence: string;
  readonly sourceTag: string;
  readonly exampleNote?: string;
  readonly localizedError?: string;
  readonly localizedCaution?: string;
}

const FICTIONAL_EXAMPLES: Readonly<Record<string, Readonly<Record<SupportedLocale, string>>>> = {
  email: {
    en: 'Fictional example: name@example.com',
    hi: 'काल्पनिक उदाहरण: name@example.com',
    mr: 'काल्पनिक उदाहरण: name@example.com',
  },
  url: {
    en: 'Fictional example: https://example.org',
    hi: 'काल्पनिक उदाहरण: https://example.org',
    mr: 'काल्पनिक उदाहरण: https://example.org',
  },
  tel: {
    en: 'Fictional example: 90000 00000',
    hi: 'काल्पनिक उदाहरण: 90000 00000',
    mr: 'काल्पनिक उदाहरण: 90000 00000',
  },
  postal: {
    en: 'Fictional example: 400001 (6 digits)',
    hi: 'काल्पनिक उदाहरण: 400001 (6 अंक)',
    mr: 'काल्पनिक उदाहरण: 400001 (6 अंक)',
  },
};

function localizedKindPhrase(kind: SafeFieldDescriptor['kind'], locale: SupportedLocale): string {
  const map: Record<SafeFieldDescriptor['kind'], Record<SupportedLocale, string>> = {
    text: { en: 'text box', hi: 'टेक्स्ट बॉक्स', mr: 'मजकूर रकाना' },
    email: { en: 'email box', hi: 'ईमेल बॉक्स', mr: 'ईमेल रकाना' },
    tel: { en: 'phone number box', hi: 'फ़ोन नंबर बॉक्स', mr: 'फोन नंबर रकाना' },
    url: { en: 'web link box', hi: 'वेब लिंक बॉक्स', mr: 'वेब लिंक रकाना' },
    number: { en: 'number box', hi: 'संख्या बॉक्स', mr: 'संख्या रकाना' },
    date: { en: 'date box', hi: 'तारीख बॉक्स', mr: 'तारीख रकाना' },
    time: { en: 'time box', hi: 'समय बॉक्स', mr: 'वेळ रकाना' },
    'datetime-local': { en: 'date and time box', hi: 'तारीख व समय बॉक्स', mr: 'तारीख व वेळ रकाना' },
    month: { en: 'month box', hi: 'महीना बॉक्स', mr: 'महिना रकाना' },
    week: { en: 'week box', hi: 'सप्ताह बॉक्स', mr: 'आठवडा रकाना' },
    textarea: { en: 'longer text box', hi: 'बड़ा टेक्स्ट बॉक्स', mr: 'मोठा मजकूर रकाना' },
    select: { en: 'dropdown list', hi: 'ड्रॉपडाउन सूची', mr: 'निवड यादी' },
    radio: { en: 'single choice', hi: 'एक विकल्प', mr: 'एक पर्याय' },
    checkbox: { en: 'checkbox', hi: 'चेकबॉक्स', mr: 'चेकबॉक्स' },
    range: { en: 'slider', hi: 'स्लाइडर', mr: 'स्लायडर' },
    color: { en: 'color picker', hi: 'रंग चयनकर्ता', mr: 'रंग निवडक' },
    search: { en: 'search box', hi: 'खोज बॉक्स', mr: 'शोध रकाना' },
    unknown: { en: 'form field', hi: 'फॉर्म फ़ील्ड', mr: 'फॉर्म फील्ड' },
  };
  return map[kind][locale];
}

function localizedConstraintSuffix(field: SafeFieldDescriptor, locale: SupportedLocale): string {
  const c = field.constraints;
  const parts: string[] = [];
  if (c.minLength !== undefined && c.maxLength !== undefined) {
    parts.push(
      locale === 'hi'
        ? `${c.minLength} से ${c.maxLength} अक्षर`
        : locale === 'mr'
          ? `${c.minLength} ते ${c.maxLength} अक्षरे`
          : `${c.minLength} to ${c.maxLength} characters`
    );
  } else if (c.minLength !== undefined) {
    parts.push(
      locale === 'hi'
        ? `कम से कम ${c.minLength} अक्षर`
        : locale === 'mr'
          ? `किमान ${c.minLength} अक्षरे`
          : `at least ${c.minLength} characters`
    );
  } else if (c.maxLength !== undefined) {
    parts.push(
      locale === 'hi'
        ? `अधिकतम ${c.maxLength} अक्षर`
        : locale === 'mr'
          ? `कमाल ${c.maxLength} अक्षरे`
          : `up to ${c.maxLength} characters`
    );
  }
  if (c.min !== undefined && c.max !== undefined) {
    parts.push(
      locale === 'hi'
        ? `${c.min} से ${c.max} के बीच`
        : locale === 'mr'
          ? `${c.min} ते ${c.max} दरम्यान`
          : `between ${c.min} and ${c.max}`
    );
  }
  return parts.join(', ');
}

function localizeReason(field: SafeFieldDescriptor, locale: SupportedLocale): string {
  const r = field.statusReason.toLowerCase();
  if (field.hasVisibleSiteError) {
    return locale === 'hi'
      ? 'वेबसाइट ने इस फ़ील्ड में त्रुटि दिखाई है।'
      : locale === 'mr'
        ? 'वेबसाइटने या फील्डमध्ये चूक दाखवली आहे.'
        : 'The website shows an error on this field.';
  }
  if (r.includes('email')) {
    return locale === 'hi'
      ? 'कृपया सही ईमेल प्रारूप लिखें।'
      : locale === 'mr'
        ? 'कृपया योग्य ईमेल स्वरूप लिहा.'
        : 'Enter a valid email format.';
  }
  if (r.includes('web address') || r.includes('url')) {
    return locale === 'hi'
      ? 'कृपया https:// से शुरू होने वाला सही लिंक लिखें।'
      : locale === 'mr'
        ? 'कृपया https:// ने सुरू होणारी योग्य लिंक लिहा.'
        : 'Enter a valid web link starting with https://.';
  }
  if (r.includes('too short')) {
    return locale === 'hi'
      ? 'यह प्रविष्टि ज़रूरत से छोटी है।'
      : locale === 'mr'
        ? 'ही नोंद आवश्यकतेपेक्षा लहान आहे.'
        : 'This entry is too short.';
  }
  if (r.includes('too long')) {
    return locale === 'hi'
      ? 'यह प्रविष्टि तय सीमा से बड़ी है।'
      : locale === 'mr'
        ? 'ही नोंद मर्यादेपेक्षा मोठी आहे.'
        : 'This entry is too long.';
  }
  if (r.includes('below minimum') || r.includes('above maximum')) {
    return locale === 'hi'
      ? 'दी गई संख्या अनुमति सीमा से बाहर है।'
      : locale === 'mr'
        ? 'दिलेला आकडा परवानगीच्या मर्यादेबाहेर आहे.'
        : 'This number is outside the allowed range.';
  }
  if (r.includes('format')) {
    return locale === 'hi'
      ? 'कृपया वेबसाइट के बताए प्रारूप से मिलान करें।'
      : locale === 'mr'
        ? 'कृपया वेबसाइटवरील नमुन्यानुसार भरा.'
        : 'Match the format shown on the website.';
  }
  return locale === 'hi'
    ? 'कृपया इस फ़ील्ड को वेबसाइट पर जांचकर ठीक करें।'
    : locale === 'mr'
      ? 'कृपया हे फील्ड वेबसाइटवर तपासून दुरुस्त करा.'
      : 'Check and fix this field on the website.';
}

function localizeUncertainty(field: SafeFieldDescriptor, locale: SupportedLocale): string | undefined {
  if (field.uncertaintyNotes.length === 0) return undefined;
  const first = field.uncertaintyNotes[0]!.toLowerCase();
  if (first.includes('untrusted') || first.includes('embedded instruction')) {
    return locale === 'hi'
      ? 'पेज के टेक्स्ट में निर्देश जैसी भाषा मिली; OpenPath उसे अनदेखा करता है।'
      : locale === 'mr'
        ? 'पेजच्या मजकुरात सूचनेसारखी भाषा आढळली; OpenPath त्याकडे दुर्लक्ष करतो.'
        : 'This label looks like a command. OpenPath ignores commands inside websites.';
  }
  if (first.includes('duplicate')) {
    return locale === 'hi'
      ? 'पेज पर दोहराए गए ID हैं; कृपया वेबसाइट पर सही बॉक्स जांचें।'
      : locale === 'mr'
        ? 'पेजवर सारखे ID आहेत; कृपया वेबसाइटवर योग्य रकाना तपासा.'
        : 'Duplicate labels exist on this page; double-check the box on the website.';
  }
  if (first.includes('conflicting')) {
    return locale === 'hi'
      ? 'आवश्यक/वैकल्पिक संकेत आपस में टकरा रहे हैं; वेबसाइट पर पुष्टि करें।'
      : locale === 'mr'
        ? 'आवश्यक/ऐच्छिक संकेत वेगळे आहेत; वेबसाइटवर खात्री करा.'
        : 'Required and optional labels disagree here; check the website directly.';
  }
  if (first.includes('no accessible label') || first.includes('no formal label')) {
    return locale === 'hi'
      ? 'साफ़ लेबल नहीं मिला; वेबसाइट के निर्देश पढ़कर भरें।'
      : locale === 'mr'
        ? 'स्पष्ट लेबल सापडले नाही; वेबसाइटवरील सूचना वाचून भरा.'
        : 'No clear label found; check the website instructions before typing.';
  }
  return field.uncertaintyNotes[0];
}

/**
 * Deterministic, locale-aware (EN/HI/MR) plain-language guidance builder.
 * Never infers personal values, never makes eligibility decisions, and only uses fictional examples.
 */
export function buildLocalizedGuidance(
  field: SafeFieldDescriptor,
  locale: SupportedLocale,
  origin: string
): LocalizedGuidance {
  const adapter = resolveSiteAdapter(origin);
  const adapterHint = matchAdapterHint(adapter, field.label, field.section);

  const siteError = field.evidence.find((e) => e.source === 'aria-errormessage')?.text;
  const siteHint = field.evidence.find(
    (e) => e.source === 'aria-describedby' || e.source === 'inline-hint'
  )?.text;

  const sourceTag =
    field.ruleSource === 'site-provided'
      ? locale === 'hi'
        ? 'वेबसाइट से'
        : locale === 'mr'
          ? 'वेबसाइटवरून'
          : 'From website'
      : locale === 'hi'
        ? 'सुझाव'
        : locale === 'mr'
          ? 'सूचना'
          : 'Suggested';

  const constraintText = localizedConstraintSuffix(field, locale);
  const kindWord = localizedKindPhrase(field.kind, locale);

  // Fictional format example only (never real personal data).
  let exampleNote: string | undefined;
  const labelLower = field.label.toLowerCase();
  if (field.kind === 'email') exampleNote = FICTIONAL_EXAMPLES.email![locale];
  else if (field.kind === 'url') exampleNote = FICTIONAL_EXAMPLES.url![locale];
  else if (field.kind === 'tel') exampleNote = FICTIONAL_EXAMPLES.tel![locale];
  else if (/\b(pin|postal|zip)\b|पिन/iu.test(labelLower)) exampleNote = FICTIONAL_EXAMPLES.postal![locale];

  const localizedCaution = localizeUncertainty(field, locale);

  if (field.status === 'invalid') {
    const reason = localizeReason(field, locale);
    const localizedError = siteError ? `${reason} ${siteError}` : reason;
    return {
      sentence: localizedError,
      sourceTag,
      exampleNote,
      localizedError,
      localizedCaution,
    };
  }

  if (field.status === 'valid') {
    const sentence =
      locale === 'hi'
        ? 'यह फ़ील्ड भरा हुआ दिख रहा है। आप अगले कदम पर जा सकते हैं।'
        : locale === 'mr'
          ? 'हे फील्ड भरलेले दिसत आहे. तुम्ही पुढील टप्प्यावर जाऊ शकता.'
          : 'This field looks filled in. You can move to the next step.';
    return { sentence, sourceTag, localizedCaution };
  }

  if (field.status === 'missing') {
    const lead =
      field.kind === 'select' || field.kind === 'radio'
        ? locale === 'hi'
          ? `इस ज़रूरी ${kindWord} से अपना विकल्प चुनें।`
          : locale === 'mr'
            ? `या आवश्यक ${kindWord}मधून तुमचा पर्याय निवडा.`
            : `Choose an option in this required ${kindWord}.`
        : field.kind === 'checkbox'
          ? locale === 'hi'
            ? 'वेबसाइट की शर्त पढ़कर इस ज़रूरी बॉक्स को चुनें।'
            : locale === 'mr'
              ? 'वेबसाइटवरील अट वाचून हा आवश्यक बॉक्स निवडा.'
              : 'Read the website statement, then check this required box.'
          : locale === 'hi'
            ? `इस ज़रूरी ${kindWord} को भरें।`
            : locale === 'mr'
              ? `हा आवश्यक ${kindWord} भरा.`
              : `Fill in this required ${kindWord}.`;

    const extra = adapterHint
      ? adapterHint.explanation[locale]
      : siteHint
        ? siteHint
        : constraintText
          ? locale === 'hi'
            ? `सीमा: ${constraintText}।`
            : locale === 'mr'
              ? `मर्यादा: ${constraintText}.`
              : `Limit: ${constraintText}.`
          : '';

    return {
      sentence: extra ? `${lead} ${extra}` : lead,
      sourceTag: adapterHint ? adapterHint.sourceNote : sourceTag,
      exampleNote,
      localizedCaution,
    };
  }

  // Optional / uncertain status
  const optLead =
    locale === 'hi'
      ? `वैकल्पिक ${kindWord}।`
      : locale === 'mr'
        ? `ऐच्छिक ${kindWord}.`
        : `Optional ${kindWord}.`;
  const optExtra = adapterHint
    ? adapterHint.explanation[locale]
    : siteHint
      ? siteHint
      : locale === 'hi'
        ? 'लागू होने पर वेबसाइट के निर्देशानुसार भरें।'
        : locale === 'mr'
          ? 'लागू असल्यास वेबसाइटच्या सूचनांनुसार भरा.'
          : 'Fill in if it applies to you.';

  return {
    sentence: `${optLead} ${optExtra}`,
    sourceTag: adapterHint ? adapterHint.sourceNote : sourceTag,
    exampleNote,
    localizedCaution,
  };
}
