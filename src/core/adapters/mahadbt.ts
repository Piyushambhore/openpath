import type { SupportedLocale } from '../schema';

export interface SiteFieldHint {
  readonly id: string;
  readonly matchPatterns: readonly RegExp[];
  readonly sectionHint: Readonly<Record<SupportedLocale, string>>;
  readonly explanation: Readonly<Record<SupportedLocale, string>>;
  readonly sourceNote: string;
}

export interface SiteAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly allowedHostnames: readonly string[];
  readonly referenceNotice: Readonly<Record<SupportedLocale, string>>;
  readonly hints: readonly SiteFieldHint[];
}

/**
 * Read-only declarative adapter for the official MahaDBT portal hostname.
 *
 * Grounded ONLY in historical official documentation references:
 * - AS-DBT-Help.pdf (historical reference, pages 25-39)
 * - https://mahadbt.maharashtra.gov.in/home/flow
 *
 * Note: live route returned ERR_TOO_MANY_REDIRECTS during check.
 * This adapter NEVER makes eligibility decisions, NEVER fills/saves/submits forms,
 * and NEVER makes network requests. All other hostnames use the generic guide.
 */
export const MAHADBT_ADAPTER: SiteAdapter = {
  id: 'mahadbt-readonly',
  displayName: 'MahaDBT (read-only guide)',
  allowedHostnames: ['mahadbt.maharashtra.gov.in'],
  referenceNotice: {
    en: 'Based on historical official MahaDBT help guide (pages 25–39). Always follow the live website instructions.',
    hi: 'ऐतिहासिक आधिकारिक MahaDBT सहायता गाइड (पृष्ठ 25–39) पर आधारित। हमेशा लाइव वेबसाइट के निर्देश मानें।',
    mr: 'ऐतिहासिक अधिकृत MahaDBT मदत मार्गदर्शिकेवर (पृष्ठ 25–39) आधारित. नेहमी लाईव्ह वेबसाइटच्या सूचना पाळा.',
  },
  hints: [
    {
      id: 'mahadbt-address-hierarchy',
      matchPatterns: [/\b(state|district|taluka|tehsil|village)\b/i, /राज्य|जिल्हा|तालुका|जिला|गाँव|गाव/u],
      sectionHint: {
        en: 'Address Information',
        hi: 'पता विवरण',
        mr: 'पत्त्याचा तपशील',
      },
      explanation: {
        en: 'Choose options in order (State → District → Taluka) because later dropdowns update after your selection.',
        hi: 'विकल्प क्रम में चुनें (राज्य → जिला → तालुका) क्योंकि आगे की सूचियाँ आपके चयन के बाद खुलती हैं।',
        mr: 'पर्याय क्रमाने निवडा (राज्य → जिल्हा → तालुका) कारण पुढील याद्या तुमच्या निवडीनंतर बदलतात.',
      },
      sourceNote: 'MahaDBT historical help reference (Address Information)',
    },
    {
      id: 'mahadbt-correspondence',
      matchPatterns: [/correspondence.*same|same\s+as\s+permanent/i, /कायमचा.*पत्राचार|स्थायी.*पत्राचार/u],
      sectionHint: {
        en: 'Correspondence Address',
        hi: 'पत्राचार पता',
        mr: 'पत्रव्यवहाराचा पत्ता',
      },
      explanation: {
        en: 'Check this only if your mail address matches your permanent address; otherwise fill in the separate address fields shown below.',
        hi: 'यदि आपका पत्राचार पता स्थायी पते जैसा ही है तभी इसे चुनें; नहीं तो नीचे अलग पता भरें।',
        mr: 'तुमचा पत्रव्यवहाराचा पत्ता कायमच्या पत्त्यासारखाच असल्यास हे निवडा; अन्यथा खाली वेगळा पत्ता भरा.',
      },
      sourceNote: 'MahaDBT historical help reference (Address Information)',
    },
    {
      id: 'mahadbt-qualification-gap',
      matchPatterns: [/\bgap\b.*(course|qualification|year)?/i, /खंड|अंतराल/u],
      sectionHint: {
        en: 'Past Qualification',
        hi: 'पिछली योग्यता',
        mr: 'मागील पात्रता',
      },
      explanation: {
        en: 'Indicate whether there was a break between academic courses based strictly on your records.',
        hi: 'अपने शैक्षणिक रिकॉर्ड के अनुसार बताएं कि पढ़ाई के बीच कोई अंतराल था या नहीं।',
        mr: 'तुमच्या शैक्षणिक कागदपत्रांनुसार शिक्षणात खंड होता की नाही ते निवडा.',
      },
      sourceNote: 'MahaDBT historical help reference (Past Qualification)',
    },
    {
      id: 'mahadbt-hosteller-dayscholar',
      matchPatterns: [/\b(hosteller|hostel\s*type|day\s*scholar|beneficiary\s*category|mess\s*avail|rent\s*per\s*month)\b/i, /वसतिगृह|छात्रावास/u],
      sectionHint: {
        en: 'Hostel Details',
        hi: 'छात्रावास विवरण',
        mr: 'वसतिगृह तपशील',
      },
      explanation: {
        en: 'Selecting Hosteller reveals extra hostel fields (type, address, admission date, mess, rent). Day Scholar skips those extra fields.',
        hi: 'छात्रावास (Hosteller) चुनने पर अतिरिक्त विवरण खुलते हैं। डे स्कॉलर (Day Scholar) चुनने पर वे नहीं खुलते।',
        mr: 'वसतिगृह विद्यार्थी (Hosteller) निवडल्यास अतिरिक्त माहिती उघडते. डे स्कॉलरसाठी ती लागत नाही.',
      },
      sourceNote: 'MahaDBT historical help reference (Hostel Details)',
    },
    {
      id: 'mahadbt-course-choice',
      matchPatterns: [/\b(foreign\s*course|admission\s*year|college\s*name|course\s*name|year\s*of\s*study|university\s*name|grant\s*type)\b/i, /महाविद्यालय|अभ्यासक्रम|विद्यापीठ|विश्वविद्यालय/u],
      sectionHint: {
        en: 'Current Course',
        hi: 'वर्तमान पाठ्यक्रम',
        mr: 'सध्याचा अभ्यासक्रम',
      },
      explanation: {
        en: 'Enter current course and college details exactly as shown on your admission receipt. OpenPath does not check scheme eligibility.',
        hi: 'अपनी प्रवेश रसीद के अनुसार वर्तमान कॉलेज और पाठ्यक्रम चुनें। OpenPath पात्रता तय नहीं करता।',
        mr: 'प्रवेश पावतीनुसार सध्याचे महाविद्यालय व अभ्यासक्रम निवडा. OpenPath पात्रता ठरवत नाही.',
      },
      sourceNote: 'MahaDBT historical help reference (Current Course)',
    },
  ],
};

export function isOfficialMahaDBTOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'mahadbt.maharashtra.gov.in';
  } catch {
    return false;
  }
}
