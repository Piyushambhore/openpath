import type { GlossaryEntry, SupportedLocale } from './schema';

export interface UIStrings {
  readonly appName: string;
  readonly startSentence: string;
  readonly startGuiding: string;
  readonly rescanPage: string;
  readonly scanning: string;
  readonly moreButton: string;
  readonly backToGuide: string;
  readonly progressOfRequired: (done: number, total: number) => string;
  readonly progressOptionalOnly: (total: number) => string;
  readonly showMeWhere: string;
  readonly clearHighlight: string;
  readonly backStep: string;
  readonly nextStep: string;
  readonly stepCounter: (idx: number, total: number) => string;
  readonly allDoneTitle: string;
  readonly allDoneBody: string;
  readonly partialDoneTitle: string;
  readonly partialDoneBody: string;
  readonly manualReviewLabel: string;
  readonly allDoneNote: string;
  readonly reviewAllFields: string;
  readonly checkSiteNote: string;
  readonly skippedQuietNote: (count: number) => string;
  readonly unsupportedQuietNote: (count: number) => string;
  readonly languageLabel: string;
  readonly languageNote: string;
  readonly privacyBadge: string;
  readonly menu: {
    readonly allFields: string;
    readonly glossary: string;
    readonly checkpoints: string;
    readonly privacy: string;
    readonly language: string;
  };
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
  readonly skipToContent: string;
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
  readonly fieldSearchPlaceholder: string;
  readonly fieldFilterAll: string;
  readonly glossarySearchPlaceholder: string;
  readonly glossaryEmpty: string;
  readonly readAloud: string;
  readonly stopSpeech: string;
  readonly speechUnsupported: string;
  readonly speechFallbackNotice: string;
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
  readonly tryAgain: string;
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
  readonly privacyDetailsTitle: string;
  readonly privacyFooterNote: string;
}

export const UI_STRINGS: Readonly<Record<SupportedLocale, UIStrings>> = {
  en: {
    appName: 'OpenPath',
    startSentence: 'I guide you through this form one step at a time, privately on your device.',
    startGuiding: 'Start guiding me',
    rescanPage: 'Scan again',
    scanning: 'Looking at this page…',
    moreButton: 'More',
    backToGuide: 'Back to guide',
    progressOfRequired: (done, total) => `${done} of ${total} required fields`,
    progressOptionalOnly: (total) => `${total} optional fields`,
    showMeWhere: 'Show me where',
    clearHighlight: 'Hide highlight',
    backStep: 'Back',
    nextStep: 'Next',
    stepCounter: (idx, total) => `Field ${idx} of ${total}`,
    allDoneTitle: 'All required fields look filled in',
    allDoneBody: 'Review your answers carefully on the website, then submit yourself when you are ready.',
    partialDoneTitle: 'Visible required fields look filled in',
    partialDoneBody: 'Some private or unsupported sections were skipped for safety. Review those directly on the website before submitting.',
    manualReviewLabel: 'Check manually on site',
    allDoneNote: 'OpenPath never submits forms for you.',
    reviewAllFields: 'Review all fields',
    checkSiteNote: 'Check the instructions on the website for this field.',
    skippedQuietNote: (count) => `${count} private field${count === 1 ? '' : 's'} skipped for safety.`,
    unsupportedQuietNote: (count) => `${count} unsupported item${count === 1 ? '' : 's'} on this page cannot be guided.`,
    languageLabel: 'Language',
    languageNote: 'Changes OpenPath menus and glossary only. Website text stays in its original language.',
    privacyBadge: 'Private on device',
    menu: {
      allFields: 'All fields',
      glossary: 'Word meanings',
      checkpoints: 'Save progress',
      privacy: 'Privacy & details',
      language: 'Language',
    },
    counts: {
      completed: 'Done',
      blocking: 'Blocking',
      missing: 'Missing',
      invalid: 'Needs fixing',
      unknown: 'Check site',
      optional: 'Optional',
      excludedSensitive: 'Skipped',
    },
    statusLabels: {
      valid: 'Done',
      missing: 'Missing',
      invalid: 'Needs fixing',
      unknown: 'Check site',
    },
    ruleSource: {
      siteProvided: 'From website',
      inferred: 'Suggested',
    },
    skipToContent: 'Skip to guide',
    noFieldsFound: 'No supported form fields were found on this page.',
    sessionExpiredTitle: 'You may be signed out',
    sessionExpiredBody: 'Sign back in on the website first, then tap Scan again.',
    authCaptchaWarning: 'Please complete the sign-in or security check on the website yourself.',
    crossOriginWarning: 'Some embedded parts of this page come from another site and cannot be read.',
    sensitiveExcludedNote: 'Password, payment, ID, or upload fields were skipped for your privacy.',
    untrustedTextWarning: 'Some text on this page looks like a command. OpenPath ignores commands inside websites.',
    uncertaintyLabel: 'Check website instructions',
    evidenceLabel: 'Website says',
    dependsOnLabel: 'Shown because of',
    repeatedGroupLabel: 'Entry',
    fieldSearchPlaceholder: 'Search fields…',
    fieldFilterAll: 'All',
    glossarySearchPlaceholder: 'Look up a form word…',
    glossaryEmpty: 'No matching words found.',
    readAloud: 'Read aloud',
    stopSpeech: 'Stop',
    speechUnsupported: 'Read-aloud is not available in this browser.',
    speechFallbackNotice: 'Using backup voice',
    staleTabTitle: 'Page changed',
    staleTabBody: 'Tap Start guiding me to look at this new page.',
    permissionNeededTitle: 'Tap the OpenPath icon first',
    permissionNeededBody: 'Click the OpenPath icon on your browser toolbar for this tab, then try again.',
    workerRestartedTitle: 'Ready to scan again',
    workerRestartedBody: 'Tap Start guiding me for a fresh look at this page.',
    unsupportedPageNotice: 'OpenPath only works on normal web pages (http or https).',
    unsupportedWidgetsNote: 'Custom editable boxes cannot be read for safety.',
    shadowRootsNote: 'Some nested components may not appear in this guide.',
    redactedNotice: 'Personal-looking details inside site text were hidden automatically.',
    tryAgain: 'Try again',
    checkpoint: {
      heading: 'Save progress on this device (optional)',
      description: 'Remembers only which fields were done (never what you typed). Automatically expires.',
      optInToggle: 'Allow saving progress on this device',
      saveButton: 'Save now',
      resumeNote: 'Coming back always rechecks the live page first. Empty fields are never marked done.',
      deleteButton: 'Delete saved progress',
      savedLabel: 'Saved',
      expiresLabel: 'Expires',
      noneSaved: 'No saved progress for this page.',
      deletedNotice: 'Saved progress deleted.',
    },
    safetyListTitle: 'What OpenPath never does',
    safetyGuarantees: [
      'Never saves what you type',
      'Never reads passwords, OTPs, cards, IDs, or uploads',
      'Never types, submits, or pays for you',
      'Never skips logins or CAPTCHAs',
      'Never sends data over the internet',
    ],
    privacyDetailsTitle: 'Privacy & scan details',
    privacyFooterNote: 'OpenPath reads visible non-sensitive form labels locally while guiding you. Nothing leaves your device.',
  },
  hi: {
    appName: 'OpenPath',
    startSentence: 'मैं इस फॉर्म में एक-एक कदम आपकी मदद करूँगा, पूरी तरह आपके डिवाइस पर।',
    startGuiding: 'मेरी मदद शुरू करें',
    rescanPage: 'फिर से देखें',
    scanning: 'पेज देखा जा रहा है…',
    moreButton: 'और',
    backToGuide: 'गाइड पर लौटें',
    progressOfRequired: (done, total) => `${total} में से ${done} ज़रूरी फ़ील्ड`,
    progressOptionalOnly: (total) => `${total} वैकल्पिक फ़ील्ड`,
    showMeWhere: 'जगह दिखाएं',
    clearHighlight: 'निशान हटाएं',
    backStep: 'पिछला',
    nextStep: 'अगला',
    stepCounter: (idx, total) => `फ़ील्ड ${idx} / ${total}`,
    allDoneTitle: 'सभी ज़रूरी फ़ील्ड भरे दिख रहे हैं',
    allDoneBody: 'वेबसाइट पर अपने उत्तर ध्यान से जांचें और तैयार होने पर स्वयं सबमिट करें।',
    partialDoneTitle: 'दिखने वाले ज़रूरी फ़ील्ड भरे दिख रहे हैं',
    partialDoneBody: 'सुरक्षा के लिए कुछ निजी या असमर्थित हिस्से छोड़े गए हैं। सबमिट करने से पहले उन्हें वेबसाइट पर स्वयं जांचें।',
    manualReviewLabel: 'वेबसाइट पर स्वयं जांचें',
    allDoneNote: 'OpenPath आपकी ओर से फॉर्म सबमिट नहीं करता।',
    reviewAllFields: 'सभी फ़ील्ड देखें',
    checkSiteNote: 'इस फ़ील्ड के लिए वेबसाइट पर दिए निर्देश देखें।',
    skippedQuietNote: (count) => `सुरक्षा के लिए ${count} निजी फ़ील्ड छोड़े गए।`,
    unsupportedQuietNote: (count) => `${count} हिस्से पढ़े नहीं जा सके।`,
    languageLabel: 'भाषा',
    languageNote: 'यह केवल OpenPath के बटन और शब्दकोश बदलता है। वेबसाइट का मूल टेक्स्ट वैसा ही रहता है।',
    privacyBadge: 'आपके डिवाइस पर सुरक्षित',
    menu: {
      allFields: 'सभी फ़ील्ड',
      glossary: 'शब्दों का अर्थ',
      checkpoints: 'प्रगति सहेजें',
      privacy: 'गोपनीयता व विवरण',
      language: 'भाषा',
    },
    counts: {
      completed: 'पूर्ण',
      blocking: 'बाकी/गलत',
      missing: 'खाली',
      invalid: 'सुधारें',
      unknown: 'जांचें',
      optional: 'वैकल्पिक',
      excludedSensitive: 'छोड़े गए',
    },
    statusLabels: {
      valid: 'हो गया',
      missing: 'खाली',
      invalid: 'सुधारें',
      unknown: 'जांचें',
    },
    ruleSource: {
      siteProvided: 'वेबसाइट से',
      inferred: 'सुझाव',
    },
    skipToContent: 'गाइड पर जाएं',
    noFieldsFound: 'इस पेज पर कोई समर्थित फॉर्म फ़ील्ड नहीं मिला।',
    sessionExpiredTitle: 'शायद आप साइन आउट हो गए हैं',
    sessionExpiredBody: 'पहले वेबसाइट पर दोबारा साइन इन करें, फिर "फिर से देखें" चुनें।',
    authCaptchaWarning: 'कृपया लॉग इन या सुरक्षा जांच वेबसाइट पर स्वयं पूरी करें।',
    crossOriginWarning: 'इस पेज के कुछ हिस्से दूसरी वेबसाइट से हैं और पढ़े नहीं जा सकते।',
    sensitiveExcludedNote: 'गोपनीयता के लिए पासवर्ड, भुगतान, पहचान या अपलोड फ़ील्ड छोड़े गए।',
    untrustedTextWarning: 'पेज के कुछ टेक्स्ट में निर्देश जैसी भाषा है। OpenPath उसे अनदेखा करता है।',
    uncertaintyLabel: 'वेबसाइट निर्देश जांचें',
    evidenceLabel: 'वेबसाइट कहती है',
    dependsOnLabel: 'निर्भर करता है',
    repeatedGroupLabel: 'प्रविष्टि',
    fieldSearchPlaceholder: 'फ़ील्ड खोजें…',
    fieldFilterAll: 'सभी',
    glossarySearchPlaceholder: 'फॉर्म शब्द खोजें…',
    glossaryEmpty: 'कोई शब्द नहीं मिला।',
    readAloud: 'सुनें',
    stopSpeech: 'रोकें',
    speechUnsupported: 'इस ब्राउज़र में पढ़कर सुनाने की सुविधा नहीं है।',
    speechFallbackNotice: 'वैकल्पिक आवाज़',
    staleTabTitle: 'पेज बदल गया',
    staleTabBody: 'इस नए पेज को देखने के लिए "मेरी मदद शुरू करें" दबाएं।',
    permissionNeededTitle: 'पहले OpenPath आइकन दबाएं',
    permissionNeededBody: 'इस टैब के लिए टूलबार पर OpenPath आइकन क्लिक करें, फिर कोशिश करें।',
    workerRestartedTitle: 'फिर से तैयार',
    workerRestartedBody: 'ताज़ा जांच के लिए "मेरी मदद शुरू करें" दबाएं।',
    unsupportedPageNotice: 'OpenPath केवल सामान्य वेब पेजों (http या https) पर काम करता है।',
    unsupportedWidgetsNote: 'सुरक्षा के लिए कुछ कस्टम बॉक्स पढ़े नहीं जाते।',
    shadowRootsNote: 'कुछ छुपे हुए हिस्से इस गाइड में नहीं दिख सकते।',
    redactedNotice: 'व्यक्तिगत दिखने वाली जानकारी अपने-आप छुपाई गई है।',
    tryAgain: 'फिर कोशिश करें',
    checkpoint: {
      heading: 'इस डिवाइस पर प्रगति सहेजें (वैकल्पिक)',
      description: 'केवल यह याद रखता है कि कौन से फ़ील्ड पूरे हुए (आपने क्या टाइप किया वह नहीं)।',
      optInToggle: 'इस डिवाइस पर प्रगति सहेजने की अनुमति दें',
      saveButton: 'अभी सहेजें',
      resumeNote: 'वापस आने पर पेज हमेशा दोबारा जांचा जाता है। खाली फ़ील्ड पूर्ण नहीं माने जाते।',
      deleteButton: 'सहेजी प्रगति हटाएं',
      savedLabel: 'सहेजा गया',
      expiresLabel: 'समाप्ति',
      noneSaved: 'कोई सहेजी प्रगति नहीं है।',
      deletedNotice: 'सहेजी प्रगति हटाई गई।',
    },
    safetyListTitle: 'OpenPath कभी नहीं करता',
    safetyGuarantees: [
      'आप जो टाइप करते हैं उसे कभी सहेजता नहीं',
      'पासवर्ड, OTP, कार्ड, पहचान या अपलोड नहीं पढ़ता',
      'स्वयं टाइप, सबमिट या भुगतान नहीं करता',
      'लॉग इन या CAPTCHA बायपास नहीं करता',
      'इंटरनेट पर कोई डेटा नहीं भेजता',
    ],
    privacyDetailsTitle: 'गोपनीयता व स्कैन विवरण',
    privacyFooterNote: 'OpenPath केवल सुरक्षित लेबल स्थानीय रूप से पढ़ता है। कुछ भी बाहर नहीं भेजा जाता।',
  },
  mr: {
    appName: 'OpenPath',
    startSentence: 'मी तुम्हाला या फॉर्ममध्ये एक-एक टप्पा मदत करीन, पूर्णपणे तुमच्या डिव्हाइसवर.',
    startGuiding: 'मला मदत सुरू करा',
    rescanPage: 'पुन्हा पहा',
    scanning: 'पेज पाहत आहे…',
    moreButton: 'आणखी',
    backToGuide: 'मार्गदर्शकाकडे जा',
    progressOfRequired: (done, total) => `${total} पैकी ${done} आवश्यक फील्ड`,
    progressOptionalOnly: (total) => `${total} ऐच्छिक फील्ड`,
    showMeWhere: 'जागा दाखवा',
    clearHighlight: 'खूण काढा',
    backStep: 'मागे',
    nextStep: 'पुढे',
    stepCounter: (idx, total) => `फील्ड ${idx} / ${total}`,
    allDoneTitle: 'सर्व आवश्यक फील्ड भरलेले दिसत आहेत',
    allDoneBody: 'वेबसाइटवर तुमची उत्तरे नीट तपासा आणि तयार झाल्यावर स्वतः सबमिट करा.',
    partialDoneTitle: 'दिसणारी आवश्यक फील्ड भरलेली दिसत आहेत',
    partialDoneBody: 'सुरक्षेसाठी काही खाजगी किंवा असमर्थित भाग वगळले आहेत. सबमिट करण्यापूर्वी ते वेबसाइटवर स्वतः तपासा.',
    manualReviewLabel: 'वेबसाइटवर स्वतः तपासा',
    allDoneNote: 'OpenPath तुमच्या वतीने फॉर्म सबमिट करत नाही.',
    reviewAllFields: 'सर्व फील्ड पहा',
    checkSiteNote: 'या फील्डसाठी वेबसाइटवरील सूचना पहा.',
    skippedQuietNote: (count) => `सुरक्षेसाठी ${count} खाजगी फील्ड वगळले.`,
    unsupportedQuietNote: (count) => `${count} भाग वाचता आले नाहीत.`,
    languageLabel: 'भाषा',
    languageNote: 'हे फक्त OpenPath ची बटणे आणि शब्दकोश बदलते. वेबसाइटवरील मूळ मजकूर तसाच राहतो.',
    privacyBadge: 'डिव्हाइसवर सुरक्षित',
    menu: {
      allFields: 'सर्व फील्ड',
      glossary: 'शब्दांचा अर्थ',
      checkpoints: 'प्रगती जतन करा',
      privacy: 'गोपनीयता व तपशील',
      language: 'भाषा',
    },
    counts: {
      completed: 'पूर्ण',
      blocking: 'बाकी/चूक',
      missing: 'रिकामे',
      invalid: 'दुरुस्त करा',
      unknown: 'तपासा',
      optional: 'ऐच्छिक',
      excludedSensitive: 'वगळलेले',
    },
    statusLabels: {
      valid: 'पूर्ण',
      missing: 'रिकामे',
      invalid: 'दुरुस्त करा',
      unknown: 'तपासा',
    },
    ruleSource: {
      siteProvided: 'वेबसाइटवरून',
      inferred: 'सूचना',
    },
    skipToContent: 'मार्गदर्शकाकडे जा',
    noFieldsFound: 'या पेजवर कोणतेही समर्थित फॉर्म फील्ड सापडले नाही.',
    sessionExpiredTitle: 'तुम्ही साइन आउट झाले असावे',
    sessionExpiredBody: 'आधी वेबसाइटवर पुन्हा साइन इन करा, नंतर "पुन्हा पहा" दाबा.',
    authCaptchaWarning: 'कृपया लॉग इन किंवा सुरक्षा तपासणी वेबसाइटवर स्वतः पूर्ण करा.',
    crossOriginWarning: 'या पेजचे काही भाग दुसऱ्या वेबसाइटचे आहेत आणि वाचता येत नाहीत.',
    sensitiveExcludedNote: 'गोपनीयतेसाठी पासवर्ड, पेमेंट, ओळख किंवा अपलोड फील्ड वगळले.',
    untrustedTextWarning: 'पेजच्या मजकुरात सूचनेसारखी भाषा आहे. OpenPath त्याकडे दुर्लक्ष करतो.',
    uncertaintyLabel: 'वेबसाइट सूचना तपासा',
    evidenceLabel: 'वेबसाइट म्हणते',
    dependsOnLabel: 'अवलंबून आहे',
    repeatedGroupLabel: 'नोंद',
    fieldSearchPlaceholder: 'फील्ड शोधा…',
    fieldFilterAll: 'सर्व',
    glossarySearchPlaceholder: 'फॉर्म शब्द शोधा…',
    glossaryEmpty: 'कोणतेही शब्द सापडले नाहीत.',
    readAloud: 'ऐका',
    stopSpeech: 'थांबा',
    speechUnsupported: 'या ब्राउझरमध्ये वाचून दाखवण्याची सुविधा उपलब्ध नाही.',
    speechFallbackNotice: 'पर्यायी आवाज',
    staleTabTitle: 'पेज बदलले',
    staleTabBody: 'हे नवीन पेज पाहण्यासाठी "मला मदत सुरू करा" दाबा.',
    permissionNeededTitle: 'आधी OpenPath आयकॉन दाबा',
    permissionNeededBody: 'या टॅबसाठी टूलबारवरील OpenPath आयकॉनवर क्लिक करा, नंतर पुन्हा प्रयत्न करा.',
    workerRestartedTitle: 'पुन्हा तयार',
    workerRestartedBody: 'ताज्या तपासणीसाठी "मला मदत सुरू करा" दाबा.',
    unsupportedPageNotice: 'OpenPath फक्त सामान्य वेब पेजवर (http किंवा https) काम करतो.',
    unsupportedWidgetsNote: 'सुरक्षेसाठी काही कस्टम बॉक्स वाचले जात नाहीत.',
    shadowRootsNote: 'काही लपलेले भाग या मार्गदर्शकात दिसणार नाहीत.',
    redactedNotice: 'वैयक्तिक दिसणारी माहिती आपोआप लपवली आहे.',
    tryAgain: 'पुन्हा प्रयत्न करा',
    checkpoint: {
      heading: 'या डिव्हाइसवर प्रगती जतन करा (ऐच्छिक)',
      description: 'फक्त कोणते फील्ड पूर्ण झाले ते लक्षात ठेवते (तुम्ही काय टाइप केले ते नाही).',
      optInToggle: 'या डिव्हाइसवर प्रगती जतन करण्यास परवानगी द्या',
      saveButton: 'आता जतन करा',
      resumeNote: 'परत आल्यावर पेज नेहमी पुन्हा तपासले जाते. रिकामे फील्ड पूर्ण मानले जात नाहीत.',
      deleteButton: 'जतन केलेली प्रगती काढा',
      savedLabel: 'जतन केले',
      expiresLabel: 'मुदत संपते',
      noneSaved: 'कोणतीही जतन केलेली प्रगती नाही.',
      deletedNotice: 'जतन केलेली प्रगती काढली.',
    },
    safetyListTitle: 'OpenPath कधीही करत नाही',
    safetyGuarantees: [
      'तुम्ही काय टाइप करता ते कधीही जतन करत नाही',
      'पासवर्ड, OTP, कार्ड, ओळख किंवा अपलोड वाचत नाही',
      'स्वतः टाइप, सबमिट किंवा पेमेंट करत नाही',
      'लॉग इन किंवा CAPTCHA टाळत नाही',
      'इंटरनेटवर कोणताही डेटा पाठवत नाही',
    ],
    privacyDetailsTitle: 'गोपनीयता व स्कॅन तपशील',
    privacyFooterNote: 'OpenPath फक्त सुरक्षित लेबल स्थानिक पातळीवर वाचतो. काहीही बाहेर पाठवले जात नाही.',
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
