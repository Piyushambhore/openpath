import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveSiteAdapter } from '@openpath/core/adapters';
import {
  buildCheckpointFromSnapshot,
  reconcileCheckpointWithLiveScan,
  type ReconciledCheckpoint,
} from '@openpath/core/checkpoint';
import { buildLocalizedGuidance } from '@openpath/core/guidance';
import { GLOSSARY_ENTRIES, UI_STRINGS, matchGlossaryForText } from '@openpath/core/i18n';
import { GuideSession, type GuideError } from '@openpath/extension/guideSession';
import {
  type CheckpointRecord,
  type CheckpointSettings,
  type FieldStatus,
  type OpenPathSnapshot,
  type SafeFieldDescriptor,
  type SupportedLocale,
} from '@openpath/core/schema';
type Speech = typeof import('@openpath/core/speech');
import {
  deleteCheckpoint,
  loadCheckpoint,
  loadCheckpointSettings,
  loadLocalePreference,
  saveCheckpoint,
  saveCheckpointSettings,
  saveLocalePreference,
} from '@openpath/extension/storage';

type ViewMode =
  | 'guide'
  | 'menu'
  | 'all-fields'
  | 'glossary'
  | 'checkpoints'
  | 'privacy'
  | 'language';

type FieldFilter = 'all' | 'missing' | 'invalid' | 'unknown';

type PanelState =
  | 'idle'
  | 'loading'
  | 'ready'
  | GuideError;

const GUIDE_COPY = {
  en: {
    title: 'One field at a time', body: 'See what each field needs and find it on the page. You stay in control of every answer.',
    accessTitle: 'No access to this tab',
    access: 'On a web form, click OpenPath in the toolbar for this tab and try again. Browser pages are unavailable.',
    injection: 'This page blocked OpenPath. Try a regular web form outside the browser store or PDF viewer.',
    connection: 'The page did not respond. Reload the form, then open OpenPath again.',
    'invalid-data': 'This form is too large or could not be checked safely. Review it directly on the website.',
    moved: 'This field changed. Scan again to find it.', pause: 'Pause', resume: 'Resume', restart: 'Read again',
  },
  hi: {
    title: 'एक बार में एक फ़ील्ड', body: 'जानें कि क्या भरना है और वह पेज पर कहाँ है। हर जवाब आप खुद भरते हैं।',
    accessTitle: 'इस टैब की अनुमति नहीं है',
    access: 'वेब फ़ॉर्म वाले टैब में टूलबार पर OpenPath दबाएँ और फिर कोशिश करें। ब्राउज़र के अपने पेज उपलब्ध नहीं हैं।',
    injection: 'यहाँ OpenPath नहीं चल सकता। स्टोर या PDF के बजाय कोई वेब फ़ॉर्म खोलें।',
    connection: 'पेज से जवाब नहीं मिला। फ़ॉर्म फिर से लोड करके OpenPath खोलें।',
    'invalid-data': 'इस फ़ॉर्म की सुरक्षित जाँच नहीं हो सकी। इसे वेबसाइट पर जाँचें।',
    moved: 'फ़ील्ड बदल गई है। फिर स्कैन करें।', pause: 'रोकें', resume: 'जारी रखें', restart: 'फिर पढ़ें',
  },
  mr: {
    title: 'एका वेळी एक रकाना', body: 'काय भरायचे आणि तो रकाना पानावर कुठे आहे ते पाहा. प्रत्येक उत्तर तुम्ही स्वतः भरता.',
    accessTitle: 'या टॅबचा प्रवेश नाही',
    access: 'वेब फॉर्मच्या टॅबमध्ये टूलबारवरील OpenPath दाबा आणि पुन्हा प्रयत्न करा. ब्राउझरच्या स्वतःच्या पानांवर ही सुविधा उपलब्ध नाही.',
    injection: 'या पानावर OpenPath वापरता येत नाही. स्टोअर किंवा PDF ऐवजी वेब फॉर्म उघडा.',
    connection: 'पानाकडून प्रतिसाद मिळाला नाही. फॉर्म पुन्हा लोड करून OpenPath उघडा.',
    'invalid-data': 'हा फॉर्म सुरक्षितपणे तपासता आला नाही. वेबसाइटवर स्वतः तपासा.',
    moved: 'रकाना बदलला आहे. पुन्हा स्कॅन करा.', pause: 'थांबा', resume: 'पुढे वाचा', restart: 'पुन्हा वाचा',
  },
};

function cleanFieldTitle(label: string): string {
  return label.replace(/\s*\*+\s*$/, '').trim() || label;
}

function statusIcon(status: FieldStatus): string {
  switch (status) {
    case 'valid':
      return '✓';
    case 'missing':
      return '!';
    case 'invalid':
      return '✕';
    case 'unknown':
      return '?';
    default:
      return '?';
  }
}

export function App() {
  const [locale, setLocale] = useState<SupportedLocale>('en');
  const [view, setView] = useState<ViewMode>('guide');
  const [fieldFilter, setFieldFilter] = useState<FieldFilter>('all');
  const [fieldQuery, setFieldQuery] = useState('');
  const [glossaryQuery, setGlossaryQuery] = useState('');

  const [panelState, setPanelState] = useState<PanelState>('idle');
  const [snapshot, setSnapshot] = useState<OpenPathSnapshot | null>(null);
  const [currentFieldId, setCurrentFieldId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [hasHighlight, setHasHighlight] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(0.95);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const [checkpointSettings, setCheckpointSettings] = useState<CheckpointSettings>({
    optInEnabled: false,
    ttlHours: 24,
  });
  const [savedCheckpoint, setSavedCheckpoint] = useState<CheckpointRecord | null>(null);
  const [reconciliation, setReconciliation] = useState<ReconciledCheckpoint | null>(null);
  const [checkpointNotice, setCheckpointNotice] = useState<string | null>(null);

  const session = useRef<GuideSession | null>(null);
  const activeLocale = useRef(locale);
  activeLocale.current = locale;
  const snapshotRef = useRef<OpenPathSnapshot | null>(null);
  const speech = useRef<Speech | null>(null);
  const speechGeneration = useRef(0);
  const stopSpeech = useCallback(() => {
    speechGeneration.current++;
    speech.current?.stopSpeech();
  }, []);
  const speechAvailable = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  const t = UI_STRINGS[locale];

  const copy = GUIDE_COPY[locale];
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);

  const announce = useCallback((text: string) => {
    setAnnouncement(text);
  }, []);

  const clearStaleState = useCallback(
    (nextState: PanelState, message: string) => {
      stopSpeech();
      setIsSpeaking(false);
      setSnapshot(null);
      snapshotRef.current = null;
      setFieldQuery("");
      setGlossaryQuery("");
      setFieldFilter("all");
      setSpeechNotice(null);
      setCheckpointNotice(null);
      setCurrentFieldId(null);
      setHasHighlight(false);
      setSavedCheckpoint(null);
      setReconciliation(null);
      setErrorMsg(null);
      setPanelState(nextState);
      setView('guide');
      announce(message);
    },
    [announce, stopSpeech]
  );

  useEffect(() => () => {
    session.current?.close();
    stopSpeech();
  }, []);

  useEffect(() => {
    void loadLocalePreference().then(setLocale);
    void loadCheckpointSettings().then(setCheckpointSettings);
  }, []);

  useEffect(() => {
    if (!snapshot || !checkpointSettings.optInEnabled) {
      setSavedCheckpoint(null);
      setReconciliation(null);
      return;
    }
    let cancelled = false;
    void loadCheckpoint(snapshot.page.origin, snapshot.page.formFingerprint).then((record) => {
      if (cancelled) return;
      setSavedCheckpoint(record);
      setReconciliation(record ? reconcileCheckpointWithLiveScan(record, snapshot) : null);
    });
    return () => {
      cancelled = true;
    };
  }, [snapshot, checkpointSettings.optInEnabled]);

  const handleLocaleChange = (next: SupportedLocale) => {
    stopSpeech();
    setIsSpeaking(false);
    setSpeechNotice(null);
    setLocale(next);
    void saveLocalePreference(next);
    announce(`${UI_STRINGS[next].languageLabel}: ${next.toUpperCase()}`);
  };

  const handleScan = () => {
    if (panelState === 'loading') return;
    session.current?.close();
    clearStaleState('loading', t.scanning);
    const guide = new GuideSession({
      snapshot(next) {
        const previous = snapshotRef.current;
        snapshotRef.current = next;
        setSnapshot(next);
        setPanelState('ready');
        setErrorMsg(null);
        setCurrentFieldId(id => {
          if (id && next.fields.some(field => field.fieldId === id)) return id;
          return next.taskGraph.nextRequiredFieldId ?? next.fields[0]?.fieldId ?? null;
        });
        const counts = next.taskGraph.counts;
        const strings = UI_STRINGS[activeLocale.current];
        if (!previous || counts.completedRequired !== previous.taskGraph.counts.completedRequired ||
            counts.requiredFields !== previous.taskGraph.counts.requiredFields) {
          announce(counts.requiredFields ? strings.progressOfRequired(counts.completedRequired, counts.requiredFields)
            : next.fields.length ? strings.progressOptionalOnly(next.fields.length) : strings.noFieldsFound);
        }
      },
      error(reason) {
        clearStaleState(reason, '');
      },
      highlight(shown, failed) {
        setHasHighlight(shown);
        setErrorMsg(failed ? GUIDE_COPY[activeLocale.current].moved : null);
      },
    });
    session.current = guide;
    void guide.start();
  };

  const handleHighlight = (field: SafeFieldDescriptor) => session.current?.highlight(field.runtimeKey);
  const handleClearHighlight = () => session.current?.highlight();

  const handleReadAloud = useCallback(
    async (text: string) => {
      const generation = ++speechGeneration.current;
      const engine = await import('@openpath/core/speech').catch(() => null);
      if (generation !== speechGeneration.current) return;
      if (!engine) return setSpeechNotice(t.speechUnsupported);
      speech.current = engine;
      setSpeechNotice(null);
      setIsPaused(false);
      const res = engine.speakSafeText(text, locale, {
        rate: speechRate,
        onEnd: () => {
          setIsSpeaking(false);
          setIsPaused(false);
        },
      });
      if (!res.started) {
        setIsSpeaking(false);
        setSpeechNotice(res.reason || t.speechUnsupported);
        return;
      }
      setIsSpeaking(true);
      if (res.usedFallback && res.usedLang) {
        setSpeechNotice(`${t.speechFallbackNotice}: ${res.usedLang}`);
      }
    },
    [locale, speechRate, t.speechFallbackNotice, t.speechUnsupported]
  );

  const handleStopSpeech = useCallback(() => {
    stopSpeech();
    setIsSpeaking(false);
    setIsPaused(false);
    setSpeechNotice(null);
  }, []);

  const handleTogglePause = useCallback(() => {
    if (isPaused) {
      if (speech.current?.resumeSpeech()) setIsPaused(false);
    } else if (speech.current?.pauseSpeech()) {
      setIsPaused(true);
    }
  }, [isPaused]);

  const handleRestartSpeech = useCallback(() => {
    setIsPaused(false);
    const res = speech.current?.restartSpeech({
      rate: speechRate,
      onEnd: () => {
        setIsSpeaking(false);
        setIsPaused(false);
      },
    });
    if (res?.started) setIsSpeaking(true);
  }, [speechRate]);

  const handleToggleCheckpointOptIn = async (checked: boolean) => {
    const next: CheckpointSettings = { ...checkpointSettings, optInEnabled: checked };
    setCheckpointSettings(next);
    await saveCheckpointSettings(next);
    setCheckpointNotice(null);
    if (!checked && snapshot) {
      await deleteCheckpoint(snapshot.page.origin, snapshot.page.formFingerprint);
      setSavedCheckpoint(null);
      setReconciliation(null);
      setCheckpointNotice(t.checkpoint.deletedNotice);
    }
  };

  const handleSaveCheckpoint = async () => {
    if (!snapshot || !checkpointSettings.optInEnabled) return;
    const record = buildCheckpointFromSnapshot(snapshot, {
      ttlHours: checkpointSettings.ttlHours,
      existingCreatedAt: savedCheckpoint?.createdAt,
    });
    if (await saveCheckpoint(record)) {
      setSavedCheckpoint(record);
      setReconciliation(reconcileCheckpointWithLiveScan(record, snapshot));
      setCheckpointNotice(`${t.checkpoint.savedLabel}.`);
    }
  };

  const handleDeleteCheckpoint = async () => {
    if (!snapshot) return;
    await deleteCheckpoint(snapshot.page.origin, snapshot.page.formFingerprint);
    setSavedCheckpoint(null);
    setReconciliation(null);
    setCheckpointNotice(t.checkpoint.deletedNotice);
  };

  const fields = snapshot?.fields ?? [];
  const currentIndex = useMemo(() => {
    if (!fields.length) return -1;
    const found = fields.findIndex((f) => f.fieldId === currentFieldId);
    if (found >= 0) return found;
    return 0;
  }, [fields, currentFieldId]);

  const currentField = currentIndex >= 0 ? fields[currentIndex] ?? null : null;

  const allVisibleRequiredComplete =
    snapshot !== null && !snapshot.page.sessionExpiredDetected &&
    snapshot.taskGraph.counts.requiredFields > 0 &&
    snapshot.taskGraph.counts.completedRequired === snapshot.taskGraph.counts.requiredFields &&
    (snapshot.taskGraph.counts.invalidRequiredFields ?? 0) === 0 &&
    (snapshot.taskGraph.counts.unknownRequiredFields ?? 0) === 0 &&
    snapshot.taskGraph.counts.invalidFields === 0;

  useEffect(() => {
    if (allVisibleRequiredComplete && view === 'guide') {
      void session.current?.highlight();
      stopSpeech();
      setIsSpeaking(false);
    }
  }, [allVisibleRequiredComplete, view, stopSpeech]);

  const hasSkippedOrUnsupported =
    snapshot !== null &&
    (snapshot.privacy.excludedSensitiveCount > 0 ||
      snapshot.privacy.crossOriginFrameCount > 0 ||
      (snapshot.privacy.unsupportedWidgetCount ?? 0) > 0 ||
      (snapshot.privacy.shadowRootCount ?? 0) > 0 ||
      snapshot.page.authOrCaptchaDetected ||
      (snapshot.taskGraph.manualReviewSections?.length ?? 0) > 0);

  const activeAdapter = snapshot ? resolveSiteAdapter(snapshot.page.origin) : null;

  const filteredFields = useMemo(() => {
    if (view !== 'all-fields') return [];
    const q = fieldQuery.trim().toLowerCase();
    return fields.filter((f) => {
      if (fieldFilter !== 'all' && f.status !== fieldFilter) return false;
      if (!q) return true;
      return `${f.label} ${f.section} ${f.kind} ${f.statusReason}`.toLowerCase().includes(q);
    });
  }, [fields, fieldFilter, fieldQuery, view]);

  const relevantGlossary = useMemo(() => {
    if (!snapshot || view !== 'glossary') return [];
    const corpus = snapshot.fields
      .map((f) => `${f.label} ${f.section} ${f.evidence.map((e) => e.text).join(' ')}`)
      .join(' ');
    return matchGlossaryForText(corpus);
  }, [snapshot, view]);

  const searchedGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return GLOSSARY_ENTRIES;
    return GLOSSARY_ENTRIES.filter((entry) =>
      [entry.term.en, entry.term.hi, entry.term.mr, entry.plainDefinition[locale], ...entry.matchTerms]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [glossaryQuery, locale]);

  const progressPct = snapshot
    ? snapshot.taskGraph.counts.requiredFields > 0
      ? Math.round(
          (snapshot.taskGraph.counts.completedRequired / snapshot.taskGraph.counts.requiredFields) *
            100
        )
      : 0
    : 0;

  const goBack = () => {
    if (currentIndex > 0) {
      handleStopSpeech();
      const target = fields[currentIndex - 1]!;
      void handleClearHighlight();
      setCurrentFieldId(target.fieldId);
      announce(cleanFieldTitle(target.label));
    }
  };

  const goNext = () => {
    if (currentIndex >= 0 && currentIndex < fields.length - 1) {
      handleStopSpeech();
      const target = fields[currentIndex + 1]!;
      void handleClearHighlight();
      setCurrentFieldId(target.fieldId);
      announce(cleanFieldTitle(target.label));
    }
  };

  const renderHeader = () => (
    <header className="topbar">
      <div className="brand">
        <img width="30" height="30" src="/icon/48.png" alt="" />
        <h1 className="brand-name">{t.appName}</h1>
      </div>
      <div className="topbar-controls">
        <label htmlFor="openpath-locale" className="sr-only">
          {t.languageLabel}
        </label>
        <select
          id="openpath-locale"
          className="lang-mini"
          value={locale}
          aria-label={t.languageLabel}
          onChange={(e) => handleLocaleChange(e.target.value as SupportedLocale)}
        >
          <option value="en">EN</option>
          <option value="hi">हिन्दी</option>
          <option value="mr">मराठी</option>
        </select>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => setView(view === 'guide' ? 'menu' : 'guide')}
        >
          {view === 'guide' ? t.moreButton : t.backToGuide}
        </button>
      </div>
    </header>
  );

  const renderStatusBanners = () => (
    <>
      {speechNotice && (
        <div className="banner banner-ok" role="status">
          {speechNotice}
        </div>
      )}
      {errorMsg && (
        <div className="banner banner-error" role="alert">
          {errorMsg}
        </div>
      )}
      {panelState === 'stale-tab' && (
        <div className="banner banner-warn" role="status">
          <strong>{t.staleTabTitle}</strong>
          {t.staleTabBody}
        </div>
      )}
      {panelState === 'permission-needed' && (
        <div className="banner banner-warn" role="alert">
          <strong>{copy.accessTitle}</strong>
          {copy.access}
        </div>
      )}
      {panelState === 'unsupported-page' && (
        <div className="banner banner-warn" role="status">
          {t.unsupportedPageNotice}
        </div>
      )}
      {(panelState === 'injection' || panelState === 'connection' || panelState === 'invalid-data') && (
        <div className="banner banner-warn" role="status">
          {copy[panelState]}
        </div>
      )}
      {snapshot?.page.sessionExpiredDetected && (
        <div className="banner banner-error" role="alert">
          <strong>{t.sessionExpiredTitle}</strong>
          {t.sessionExpiredBody}
        </div>
      )}
      {snapshot?.page.authOrCaptchaDetected && (
        <div className="banner banner-warn" role="status">
          {t.authCaptchaWarning}
        </div>
      )}
      {snapshot?.page.hasCrossOriginFrames && (
        <div className="banner banner-warn" role="status">
          {t.crossOriginWarning}
        </div>
      )}
      {(snapshot?.privacy.untrustedInstructionWarnings ?? 0) > 0 && (
        <div className="banner banner-warn" role="alert">
          {t.untrustedTextWarning}
        </div>
      )}
    </>
  );

  const renderSecondaryView = () => {
    if (view === 'menu') {
      return (
        <section className="sub-list" aria-label={t.moreButton}>
          <h2 className="menu-title">{t.moreButton}</h2>
          <div className="menu-list">
            <button type="button" className="menu-item" onClick={() => setView('all-fields')}>
              <span>{t.menu.allFields}</span>
              <span aria-hidden="true">›</span>
            </button>
            <button type="button" className="menu-item" onClick={() => setView('glossary')}>
              <span>{t.menu.glossary}</span>
              <span aria-hidden="true">›</span>
            </button>
            <button type="button" className="menu-item" onClick={() => setView('checkpoints')}>
              <span>{t.menu.checkpoints}</span>
              <span aria-hidden="true">›</span>
            </button>
            <button type="button" className="menu-item" onClick={() => setView('privacy')}>
              <span>{t.menu.privacy}</span>
              <span aria-hidden="true">›</span>
            </button>
            <button type="button" className="menu-item" onClick={() => setView('language')}>
              <span>{t.menu.language}</span>
              <span aria-hidden="true">›</span>
            </button>
          </div>
          {snapshot && (
            <button type="button" className="btn-secondary" onClick={() => void handleScan()}>
              {t.rescanPage}
            </button>
          )}
        </section>
      );
    }

    if (view === 'all-fields') {
      return (
        <section className="sub-list" aria-label={t.menu.allFields}>
          <div className="menu-header">
            <h2 className="menu-title">{t.menu.allFields}</h2>
            <button type="button" className="btn-ghost" onClick={() => setView('menu')}>
              {t.moreButton}
            </button>
          </div>
          {!snapshot ? (
            <div className="sub-card">
              <p>{t.noFieldsFound}</p>
            </div>
          ) : (
            <>
              <input
                type="search"
                className="search-input"
                value={fieldQuery}
                onChange={(e) => setFieldQuery(e.target.value)}
                placeholder={t.fieldSearchPlaceholder}
                aria-label={t.fieldSearchPlaceholder}
              />
              <div className="filter-row" role="group" aria-label={t.menu.allFields}>
                {(['all', 'missing', 'invalid', 'unknown'] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    className="filter-chip"
                    aria-pressed={fieldFilter === filter}
                    onClick={() => setFieldFilter(filter)}
                  >
                    {filter === 'all' ? t.fieldFilterAll : t.statusLabels[filter]}
                  </button>
                ))}
              </div>
              {filteredFields.length === 0 ? (
                <div className="sub-card">
                  <p>{t.noFieldsFound}</p>
                </div>
              ) : (
                filteredFields.map((field) => {
                  const guidance = buildLocalizedGuidance(field, locale, snapshot.page.origin);
                  return (
                    <article key={field.fieldId} className="sub-card">
                      <div className="row-between">
                        <h3>{cleanFieldTitle(field.label)}</h3>
                        <span className={`status-pill status-${field.status}`}>
                          <span aria-hidden="true">{statusIcon(field.status)}</span>
                          {t.statusLabels[field.status]}
                        </span>
                      </div>
                      <p>{guidance.sentence}</p>
                      <div className="row-between">
                        <span className="rule-tag">{guidance.sourceTag}</span>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => {
                            setCurrentFieldId(field.fieldId);
                            void handleHighlight(field);
                          }}
                        >
                          {t.showMeWhere}
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </>
          )}
        </section>
      );
    }

    if (view === 'glossary') {
      return (
        <section className="sub-list" aria-label={t.menu.glossary}>
          <div className="menu-header">
            <h2 className="menu-title">{t.menu.glossary}</h2>
            <button type="button" className="btn-ghost" onClick={() => setView('menu')}>
              {t.moreButton}
            </button>
          </div>
          <input
            type="search"
            className="search-input"
            value={glossaryQuery}
            onChange={(e) => setGlossaryQuery(e.target.value)}
            placeholder={t.glossarySearchPlaceholder}
            aria-label={t.glossarySearchPlaceholder}
          />
          {!glossaryQuery.trim() && relevantGlossary.length > 0 && (
            <div className="banner banner-ok">
              {relevantGlossary.map((g) => g.term[locale]).join(' · ')}
            </div>
          )}
          {searchedGlossary.length === 0 ? (
            <div className="sub-card">
              <p>{t.glossaryEmpty}</p>
            </div>
          ) : (
            searchedGlossary.map((entry) => (
              <article key={entry.id} className="sub-card">
                <h3>{entry.term[locale]}</h3>
                <p>{entry.plainDefinition[locale]}</p>
                {speechAvailable && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() =>
                      handleReadAloud(`${entry.term[locale]}. ${entry.plainDefinition[locale]}`)
                    }
                  >
                    {t.readAloud}
                  </button>
                )}
              </article>
            ))
          )}
        </section>
      );
    }

    if (view === 'checkpoints') {
      return (
        <section className="sub-list" aria-label={t.menu.checkpoints}>
          <div className="menu-header">
            <h2 className="menu-title">{t.checkpoint.heading}</h2>
            <button type="button" className="btn-ghost" onClick={() => setView('menu')}>
              {t.moreButton}
            </button>
          </div>
          <article className="sub-card">
            <p>{t.checkpoint.description}</p>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={checkpointSettings.optInEnabled}
                onChange={(e) => void handleToggleCheckpointOptIn(e.target.checked)}
              />
              <span>{t.checkpoint.optInToggle}</span>
            </label>
            <p>{t.checkpoint.resumeNote}</p>
            {checkpointSettings.optInEnabled && snapshot && (
              <div className="row-between">
                <button type="button" className="btn-secondary btn-sm" onClick={() => void handleSaveCheckpoint()}>
                  {t.checkpoint.saveButton}
                </button>
                {savedCheckpoint && (
                  <button type="button" className="btn-danger" onClick={() => void handleDeleteCheckpoint()}>
                    {t.checkpoint.deleteButton}
                  </button>
                )}
              </div>
            )}
            {checkpointNotice && (
              <div className="banner banner-ok" style={{ marginTop: 8 }}>
                {checkpointNotice}
              </div>
            )}
            {savedCheckpoint ? (
              <p style={{ marginTop: 8 }}>
                {t.checkpoint.savedLabel}: {savedCheckpoint.completedFieldIds.length} ·{' '}
                {t.checkpoint.expiresLabel}: {new Date(savedCheckpoint.expiresAt).toLocaleString()}
                {reconciliation && reconciliation.fingerprintMatched && !reconciliation.expired
                  ? ` (${reconciliation.matchedStillValidIds.length} still done)`
                  : ''}
              </p>
            ) : (
              <p style={{ marginTop: 8 }}>{t.checkpoint.noneSaved}</p>
            )}
          </article>
        </section>
      );
    }

    if (view === 'language') {
      return (
        <section className="sub-list" aria-label={t.menu.language}>
          <div className="menu-header">
            <h2 className="menu-title">{t.menu.language}</h2>
            <button type="button" className="btn-ghost" onClick={() => setView('menu')}>
              {t.moreButton}
            </button>
          </div>
          <article className="sub-card">
            <p>{t.languageNote}</p>
            <div className="filter-row">
              {(
                [
                  ['en', 'English'],
                  ['hi', 'हिन्दी (Hindi)'],
                  ['mr', 'मराठी (Marathi)'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  className="filter-chip"
                  aria-pressed={locale === code}
                  onClick={() => handleLocaleChange(code)}
                >
                  {label}
                </button>
              ))}
            </div>
            {speechAvailable && (
              <div style={{ marginTop: 12 }}>
                <h3>{t.readAloud}</h3>
                <div className="filter-row">
                  {([0.8, 0.95, 1.25] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      className="filter-chip"
                      aria-pressed={speechRate === rate}
                      onClick={() => setSpeechRate(rate)}
                    >
                      {rate === 0.8 ? '0.8×' : rate === 0.95 ? '1×' : '1.25×'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </article>
        </section>
      );
    }

    // Privacy & details view
    return (
      <section className="sub-list" aria-label={t.privacyDetailsTitle}>
        <div className="menu-header">
          <h2 className="menu-title">{t.privacyDetailsTitle}</h2>
          <button type="button" className="btn-ghost" onClick={() => setView('menu')}>
            {t.moreButton}
          </button>
        </div>
        <article className="sub-card">
          <h3>{t.safetyListTitle}</h3>
          <ul className="plain-list">
            {t.safetyGuarantees.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        {snapshot && (
          <article className="sub-card">
            <h3>{t.privacyBadge}</h3>
            <ul className="plain-list">
              <li>{t.counts.completed}: {snapshot.taskGraph.counts.completedRequired}/{snapshot.taskGraph.counts.requiredFields}</li>
              <li>{t.counts.blocking}: {snapshot.taskGraph.counts.blockingFields}</li>
              <li>{t.counts.optional}: {snapshot.taskGraph.counts.optionalFields}</li>
              <li>{t.counts.excludedSensitive}: {snapshot.privacy.excludedSensitiveCount}</li>
              <li>Hidden excluded: {snapshot.privacy.excludedHiddenCount}</li>
              <li>Disabled excluded: {snapshot.privacy.excludedDisabledCount}</li>
              <li>Cross-origin frames (unsupported): {snapshot.privacy.crossOriginFrameCount}</li>
              <li>Custom widgets (unsupported): {snapshot.privacy.unsupportedWidgetCount ?? 0}</li>
              <li>Shadow roots detected: {snapshot.privacy.shadowRootCount ?? 0}</li>
              <li>Personal patterns hidden: {snapshot.privacy.redactedPatternCount ?? 0}</li>
            </ul>
            <p style={{ marginTop: 8 }}>{t.privacyFooterNote}</p>
          </article>
        )}
      </section>
    );
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-panel">
        {t.skipToContent}
      </a>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {renderHeader()}

      <main id="main-panel" className="main-area" tabIndex={-1}>
        {renderStatusBanners()}

        {view !== 'guide' ? (
          renderSecondaryView()
        ) : !snapshot ? (
          <section className="start-card">
            <svg className="guide-symbol" viewBox="0 0 108 68" fill="none" aria-hidden="true">
              <rect x="17" y="4" width="74" height="60" rx="10" fill="white" stroke="currentColor" strokeWidth="2.5" />
              <path d="M32 18h26M32 50h44" stroke="#90b8b4" strokeWidth="4" strokeLinecap="round"/>
              <rect x="26" y="26" width="56" height="15" rx="4" fill="#dff6f0" stroke="currentColor" strokeWidth="2"/>
              <path d="M67 32l7 26 5-9 10-4z" fill="#ffca61" stroke="#123f44" strokeWidth="2.3" strokeLinejoin="round"/>
            </svg>
            <h2>{copy.title}</h2>
            <p className="start-sentence">{copy.body}</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handleScan()}
              disabled={panelState === 'loading'}
            >
              {panelState === 'loading' ? t.scanning : t.startGuiding}
            </button>
            <span className="start-privacy">{t.privacyBadge} · {t.allDoneNote}</span>
          </section>
        ) : (
          <>
            {fields.length > 0 && <div className="progress-wrap">
              <div className="progress-row">
                <span>
                  {snapshot.taskGraph.counts.requiredFields > 0
                    ? t.progressOfRequired(
                        snapshot.taskGraph.counts.completedRequired,
                        snapshot.taskGraph.counts.requiredFields
                      )
                    : t.progressOptionalOnly(snapshot.taskGraph.counts.optionalFields)}
                </span>
                <button type="button" className="btn-ghost" onClick={() => void handleScan()}>
                  {t.rescanPage}
                </button>
              </div>
              {snapshot.taskGraph.counts.requiredFields > 0 && (
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={t.progressOfRequired(
                    snapshot.taskGraph.counts.completedRequired,
                    snapshot.taskGraph.counts.requiredFields
                  )}
                >
                  <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
              )}
            </div>}

            {activeAdapter && (
              <div className="banner banner-ok" role="note">
                {activeAdapter.referenceNotice[locale]}
              </div>
            )}

            {allVisibleRequiredComplete ? (
              <section className="done-card" aria-label={hasSkippedOrUnsupported ? t.partialDoneTitle : t.allDoneTitle}>
                <span className="done-circle" aria-hidden="true">
                  {hasSkippedOrUnsupported ? '!' : '✓'}
                </span>
                <h2>{hasSkippedOrUnsupported ? t.partialDoneTitle : t.allDoneTitle}</h2>
                <p>{hasSkippedOrUnsupported ? t.partialDoneBody : t.allDoneBody}</p>
                <p style={{ fontSize: 12 }}>{t.allDoneNote}</p>
                {(snapshot.taskGraph.manualReviewSections?.length ?? 0) > 0 && (
                  <p style={{ fontSize: 12 }}>
                    <strong>{t.manualReviewLabel}:</strong>{' '}
                    {snapshot.taskGraph.manualReviewSections.join(', ')}
                  </p>
                )}
                <div className="done-actions">
                  <button type="button" className="btn-primary" onClick={() => setView('all-fields')}>
                    {t.reviewAllFields}
                  </button>

                </div>
              </section>
            ) : !currentField ? (
              <section className="start-card">
                <p className="start-sentence">{t.noFieldsFound}</p>
                <button type="button" className="btn-primary" onClick={() => void handleScan()}>
                  {t.rescanPage}
                </button>
              </section>
            ) : (() => {
              const guidance = buildLocalizedGuidance(currentField, locale, snapshot.page.origin);
              const stepTerms = matchGlossaryForText(
                `${currentField.label} ${currentField.evidence.map((e) => e.text).join(' ')}`
              );
              return (
                <article className="step-hero" aria-label={cleanFieldTitle(currentField.label)}>
                  <div className="step-meta-row">
                    <span className="step-index-label">
                      {t.stepCounter(currentIndex + 1, fields.length)}
                    </span>
                    <span className={`status-pill status-${currentField.status}`}>
                      <span aria-hidden="true">{statusIcon(currentField.status)}</span>
                      {t.statusLabels[currentField.status]}
                    </span>
                  </div>

                  {currentField.section && currentField.section !== 'Form fields' && currentField.section !== currentField.label &&
                    <p className="section-name">{currentField.section}</p>}
                  <h2 className="field-heading">{cleanFieldTitle(currentField.label)}</h2>
                  <p id="field-instruction" className="field-sentence">{guidance.sentence}</p>

                  {guidance.exampleNote && (
                    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
                      {guidance.exampleNote}
                    </p>
                  )}

                  {guidance.localizedCaution && (
                    <p className="caution-line">{guidance.localizedCaution}</p>
                  )}

                  {stepTerms.length > 0 && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ alignSelf: 'flex-start', paddingLeft: 0, fontSize: 12.5, color: 'var(--primary)' }}
                      onClick={() => {
                        setGlossaryQuery(stepTerms[0]!.term[locale]);
                        setView('glossary');
                      }}
                    >
                      ? {stepTerms[0]!.term[locale]}
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void handleHighlight(currentField)}
                    aria-describedby="field-instruction"
                  >
                    {t.showMeWhere}
                  </button>

                  <div className="nav-row">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={goBack}
                      disabled={currentIndex <= 0}
                    >
                      ← {t.backStep}
                    </button>

                    {isSpeaking ? (
                      <div className="topbar-controls">
                        <button type="button" className="btn-ghost" onClick={handleTogglePause}>
                          {isPaused ? copy.resume : copy.pause}
                        </button>
                        <button type="button" className="btn-ghost" onClick={handleRestartSpeech} aria-label={copy.restart} title={copy.restart}>
                          ↺
                        </button>
                        <button type="button" className="btn-ghost" onClick={handleStopSpeech}>
                          {t.stopSpeech}
                        </button>
                      </div>
                    ) : speechAvailable ? (
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() =>
                          handleReadAloud(
                            `${cleanFieldTitle(currentField.label)}. ${guidance.sentence}`
                          )
                        }
                      >
                        {t.readAloud}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={currentIndex >= fields.length - 1 ? () => setView('all-fields') : goNext}
                    >
                      {currentIndex >= fields.length - 1 ? t.reviewAllFields : t.nextStep + ' →'}
                    </button>
                  </div>

                  {hasHighlight && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ alignSelf: 'center', fontSize: 12 }}
                      onClick={() => void handleClearHighlight()}
                    >
                      {t.clearHighlight}
                    </button>
                  )}
                </article>
              );
            })()}

            {(snapshot.privacy.excludedSensitiveCount > 0 ||
              (snapshot.privacy.unsupportedWidgetCount ?? 0) > 0) && (
              <div className="quiet-notes">
                {snapshot.privacy.excludedSensitiveCount > 0 && (
                  <p>{t.skippedQuietNote(snapshot.privacy.excludedSensitiveCount)}</p>
                )}
                {(snapshot.privacy.unsupportedWidgetCount ?? 0) > 0 && (
                  <p>{t.unsupportedQuietNote(snapshot.privacy.unsupportedWidgetCount ?? 0)}</p>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
