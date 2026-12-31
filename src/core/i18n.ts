import type { GlossaryEntry, SupportedLocale } from './schema';

export interface UIStrings {
  readonly appName: string;
  readonly tagline: string;
  readonly skipToContent: string;
  readonly scanPage: string;
  readonly rescanPage: string;
  readonly scanning: string;
  readonly nextRequired: string;
  readonly focusField: string;
  readonly clearHighlight: string;
  readonly languageLabel: string;
  readonly languageNote: string;
  readonly privacyBadge: string;
  readonly tabs: {
    readonly steps: string;
    readonly fields: string;
    readonly glossary: string;
    readonly privacy: string;
  };
  readonly fieldSearchPlaceholder: string;
  readonly fieldFilterAll: string;
  readonly readAloud: string;
  readonly stopSpeech: string;
  readonly speechUnsupported: string;
  readonly speechFallbackNotice: string;
  readonly onboardingTitle: string;
  readonly onboardingSteps: readonly string[];
  readonly staleTabTitle: string;
  readonly staleTabBody: string;
  readonly permissionNeededTitle: string;
  readonly permissionNeededBody: string;
  readonly workerRestartedTitle: string;
  readonly workerRestartedBody: string;
  readonly unsupportedPageNotice: string;
  readonly unsupportedWidgetsNote: string;
  readonly shadowRootsNote: string;
  readonly redactedNotice: string;
  readonly counts: {
    readonly completed: string;
    readonly blocking: string;
    readonly missing: string;
    readonly invalid: string;
    readonly unknown: string;
    readonly optional: string;
    readonly excludedSensitive: string;
  };
  readonly statusLabels: {
    readonly valid: string;
    readonly missing: string;
    readonly invalid: string;
    readonly unknown: string;
  };
  readonly ruleSource: {
    readonly siteProvided: string;
    readonly inferred: string;
  };
  readonly emptyStateTitle: string;
  readonly emptyStateBody: string;
  readonly noFieldsFound: string;
  readonly sessionExpiredTitle: string;
  readonly sessionExpiredBody: string;
  readonly authCaptchaWarning: string;
  readonly crossOriginWarning: string;
  readonly sensitiveExcludedNote: string;
  readonly untrustedTextWarning: string;
  readonly uncertaintyLabel: string;
  readonly evidenceLabel: string;
  readonly dependsOnLabel: string;
  readonly repeatedGroupLabel: string;
  readonly glossarySearchPlaceholder: string;
  readonly glossaryEmpty: string;
  readonly checkpoint: {
    readonly heading: string;
    readonly description: string;
    readonly optInToggle: string;
    readonly saveButton: string;
    readonly resumeNote: string;
    readonly deleteButton: string;
    readonly savedLabel: string;
    readonly expiresLabel: string;
    readonly noneSaved: string;
    readonly deletedNotice: string;
  };
  readonly safetyListTitle: string;
  readonly safetyGuarantees: readonly string[];
}

export const UI_STRINGS: Readonly<Record<SupportedLocale, UIStrings>> = {
  en: {
    appName: 'OpenPath',
    tagline: 'Local-first form guide. You stay in control.',
    skipToContent: 'Skip to main panel',
    scanPage: 'Scan current page',
    rescanPage: 'Rescan page',
    scanning: 'Scanning visible fields…',
    nextRequired: 'Next required field',
    focusField: 'Highlight & focus',
    clearHighlight: 'Clear highlight',
    languageLabel: 'UI & glossary language',
    languageNote: 'Translates OpenPath controls and supported glossary terms only. Website text stays verbatim in its original language.',
    privacyBadge: 'Offline · No values captured',
    tabs: {
      steps: 'Steps',
      fields: 'All fields',
      glossary: 'Glossary',
      privacy: 'Privacy',
    },
    fieldSearchPlaceholder: 'Search visible fields…',
    fieldFilterAll: 'All',
    readAloud: 'Read aloud',
    stopSpeech: 'Stop',
    speechUnsupported: 'Read-aloud is not available in this browser.',
    speechFallbackNotice: 'Using fallback voice',
    onboardingTitle: 'How to use OpenPath',
    onboardingSteps: [
      'Open the form you want to complete in this tab.',
      'Click "Scan current page" (runs locally only when you ask).',
      'Use "Next required field" or "Highlight & focus" to jump to each field and type directly on the site.',
    ],
    staleTabTitle: 'Tab or page changed',
    staleTabBody: 'The previous scan was cleared so OpenPath never points at the wrong tab. Click "Scan current page" to inspect this tab.',
    permissionNeededTitle: 'Permission needed for this tab',
    permissionNeededBody: 'Click the OpenPath toolbar icon on this tab to grant temporary active-tab access, then click "Scan current page".',
    workerRestartedTitle: 'Background worker refreshed',
    workerRestartedBody: 'OpenPath restarted cleanly. Click "Scan current page" for a fresh scan of this tab.',
    unsupportedPageNotice: 'OpenPath only inspects standard http:// or https:// pages. Browser internal pages and extension stores are unsupported.',
    unsupportedWidgetsNote: 'Custom ARIA or contenteditable widgets were detected and are not inspected for safety.',
    shadowRootsNote: 'Open shadow-DOM components were detected; fields inside shadow roots may not be listed.',
    redactedNotice: 'Personal-looking text (such as emails or long numbers) was redacted from extracted snippets.',
    counts: {
      completed: 'Complete',
      blocking: 'Blocking',
      missing: 'Missing',
      invalid: 'Invalid',
      unknown: 'Uncertain',
      optional: 'Optional',
      excludedSensitive: 'Skipped',
    },
    statusLabels: {
      valid: 'Valid',
      missing: 'Missing',
      invalid: 'Invalid',
      unknown: 'Uncertain',
    },
    ruleSource: {
      siteProvided: 'Site-provided rule',
      inferred: 'Inferred heuristic',
    },
    emptyStateTitle: 'Ready when you are',
    emptyStateBody: 'Click "Scan current page" to inspect visible, non-sensitive form fields on this tab. OpenPath never reads passwords, payment details, OTPs, or file uploads.',
    noFieldsFound: 'No visible, enabled, non-sensitive form fields were found on this page.',
    sessionExpiredTitle: 'Possible expired session',
    sessionExpiredBody: 'The page shows text suggesting your session timed out. Sign in directly on the website, then rescan. OpenPath never bypasses login or CAPTCHA.',
    authCaptchaWarning: 'Login or CAPTCHA detected. Complete it yourself on the website.',
    crossOriginWarning: 'Cross-origin embedded frame(s) detected. OpenPath cannot inspect frames from another origin for security reasons.',
    sensitiveExcludedNote: 'Sensitive or upload fields were detected and skipped. OpenPath never reads or stores their values.',
    untrustedTextWarning: 'Site text contains instruction-like wording. OpenPath treats all page text as untrusted data.',
    uncertaintyLabel: 'Check site instructions',
    evidenceLabel: 'Visible source instruction',
    dependsOnLabel: 'Depends on',
    repeatedGroupLabel: 'Repeated entry',
    glossarySearchPlaceholder: 'Search form terms (e.g. domicile, IFSC, nominee)…',
    glossaryEmpty: 'No glossary terms match your search.',
    checkpoint: {
      heading: 'Optional local checkpoint',
      description: 'Stores only origin, structural fingerprint, completed field IDs (never values), and expiry time on this device.',
      optInToggle: 'Allow local progress checkpoint (opt-in)',
      saveButton: 'Save checkpoint now',
      resumeNote: 'Resuming always rescans the live page. Missing fields are never marked complete.',
      deleteButton: 'Delete checkpoint',
      savedLabel: 'Saved checkpoint',
      expiresLabel: 'Expires',
      noneSaved: 'No local checkpoint saved for this site.',
      deletedNotice: 'Local checkpoint deleted.',
    },
    safetyListTitle: 'What OpenPath never does',
    safetyGuarantees: [
      'Never captures or stores typed form values',
      'Never reads passwords, OTPs, payment, ID, or file upload fields',
      'Never auto-types, clicks submit, or makes payments',
      'Never bypasses login or CAPTCHA checks',
      'Never sends data over the network or runs remote scripts',
    ],
  },
  hi: {
    appName: 'OpenPath',
    tagline: 'लोकल-फर्स्ट फॉर्म सहायक। नियंत्रण आपके पास है।',
    skipToContent: 'मुख्य पैनल पर जाएं',
    scanPage: 'मौजूदा पेज स्कैन करें',
    rescanPage: 'दोबारा स्कैन करें',
    scanning: 'दिखने वाले फ़ील्ड स्कैन हो रहे हैं…',
    nextRequired: 'अगला ज़रूरी फ़ील्ड',
    focusField: 'हाइलाइट व फ़ोकस',
    clearHighlight: 'हाइलाइट हटाएं',
    languageLabel: 'UI और शब्दावली भाषा',
    languageNote: 'यह केवल OpenPath के बटन और शब्दावली बदलता है। वेबसाइट का मूल टेक्स्ट अनुवादित नहीं किया जाता।',
    privacyBadge: 'ऑफ़लाइन · कोई मान सुरक्षित नहीं',
    tabs: {
      steps: 'चरण',
      fields: 'सभी फ़ील्ड',
      glossary: 'शब्दावली',
      privacy: 'गोपनीयता',
    },
    fieldSearchPlaceholder: 'दिखने वाले फ़ील्ड खोजें…',
    fieldFilterAll: 'सभी',
    readAloud: 'पढ़कर सुनाएं',
    stopSpeech: 'रोकें',
    speechUnsupported: 'इस ब्राउज़र में पढ़कर सुनाने की सुविधा उपलब्ध नहीं है।',
    speechFallbackNotice: 'वैकल्पिक आवाज़ का उपयोग',
    onboardingTitle: 'OpenPath का उपयोग कैसे करें',
    onboardingSteps: [
      'इस टैब में वह फॉर्म खोलें जिसे आप भरना चाहते हैं।',
      '"मौजूदा पेज स्कैन करें" चुनें (केवल आपके कहने पर स्थानीय रूप से चलता है)।',
      '"अगला ज़रूरी फ़ील्ड" या "हाइलाइट व फ़ोकस" से हर फ़ील्ड पर जाएं और साइट पर स्वयं भरें।',
    ],
    staleTabTitle: 'टैब या पेज बदल गया',
    staleTabBody: 'पिछला स्कैन हटा दिया गया है ताकि गलत टैब पर फ़ोकस न हो। इस टैब के लिए फिर से स्कैन करें।',
    permissionNeededTitle: 'इस टैब के लिए अनुमति आवश्यक',
    permissionNeededBody: 'अस्थायी अनुमति देने के लिए टूलबार पर OpenPath आइकन पर क्लिक करें, फिर स्कैन करें।',
    workerRestartedTitle: 'बैकग्राउंड वर्कर रीफ़्रेश हुआ',
    workerRestartedBody: 'OpenPath फिर से शुरू हुआ है। ताज़ा स्कैन के लिए क्लिक करें।',
    unsupportedPageNotice: 'OpenPath केवल सामान्य http:// या https:// पेजों की जांच करता है।',
    unsupportedWidgetsNote: 'कस्टम ARIA या contenteditable विजेट मिले; सुरक्षा के लिए उनकी जांच नहीं की जाती।',
    shadowRootsNote: 'Shadow-DOM घटक मिले; उनके अंदर के फ़ील्ड सूची में नहीं आ सकते।',
    redactedNotice: 'निकाले गए टेक्स्ट में व्यक्तिगत दिखने वाली जानकारी (जैसे ईमेल या लंबे नंबर) छुपाई गई है।',
    counts: {
      completed: 'पूर्ण',
      blocking: 'रोकने वाले',
      missing: 'बाकी',
      invalid: 'अमान्य',
      unknown: 'अनिश्चित',
      optional: 'वैकल्पिक',
      excludedSensitive: 'छोड़े गए',
    },
    statusLabels: {
      valid: 'सही',
      missing: 'खाली',
      invalid: 'अमान्य',
      unknown: 'अनिश्चित',
    },
    ruleSource: {
      siteProvided: 'साइट द्वारा दिया नियम',
      inferred: 'अनुमानित संकेत',
    },
    emptyStateTitle: 'शुरू करने के लिए तैयार',
    emptyStateBody: 'इस टैब के दिखने वाले, सुरक्षित फॉर्म फ़ील्ड देखने के लिए "मौजूदा पेज स्कैन करें" चुनें। OpenPath पासवर्ड, भुगतान विवरण, OTP या फ़ाइल अपलोड नहीं पढ़ता।',
    noFieldsFound: 'इस पेज पर कोई दिखने वाला, सक्रिय, गैर-संवेदनशील फॉर्म फ़ील्ड नहीं मिला।',
    sessionExpiredTitle: 'सत्र समाप्त होने की संभावना',
    sessionExpiredBody: 'पेज पर सत्र समाप्त होने जैसा संदेश दिख रहा है। वेबसाइट पर स्वयं लॉग इन करें और फिर स्कैन करें। OpenPath लॉग इन या CAPTCHA बायपास नहीं करता।',
    authCaptchaWarning: 'लॉग इन या CAPTCHA मिला। इसे वेबसाइट पर स्वयं पूरा करें।',
    crossOriginWarning: 'क्रॉस-ओरिजिन फ्रेम मिले। सुरक्षा के लिए OpenPath दूसरे ओरिजिन के फ्रेम नहीं पढ़ सकता।',
    sensitiveExcludedNote: 'संवेदनशील या अपलोड फ़ील्ड छोड़े गए हैं। OpenPath उनके मान नहीं पढ़ता या सेव करता।',
    untrustedTextWarning: 'साइट के टेक्स्ट में निर्देश जैसी भाषा है। OpenPath पेज के सभी टेक्स्ट को अविश्वसनीय डेटा मानता है।',
    uncertaintyLabel: 'साइट निर्देश जांचें',
    evidenceLabel: 'पेज पर दिखा निर्देश',
    dependsOnLabel: 'निर्भर करता है',
    repeatedGroupLabel: 'दोहराई गई प्रविष्टि',
    glossarySearchPlaceholder: 'शब्द खोजें (जैसे अधिवास, IFSC, नामांकित)…',
    glossaryEmpty: 'आपकी खोज से मेल खाने वाला कोई शब्द नहीं मिला।',
    checkpoint: {
      heading: 'वैकल्पिक लोकल चेकपॉइंट',
      description: 'केवल ओरिजिन, संरचना फिंगरप्रिंट, पूर्ण फ़ील्ड ID (मान नहीं) और समाप्ति समय इसी डिवाइस पर सहेजता है।',
      optInToggle: 'लोकल प्रगति चेकपॉइंट की अनुमति दें (वैकल्पिक)',
      saveButton: 'चेकपॉइंट सहेजें',
      resumeNote: 'वापस आने पर लाइव पेज हमेशा दोबारा स्कैन होता है। खाली फ़ील्ड कभी पूर्ण नहीं माने जाते।',
      deleteButton: 'चेकपॉइंट हटाएं',
      savedLabel: 'सहेजा गया चेकपॉइंट',
      expiresLabel: 'समाप्ति',
      noneSaved: 'इस साइट के लिए कोई चेकपॉइंट सहेजा नहीं गया है।',
      deletedNotice: 'लोकल चेकपॉइंट हटाया गया।',
    },
    safetyListTitle: 'OpenPath कभी नहीं करता',
    safetyGuarantees: [
      'टाइप किए गए मान कभी कैप्चर या स्टोर नहीं करता',
      'पासवर्ड, OTP, भुगतान, पहचान या अपलोड फ़ील्ड नहीं पढ़ता',
      'स्वयं टाइप, सबमिट या भुगतान नहीं करता',
      'लॉग इन या CAPTCHA बायपास नहीं करता',
      'नेटवर्क पर कोई डेटा नहीं भेजता',
    ],
  },
  mr: {
    appName: 'OpenPath',
    tagline: 'लोकल-फर्स्ट फॉर्म सहाय्यक. नियंत्रण तुमच्याकडेच.',
    skipToContent: 'मुख्य पॅनेलवर जा',
    scanPage: 'सध्याचे पेज स्कॅन करा',
    rescanPage: 'पुन्हा स्कॅन करा',
    scanning: 'दिसणारे फील्ड स्कॅन होत आहेत…',
    nextRequired: 'पुढील आवश्यक फील्ड',
    focusField: 'हायलाइट व फोकस',
    clearHighlight: 'हायलाइट काढा',
    languageLabel: 'UI आणि शब्दकोश भाषा',
    languageNote: 'हे फक्त OpenPath ची बटणे आणि शब्दकोश बदलते. वेबसाइटवरील मूळ मजकूर तसाच राहतो.',
    privacyBadge: 'ऑफलाइन · मूल्ये जतन होत नाहीत',
    tabs: {
      steps: 'टप्पे',
      fields: 'सर्व फील्ड',
      glossary: 'शब्दकोश',
      privacy: 'गोपनीयता',
    },
    fieldSearchPlaceholder: 'दिसणारी फील्ड शोधा…',
    fieldFilterAll: 'सर्व',
    readAloud: 'वाचून दाखवा',
    stopSpeech: 'थांबा',
    speechUnsupported: 'या ब्राउझरमध्ये वाचून दाखवण्याची सुविधा उपलब्ध नाही.',
    speechFallbackNotice: 'पर्यायी आवाज वापरला',
    onboardingTitle: 'OpenPath कसे वापरावे',
    onboardingSteps: [
      'तुम्हाला भरायचा असलेला फॉर्म या टॅबमध्ये उघडा.',
      '"सध्याचे पेज स्कॅन करा" क्लिक करा (फक्त तुमच्या सूचनेवरून स्थानिक पातळीवर चालते).',
      '"पुढील आवश्यक फील्ड" किंवा "हायलाइट व फोकस" वापरून प्रत्येक फील्डवर जा आणि साइटवर स्वतः भरा.',
    ],
    staleTabTitle: 'टॅब किंवा पेज बदलले',
    staleTabBody: 'चुकीच्या टॅबवर फोकस होऊ नये म्हणून मागील स्कॅन साफ केला आहे. या टॅबसाठी पुन्हा स्कॅन करा.',
    permissionNeededTitle: 'या टॅबसाठी परवानगी आवश्यक',
    permissionNeededBody: 'तात्पुरती परवानगी देण्यासाठी टूलबारवरील OpenPath आयकॉनवर क्लिक करा, नंतर स्कॅन करा.',
    workerRestartedTitle: 'बॅकग्राउंड वर्कर पुन्हा सुरू झाले',
    workerRestartedBody: 'OpenPath नव्याने सुरू झाले आहे. ताज्या स्कॅनसाठी क्लिक करा.',
    unsupportedPageNotice: 'OpenPath फक्त सामान्य http:// किंवा https:// पेज तपासतो.',
    unsupportedWidgetsNote: 'कस्टम ARIA किंवा contenteditable विजेट आढळले; सुरक्षेसाठी ते तपासले जात नाहीत.',
    shadowRootsNote: 'Shadow-DOM घटक आढळले; त्यांच्यातील फील्ड दिसणार नाहीत.',
    redactedNotice: 'काढलेल्या मजकुरातील वैयक्तिक दिसणारी माहिती (उदा. ईमेल किंवा मोठे क्रमांक) लपवली आहे.',
    counts: {
      completed: 'पूर्ण',
      blocking: 'अडथळे',
      missing: 'उरलेले',
      invalid: 'अवैध',
      unknown: 'अनिश्चित',
      optional: 'ऐच्छिक',
      excludedSensitive: 'वगळलेले',
    },
    statusLabels: {
      valid: 'योग्य',
      missing: 'रिकामे',
      invalid: 'अवैध',
      unknown: 'अनिश्चित',
    },
    ruleSource: {
      siteProvided: 'साइटने दिलेला नियम',
      inferred: 'अंदाजित संकेत',
    },
    emptyStateTitle: 'सुरुवातीसाठी तयार',
    emptyStateBody: 'या टॅबवरील दिसणारे, सुरक्षित फॉर्म फील्ड पाहण्यासाठी "सध्याचे पेज स्कॅन करा" क्लिक करा. OpenPath पासवर्ड, पेमेंट, OTP किंवा फाईल अपलोड वाचत नाही.',
    noFieldsFound: 'या पेजवर कोणतेही दिसणारे, सक्रिय, असुरक्षित नसलेले फॉर्म फील्ड आढळले नाही.',
    sessionExpiredTitle: 'सत्र संपल्याची शक्यता',
    sessionExpiredBody: 'पेजवर सत्र संपल्याचा संदेश दिसतो आहे. वेबसाइटवर स्वतः लॉग इन करा आणि पुन्हा स्कॅन करा. OpenPath लॉग इन किंवा CAPTCHA टाळत नाही.',
    authCaptchaWarning: 'लॉग इन किंवा CAPTCHA आढळला. तो वेबसाइटवर स्वतः पूर्ण करा.',
    crossOriginWarning: 'क्रॉस-ओरिजिन फ्रेम आढळले. सुरक्षेसाठी OpenPath दुसऱ्या ओरिजिनचे फ्रेम वाचू शकत नाही.',
    sensitiveExcludedNote: 'संवेदनशील किंवा अपलोड फील्ड वगळले आहेत. OpenPath त्यांची मूल्ये वाचत किंवा साठवत नाही.',
    untrustedTextWarning: 'साइटच्या मजकुरात सूचनेसारखी भाषा आहे. OpenPath सर्व पेज मजकूर अविश्वासू डेटा मानतो.',
    uncertaintyLabel: 'साइट सूचना तपासा',
    evidenceLabel: 'पेजवरील मूळ सूचना',
    dependsOnLabel: 'अवलंबून आहे',
    repeatedGroupLabel: 'पुनरावृत्त नोंद',
    glossarySearchPlaceholder: 'शब्द शोधा (उदा. अधिवास, IFSC, नामनिर्देशित)…',
    glossaryEmpty: 'तुमच्या शोधाशी जुळणारे कोणतेही शब्द सापडले नाहीत.',
    checkpoint: {
      heading: 'ऐच्छिक लोकल चेकपॉइंट',
      description: 'फक्त ओरिजिन, रचना फिंगरप्रिंट, पूर्ण फील्ड ID (मूल्ये नाहीत) आणि मुदत या डिव्हाइसवर साठवते.',
      optInToggle: 'लोकल प्रगती चेकपॉइंटला परवानगी द्या (ऐच्छिक)',
      saveButton: 'चेकपॉइंट जतन करा',
      resumeNote: 'परत आल्यावर लाईव्ह पेज नेहमी पुन्हा स्कॅन होते. रिकामे फील्ड कधीही पूर्ण मानले जात नाहीत.',
      deleteButton: 'चेकपॉइंट काढा',
      savedLabel: 'जतन केलेला चेकपॉइंट',
      expiresLabel: 'मुदत संपते',
      noneSaved: 'या साइटसाठी कोणताही चेकपॉइंट जतन केलेला नाही.',
      deletedNotice: 'लोकल चेकपॉइंट काढून टाकला.',
    },
    safetyListTitle: 'OpenPath कधीही करत नाही',
    safetyGuarantees: [
      'टाइप केलेली मूल्ये कधीही कॅप्चर किंवा साठवत नाही',
      'पासवर्ड, OTP, पेमेंट, ओळख किंवा अपलोड फील्ड वाचत नाही',
      'स्वतः टाइप, सबमिट किंवा पेमेंट करत नाही',
      'लॉग इन किंवा CAPTCHA बायपास करत नाही',
      'नेटवर्कवर कोणताही डेटा पाठवत नाही',
    ],
  },
};

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  {
    id: 'domicile',
    matchTerms: ['domicile', 'residence certificate', 'अधिवास', 'रहिवासी'],
    term: {
      en: 'Domicile',
      hi: 'अधिवास (Domicile)',
      mr: 'अधिवास / रहिवासी (Domicile)',
    },
    plainDefinition: {
      en: 'The state or region that counts as your permanent official home.',
      hi: 'वह राज्य या क्षेत्र जिसे आपका स्थायी आधिकारिक निवास माना जाता है।',
      mr: 'तुमचे कायमचे अधिकृत वास्तव्य असलेले राज्य किंवा प्रदेश.',
    },
    exampleNote: {
      en: 'Often requires an official certificate issued by a local government office.',
      hi: 'अक्सर इसके लिए स्थानीय सरकारी कार्यालय द्वारा जारी प्रमाणपत्र की आवश्यकता होती है।',
      mr: 'यासाठी अनेकदा स्थानिक सरकारी कार्यालयाचे प्रमाणपत्र लागते.',
    },
  },
  {
    id: 'attestation',
    matchTerms: ['attestation', 'self-attested', 'attested', 'सत्यापन', 'साक्षांकित'],
    term: {
      en: 'Self-attested / Attestation',
      hi: 'स्व-सत्यापित / सत्यापन',
      mr: 'स्व-साक्षांकित / साक्षांकन',
    },
    plainDefinition: {
      en: 'Confirming a copy is genuine by signing it yourself (or having an authorized official sign it).',
      hi: 'फोटोकॉपी पर स्वयं हस्ताक्षर करके (या अधिकृत अधिकारी से हस्ताक्षर कराकर) उसे असली प्रमाणित करना।',
      mr: 'प्रत खरी असल्याची स्वतःची सही करून (किंवा अधिकाऱ्याकडून) खात्री देणे.',
    },
    exampleNote: {
      en: 'Check whether the form asks for self-attestation or a gazetted officer.',
      hi: 'जांचें कि फॉर्म में स्व-सत्यापन मांगा गया है या राजपत्रित अधिकारी का सत्यापन।',
      mr: 'फॉर्ममध्ये स्व-साक्षांकन हवे आहे की राजपत्रित अधिकाऱ्याचे ते तपासा.',
    },
  },
  {
    id: 'declaration',
    matchTerms: ['declaration', 'affidavit', 'undertaking', 'घोषणा', 'शपथपत्र', 'हमीपत्र'],
    term: {
      en: 'Declaration / Undertaking',
      hi: 'घोषणा / शपथपत्र',
      mr: 'घोषणापत्र / हमीपत्र',
    },
    plainDefinition: {
      en: 'A formal statement promising that the information you entered is true and accurate.',
      hi: 'एक औपचारिक कथन कि आपके द्वारा दी गई जानकारी सत्य और सही है।',
      mr: 'तुम्ही दिलेली माहिती खरी आणि अचूक असल्याची औपचारिक खात्री.',
    },
    exampleNote: {
      en: 'Read the full text before checking the box. OpenPath never accepts it for you.',
      hi: 'बॉक्स चुनने से पहले पूरा टेक्स्ट पढ़ें। OpenPath इसे आपके लिए स्वीकार नहीं करता।',
      mr: 'बॉक्स निवडण्यापूर्वी पूर्ण मजकूर वाचा. OpenPath तुमच्या वतीने तो स्वीकारत नाही.',
    },
  },
  {
    id: 'nominee',
    matchTerms: ['nominee', 'beneficiary', 'नामांकित', 'वारसदार'],
    term: {
      en: 'Nominee / Beneficiary',
      hi: 'नामांकित व्यक्ति (Nominee)',
      mr: 'नामनिर्देशित व्यक्ती (Nominee)',
    },
    plainDefinition: {
      en: 'The trusted person you designate to receive benefits or act on your behalf if needed.',
      hi: 'वह भरोसेमंद व्यक्ति जिसे ज़रूरत पड़ने पर लाभ या जिम्मेदारी सौंपी जाती है।',
      mr: 'गरज भासल्यास लाभ किंवा जबाबदारी स्वीकारण्यासाठी नेमलेली विश्वासू व्यक्ती.',
    },
    exampleNote: {
      en: 'Check relationship and spelling against official ID records.',
      hi: 'संबंध और नाम की वर्तनी आधिकारिक पहचान पत्र से मिला लें।',
      mr: 'नाते आणि नावाचे स्पेलिंग अधिकृत ओळखपत्राशी जुळवून घ्या.',
    },
  },
  {
    id: 'ifsc',
    matchTerms: ['ifsc', 'routing number', 'sort code', 'bank code'],
    term: {
      en: 'IFSC / Routing code',
      hi: 'IFSC / बैंक रूटिंग कोड',
      mr: 'IFSC / बँक रूटिंग कोड',
    },
    plainDefinition: {
      en: 'A bank branch identifier printed on a cheque leaf or passbook. Do not type it into untrusted sites.',
      hi: 'चेक बुक या पासबुक पर छपा बैंक शाखा कोड। अविश्वसनीय साइटों पर इसे दर्ज न करें।',
      mr: 'चेकबुक किंवा पासबुकवर असलेला बँक शाखेचा कोड. अविश्वसनीय साइटवर भरू नका.',
    },
    exampleNote: {
      en: 'OpenPath skips banking inputs so values are never inspected.',
      hi: 'OpenPath बैंकिंग फ़ील्ड को छोड़ देता है ताकि कोई मान पढ़ा न जाए।',
      mr: 'OpenPath बँकिंग फील्ड वगळतो त्यामुळे मूल्ये कधीही वाचली जात नाहीत.',
    },
  },
  {
    id: 'pin-postal',
    matchTerms: ['pin code', 'pincode', 'postal code', 'zip code', 'पिन कोड'],
    term: {
      en: 'Postal / PIN code',
      hi: 'डाक / पिन कोड',
      mr: 'टपाल / पिन कोड',
    },
    plainDefinition: {
      en: 'The numeric code used by postal services to identify your delivery area.',
      hi: 'डाक सेवा द्वारा आपके पते के क्षेत्र की पहचान करने वाला अंक कोड।',
      mr: 'तुमचा टपाल वितरण परिसर ओळखण्यासाठी वापरला जाणारा क्रमांक.',
    },
    exampleNote: {
      en: 'India uses 6-digit PIN codes; other countries use their own postal format.',
      hi: 'भारत में 6 अंकों का पिन कोड उपयोग होता है।',
      mr: 'भारतात 6 अंकी पिन कोड वापरला जातो.',
    },
  },
  {
    id: 'prior-auth',
    matchTerms: ['prior authorization', 'referral', 'pre-auth', 'संदर्भ'],
    term: {
      en: 'Referral / Prior authorization',
      hi: 'रेफरल / पूर्व अनुमति',
      mr: 'रेफरल / पूर्व परवानगी',
    },
    plainDefinition: {
      en: 'Approval from a doctor or insurer that may be required before certain appointments or treatments.',
      hi: 'कुछ जांचों या अपॉइंटमेंट से पहले डॉक्टर या बीमा कंपनी से मिलने वाली अनुमति।',
      mr: 'काही तपासण्या किंवा उपचारांपूर्वी डॉक्टर किंवा विमा कंपनीची आवश्यक परवानगी.',
    },
    exampleNote: {
      en: 'Verify directly with the clinic if you are unsure whether one is needed.',
      hi: 'यदि स्पष्ट न हो तो सीधे क्लिनिक से पुष्टि करें।',
      mr: 'खात्री नसल्यास थेट क्लिनिकशी संपर्क साधा.',
    },
  },
  {
    id: 'copay',
    matchTerms: ['copay', 'co-pay', 'deductible', 'out-of-pocket'],
    term: {
      en: 'Co-pay / Out-of-pocket',
      hi: 'को-पे / स्वयं भुगतान हिस्सा',
      mr: 'को-पे / स्वतः भरायचा हिस्सा',
    },
    plainDefinition: {
      en: 'The fixed portion of a medical visit cost that you pay directly.',
      hi: 'चिकित्सा खर्च का वह निश्चित हिस्सा जो आप सीधे चुकाते हैं।',
      mr: 'वैद्यकीय खर्चाचा तुम्ही स्वतः भरणारा ठराविक भाग.',
    },
    exampleNote: {
      en: 'Confirm any fee before agreeing to a booking. OpenPath never handles payments.',
      hi: 'बुकिंग से पहले शुल्क की जांच करें। OpenPath भुगतान नहीं करता।',
      mr: 'बुकिंगपूर्वी शुल्काची खात्री करा. OpenPath पेमेंट हाताळत नाही.',
    },
  },
  {
    id: 'otp-cvv',
    matchTerms: ['otp', 'cvv', 'cvc', '2fa', 'verification code'],
    term: {
      en: 'OTP / CVV (Sensitive)',
      hi: 'OTP / CVV (संवेदनशील)',
      mr: 'OTP / CVV (संवेदनशील)',
    },
    plainDefinition: {
      en: 'Private security codes used to verify your identity or card. Never share them with anyone.',
      hi: 'आपकी पहचान या कार्ड की पुष्टि के लिए गोपनीय सुरक्षा कोड। इन्हें किसी से साझा न करें।',
      mr: 'तुमची ओळख किंवा कार्ड तपासण्यासाठी असलेले गुप्त कोड. ते कोणालाही सांगू नका.',
    },
    exampleNote: {
      en: 'OpenPath always skips these fields and never reads them.',
      hi: 'OpenPath इन फ़ील्ड को हमेशा छोड़ देता है।',
      mr: 'OpenPath ही फील्ड नेहमी वगळतो.',
    },
  },
  {
    id: 'applicant-category',
    matchTerms: ['category', 'caste', 'quota', 'reservation', 'प्रवर्ग', 'वर्ग'],
    term: {
      en: 'Applicant category',
      hi: 'आवेदक वर्ग / श्रेणी',
      mr: 'अर्जदार प्रवर्ग',
    },
    plainDefinition: {
      en: 'Official eligibility classification requested by admissions or government portals.',
      hi: 'प्रवेश या सरकारी पोर्टल द्वारा पूछा जाने वाला आधिकारिक पात्रता वर्ग।',
      mr: 'प्रवेश किंवा सरकारी पोर्टलवर विचारला जाणारा अधिकृत पात्रता प्रवर्ग.',
    },
    exampleNote: {
      en: 'Select strictly based on your valid official records. OpenPath does not judge eligibility.',
      hi: 'केवल अपने वैध आधिकारिक दस्तावेज़ों के अनुसार चुनें। OpenPath पात्रता तय नहीं करता।',
      mr: 'केवळ तुमच्या वैध अधिकृत कागदपत्रांनुसार निवडा. OpenPath पात्रता ठरवत नाही.',
    },
  },
];

export function matchGlossaryForText(text: string): readonly GlossaryEntry[] {
  const lowered = text.toLowerCase();
  if (!lowered.trim()) return [];
  return GLOSSARY_ENTRIES.filter((entry) =>
    entry.matchTerms.some((term) => lowered.includes(term.toLowerCase()))
  );
}
