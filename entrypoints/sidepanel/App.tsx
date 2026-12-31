import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  buildCheckpointFromSnapshot,
  reconcileCheckpointWithLiveScan,
  type ReconciledCheckpoint,
} from '@openpath/core/checkpoint';
import { GLOSSARY_ENTRIES, UI_STRINGS, matchGlossaryForText } from '@openpath/core/i18n';
import { OPENPATH_MESSAGE_NAMESPACE, validateContentEvent } from '@openpath/core/messages';
import {
  validateOpenPathSnapshot,
  type CheckpointRecord,
  type CheckpointSettings,
  type FieldStatus,
  type OpenPathSnapshot,
  type SafeFieldDescriptor,
  type SupportedLocale,
} from '@openpath/core/schema';
import { isSpeechSupported, speakSafeText, stopSpeech } from '@openpath/core/speech';
import {
  deleteCheckpoint,
  loadCheckpoint,
  loadCheckpointSettings,
  loadLocalePreference,
  saveCheckpoint,
  saveCheckpointSettings,
  saveLocalePreference,
} from '@openpath/extension/storage';

type PanelTab = 'steps' | 'fields' | 'glossary' | 'privacy';
type FieldFilter = 'all' | 'missing' | 'invalid' | 'unknown';
type PanelState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'stale-tab'
  | 'permission-needed'
  | 'unsupported-page'
  | 'worker-restarted'
  | 'error';

const TAB_ORDER: readonly PanelTab[] = ['steps', 'fields', 'glossary', 'privacy'];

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
  const [activeTab, setActiveTab] = useState<PanelTab>('steps');
  const [fieldFilter, setFieldFilter] = useState<FieldFilter>('all');
  const [fieldQuery, setFieldQuery] = useState('');
  const [glossaryQuery, setGlossaryQuery] = useState('');

  const [panelState, setPanelState] = useState<PanelState>('idle');
  const [snapshot, setSnapshot] = useState<OpenPathSnapshot | null>(null);
  const [boundTabId, setBoundTabId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [hasHighlight, setHasHighlight] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const [checkpointSettings, setCheckpointSettings] = useState<CheckpointSettings>({
    optInEnabled: false,
    ttlHours: 24,
  });
  const [savedCheckpoint, setSavedCheckpoint] = useState<CheckpointRecord | null>(null);
  const [reconciliation, setReconciliation] = useState<ReconciledCheckpoint | null>(null);
  const [checkpointNotice, setCheckpointNotice] = useState<string | null>(null);

  const tabRefs = useRef<Partial<Record<PanelTab, HTMLButtonElement | null>>>({});
  const boundTabIdRef = useRef<number | null>(null);
  const snapshotRef = useRef<OpenPathSnapshot | null>(null);
  boundTabIdRef.current = boundTabId;
  snapshotRef.current = snapshot;

  const speechAvailable = isSpeechSupported();
  const t = UI_STRINGS[locale];

  const announce = useCallback((text: string) => {
    setAnnouncement('');
    requestAnimationFrame(() => setAnnouncement(text));
  }, []);

  const clearStaleState = useCallback(
    (nextState: PanelState, message: string) => {
      stopSpeech();
      setIsSpeaking(false);
      setSnapshot(null);
      setBoundTabId(null);
      setHasHighlight(false);
      setSavedCheckpoint(null);
      setReconciliation(null);
      setErrorMsg(null);
      setPanelState(nextState);
      announce(message);
    },
    [announce]
  );

  // Stop any speech on unmount.
  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  // Load local preferences on mount (strictly local storage, zero network).
  useEffect(() => {
    void loadLocalePreference().then(setLocale);
    void loadCheckpointSettings().then(setCheckpointSettings);
  }, []);

  // Keep snapshot synced ONLY with the bound active tab & documentToken; clear on tab switch/navigation.
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    const listener = (message: unknown) => {
      const event = validateContentEvent(message);
      if (!event) return;

      if (event.type === 'ACTIVE_TAB_CHANGED') {
        if (event.reason === 'worker-restarted') {
          if (snapshotRef.current) {
            clearStaleState('worker-restarted', UI_STRINGS[locale].workerRestartedTitle);
          }
          return;
        }
        // Only clear if we currently hold a snapshot (prevents noisy alerts on idle).
        if (snapshotRef.current) {
          clearStaleState('stale-tab', UI_STRINGS[locale].staleTabTitle);
        }
        return;
      }

      if (event.type === 'SNAPSHOT_UPDATED') {
        const currentTab = boundTabIdRef.current;
        const currentSnap = snapshotRef.current;

        // Reject updates from a different tab when a snapshot is already bound.
        if (currentTab !== null && event.tabId !== undefined && event.tabId !== currentTab) {
          return;
        }
        // Reject delayed debounced updates from an old document token on the same tab.
        if (
          currentSnap?.page.documentToken &&
          event.documentToken &&
          currentSnap.page.documentToken !== event.documentToken
        ) {
          return;
        }
        // Reject cross-origin updates while a snapshot is active (require explicit rescan).
        if (currentSnap && currentSnap.page.origin !== event.snapshot.page.origin) {
          clearStaleState('stale-tab', UI_STRINGS[locale].staleTabTitle);
          return;
        }

        setSnapshot(event.snapshot);
        if (event.tabId !== undefined) {
          setBoundTabId(event.tabId);
        }
        setPanelState('ready');
        setErrorMsg(null);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => {
      chrome.runtime.onMessage.removeListener(listener);
    };
  }, [clearStaleState, locale]);

  // Whenever snapshot changes, check opted-in checkpoint and reconcile against LIVE scan.
  useEffect(() => {
    if (!snapshot) {
      setSavedCheckpoint(null);
      setReconciliation(null);
      return;
    }
    let cancelled = false;
    void loadCheckpoint(snapshot.page.origin, snapshot.page.formFingerprint).then((record) => {
      if (cancelled) return;
      setSavedCheckpoint(record);
      if (record) {
        setReconciliation(reconcileCheckpointWithLiveScan(record, snapshot));
      } else {
        setReconciliation(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [snapshot]);

  const handleLocaleChange = (next: SupportedLocale) => {
    stopSpeech();
    setIsSpeaking(false);
    setSpeechNotice(null);
    setLocale(next);
    void saveLocalePreference(next);
    announce(`${UI_STRINGS[next].languageLabel}: ${next.toUpperCase()}`);
  };

  const handleReadAloud = useCallback(
    (text: string) => {
      setSpeechNotice(null);
      const res = speakSafeText(text, locale);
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
    [locale, t.speechFallbackNotice, t.speechUnsupported]
  );

  const handleStopSpeech = useCallback(() => {
    stopSpeech();
    setIsSpeaking(false);
    setSpeechNotice(null);
  }, []);

  const handleScan = useCallback(async () => {
    stopSpeech();
    setIsSpeaking(false);
    setPanelState('loading');
    setErrorMsg(null);
    setCheckpointNotice(null);
    try {
      const response = (await chrome.runtime.sendMessage({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'REQUEST_SCAN',
      })) as
        | {
            ok?: boolean;
            errorCode?: string;
            error?: string;
            tabId?: number;
            snapshot?: unknown;
          }
        | undefined;

      if (!response?.ok) {
        setSnapshot(null);
        setBoundTabId(null);
        setHasHighlight(false);
        if (response?.errorCode === 'permission-needed') {
          setPanelState('permission-needed');
          announce(t.permissionNeededTitle);
        } else if (response?.errorCode === 'unsupported-page') {
          setPanelState('unsupported-page');
          announce(t.unsupportedPageNotice);
        } else {
          setPanelState('error');
          setErrorMsg(response?.error || 'Scan could not complete on this tab.');
          announce(response?.error || 'Scan failed');
        }
        return;
      }

      const validated = validateOpenPathSnapshot(response.snapshot);
      if (!validated) {
        setPanelState('error');
        setErrorMsg('Received snapshot failed OpenPath schema validation.');
        announce('Snapshot rejected due to schema check');
        return;
      }

      setSnapshot(validated);
      setBoundTabId(typeof response.tabId === 'number' ? response.tabId : null);
      setPanelState('ready');
      announce(
        `${validated.taskGraph.counts.completedRequired} of ${validated.taskGraph.counts.requiredFields} required fields complete, ${validated.taskGraph.counts.blockingFields} blocking.`
      );
    } catch {
      setPanelState('worker-restarted');
      setErrorMsg(null);
      announce(t.workerRestartedTitle);
    }
  }, [announce, t.permissionNeededTitle, t.unsupportedPageNotice, t.workerRestartedTitle]);

  const handleHighlight = useCallback(
    async (field: SafeFieldDescriptor) => {
      if (!snapshot) return;
      try {
        const res = (await chrome.runtime.sendMessage({
          namespace: OPENPATH_MESSAGE_NAMESPACE,
          type: 'REQUEST_HIGHLIGHT',
          runtimeKey: field.runtimeKey,
          expectedOrigin: snapshot.page.origin,
          expectedTabId: boundTabId ?? undefined,
          expectedDocumentToken: snapshot.page.documentToken,
        })) as { ok?: boolean; errorCode?: string; error?: string } | undefined;
        if (res?.ok) {
          setHasHighlight(true);
          announce(`Focused: ${field.label}`);
        } else if (res?.errorCode === 'tab-changed' || res?.errorCode === 'origin-mismatch') {
          clearStaleState('stale-tab', t.staleTabTitle);
        } else {
          setErrorMsg(res?.error || 'Field moved or is no longer visible. Rescan the page.');
        }
      } catch {
        setErrorMsg('Unable to highlight this field. Rescan the page.');
      }
    },
    [announce, boundTabId, clearStaleState, snapshot, t.staleTabTitle]
  );

  const handleClearHighlight = useCallback(async () => {
    try {
      await chrome.runtime.sendMessage({
        namespace: OPENPATH_MESSAGE_NAMESPACE,
        type: 'REQUEST_CLEAR_HIGHLIGHT',
        expectedOrigin: snapshot?.page.origin,
        expectedTabId: boundTabId ?? undefined,
      });
      setHasHighlight(false);
      announce('Highlight cleared');
    } catch {
      // ignore benign close errors
    }
  }, [announce, boundTabId, snapshot]);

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
      announce(t.checkpoint.deletedNotice);
    }
  };

  const handleSaveCheckpoint = async () => {
    if (!snapshot || !checkpointSettings.optInEnabled) return;
    const record = buildCheckpointFromSnapshot(snapshot, {
      ttlHours: checkpointSettings.ttlHours,
      existingCreatedAt: savedCheckpoint?.createdAt,
    });
    const saved = await saveCheckpoint(record);
    if (saved) {
      setSavedCheckpoint(record);
      setReconciliation(reconcileCheckpointWithLiveScan(record, snapshot));
      setCheckpointNotice(
        `${t.checkpoint.savedLabel}: ${record.completedFieldIds.length} field IDs (no values).`
      );
      announce(t.checkpoint.savedLabel);
    }
  };

  const handleDeleteCheckpoint = async () => {
    if (!snapshot) return;
    await deleteCheckpoint(snapshot.page.origin, snapshot.page.formFingerprint);
    setSavedCheckpoint(null);
    setReconciliation(null);
    setCheckpointNotice(t.checkpoint.deletedNotice);
    announce(t.checkpoint.deletedNotice);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: PanelTab) => {
    const idx = TAB_ORDER.indexOf(current);
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % TAB_ORDER.length;
    if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    if (event.key === 'Home') nextIdx = 0;
    if (event.key === 'End') nextIdx = TAB_ORDER.length - 1;
    if (nextIdx >= 0) {
      event.preventDefault();
      const targetTab = TAB_ORDER[nextIdx]!;
      setActiveTab(targetTab);
      tabRefs.current[targetTab]?.focus();
    }
  };

  const fieldsById = useMemo(() => {
    const map = new Map<string, SafeFieldDescriptor>();
    snapshot?.fields.forEach((f) => map.set(f.fieldId, f));
    return map;
  }, [snapshot]);

  const nextRequiredField = snapshot?.taskGraph.nextRequiredFieldId
    ? fieldsById.get(snapshot.taskGraph.nextRequiredFieldId) ?? null
    : null;

  const filteredFields = useMemo(() => {
    if (!snapshot) return [];
    const q = fieldQuery.trim().toLowerCase();
    return snapshot.fields.filter((f) => {
      if (fieldFilter !== 'all' && f.status !== fieldFilter) return false;
      if (!q) return true;
      const hay = `${f.label} ${f.section} ${f.kind} ${f.statusReason}`.toLowerCase();
      return hay.includes(q);
    });
  }, [snapshot, fieldFilter, fieldQuery]);

  const relevantGlossary = useMemo(() => {
    if (!snapshot) return [];
    const corpus = snapshot.fields
      .map((f) => `${f.label} ${f.section} ${f.evidence.map((e) => e.text).join(' ')}`)
      .join(' ');
    return matchGlossaryForText(corpus);
  }, [snapshot]);

  const searchedGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return GLOSSARY_ENTRIES;
    return GLOSSARY_ENTRIES.filter((entry) => {
      const hay = [
        entry.term.en,
        entry.term.hi,
        entry.term.mr,
        entry.plainDefinition[locale],
        ...entry.matchTerms,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [glossaryQuery, locale]);

  const blockingCount =
    snapshot?.taskGraph.counts.blockingFields ??
    (snapshot ? snapshot.taskGraph.counts.missingRequired + snapshot.taskGraph.counts.invalidFields : 0);

  const progressPct = snapshot
    ? snapshot.taskGraph.counts.requiredFields > 0
      ? Math.round(
          (snapshot.taskGraph.counts.completedRequired / snapshot.taskGraph.counts.requiredFields) *
            100
        )
      : 0
    : 0;

  const renderFieldRow = (field: SafeFieldDescriptor) => {
    const primaryEvidence = field.evidence.find(
      (e) =>
        e.source === 'aria-errormessage' ||
        e.source === 'aria-describedby' ||
        e.source === 'inline-hint' ||
        e.source === 'constraint'
    );
    const speakPayload = `${field.label}. ${t.statusLabels[field.status]}. ${field.statusReason}.${
      primaryEvidence ? ` ${primaryEvidence.text}` : ''
    }`;

    return (
      <div key={field.fieldId} className="field-row">
        <div className="field-top">
          <div className="field-name">
            {field.label}
            {field.constraints.required && !field.label.trim().endsWith('*') && (
              <span aria-label="required" style={{ color: 'var(--invalid-fg)' }}>
                {' '}
                *
              </span>
            )}
          </div>
          <span className={`status-badge status-${field.status}`}>
            <span aria-hidden="true">{statusIcon(field.status)}</span>
            {t.statusLabels[field.status]}
          </span>
        </div>

        <div className="field-reason">
          {field.statusReason} · <span>{field.kind}</span>
          {field.repeatIndex !== undefined ? ` · ${t.repeatedGroupLabel} #${field.repeatIndex}` : ''}
        </div>

        {primaryEvidence && (
          <div className="evidence-box">
            <strong>{t.evidenceLabel}:</strong> {primaryEvidence.text}
          </div>
        )}

        {field.dependsOn.length > 0 && (
          <div className="field-reason">
            <strong>{t.dependsOnLabel}:</strong>{' '}
            {field.dependsOn
              .map((depId) => fieldsById.get(depId)?.label ?? depId)
              .join(', ')}
          </div>
        )}

        {field.uncertaintyNotes.length > 0 && (
          <ul className="uncertainty-list" aria-label={t.uncertaintyLabel}>
            {field.uncertaintyNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        )}

        <div className="field-actions">
          <span
            className={`rule-pill ${
              field.ruleSource === 'site-provided' ? 'rule-site' : 'rule-inferred'
            }`}
          >
            {field.ruleSource === 'site-provided'
              ? t.ruleSource.siteProvided
              : t.ruleSource.inferred}
          </span>
          <div className="btn-group">
            {speechAvailable && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleReadAloud(speakPayload)}
              >
                {t.readAloud}
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleHighlight(field)}
            >
              {t.focusField}
            </button>
          </div>
        </div>
      </div>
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

      <header className="app-header">
        <div className="brand-row">
          <div className="brand-title">
            <span className="brand-mark" aria-hidden="true">
              OP
            </span>
            <div>
              <h1>{t.appName}</h1>
              <p className="brand-tagline">{t.tagline}</p>
            </div>
          </div>
        </div>

        <div className="badge-row">
          <div className="privacy-pill">
            <span aria-hidden="true">●</span>
            <span>{t.privacyBadge}</span>
          </div>
          {isSpeaking && (
            <button type="button" className="btn btn-danger btn-sm" onClick={handleStopSpeech}>
              {t.stopSpeech}
            </button>
          )}
        </div>

        <div className="locale-row">
          <label htmlFor="openpath-locale">{t.languageLabel}:</label>
          <select
            id="openpath-locale"
            className="locale-select"
            value={locale}
            onChange={(e) => handleLocaleChange(e.target.value as SupportedLocale)}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="mr">मराठी (Marathi)</option>
          </select>
        </div>
        <p className="lang-disclaimer">{t.languageNote}</p>

        <div className="action-bar">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleScan()}
            disabled={panelState === 'loading'}
          >
            {panelState === 'loading'
              ? t.scanning
              : snapshot
                ? t.rescanPage
                : t.scanPage}
          </button>
          {hasHighlight && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleClearHighlight()}
            >
              {t.clearHighlight}
            </button>
          )}
        </div>
      </header>

      <main id="main-panel" className="main-content" tabIndex={-1}>
        {speechNotice && (
          <div className="notice notice-info" role="status">
            {speechNotice}
          </div>
        )}

        {errorMsg && (
          <div className="notice notice-danger" role="alert">
            {errorMsg}
          </div>
        )}

        {panelState === 'stale-tab' && (
          <section className="notice notice-warning" role="status">
            <strong>{t.staleTabTitle}</strong>
            {t.staleTabBody}
          </section>
        )}

        {panelState === 'permission-needed' && (
          <section className="notice notice-warning" role="alert">
            <strong>{t.permissionNeededTitle}</strong>
            {t.permissionNeededBody}
          </section>
        )}

        {panelState === 'unsupported-page' && (
          <section className="notice notice-info" role="status">
            {t.unsupportedPageNotice}
          </section>
        )}

        {panelState === 'worker-restarted' && (
          <section className="notice notice-warning" role="status">
            <strong>{t.workerRestartedTitle}</strong>
            {t.workerRestartedBody}
          </section>
        )}

        {!snapshot ? (
          <section className="empty-card">
            <h2>{t.emptyStateTitle}</h2>
            <p>{t.emptyStateBody}</p>
            <h3 style={{ margin: '10px 0 4px', fontSize: 13 }}>{t.onboardingTitle}</h3>
            <ol className="onboarding-list">
              {t.onboardingSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </section>
        ) : (
          <>
            {snapshot.page.sessionExpiredDetected && (
              <div className="notice notice-danger" role="alert">
                <strong>{t.sessionExpiredTitle}</strong>
                {t.sessionExpiredBody}
              </div>
            )}

            {snapshot.page.authOrCaptchaDetected && (
              <div className="notice notice-warning" role="status">
                {t.authCaptchaWarning}
              </div>
            )}

            {snapshot.page.hasCrossOriginFrames && (
              <div className="notice notice-warning" role="status">
                {t.crossOriginWarning} ({snapshot.privacy.crossOriginFrameCount})
              </div>
            )}

            {(snapshot.privacy.unsupportedWidgetCount ?? 0) > 0 && (
              <div className="notice notice-info" role="status">
                {t.unsupportedWidgetsNote} ({snapshot.privacy.unsupportedWidgetCount})
              </div>
            )}

            {(snapshot.privacy.shadowRootCount ?? 0) > 0 && (
              <div className="notice notice-info" role="status">
                {t.shadowRootsNote} ({snapshot.privacy.shadowRootCount})
              </div>
            )}

            {snapshot.privacy.excludedSensitiveCount > 0 && (
              <div className="notice notice-info" role="status">
                {t.sensitiveExcludedNote} ({snapshot.privacy.excludedSensitiveCount})
              </div>
            )}

            {(snapshot.privacy.redactedPatternCount ?? 0) > 0 && (
              <div className="notice notice-info" role="status">
                {t.redactedNotice} ({snapshot.privacy.redactedPatternCount})
              </div>
            )}

            {snapshot.privacy.untrustedInstructionWarnings > 0 && (
              <div className="notice notice-warning" role="alert">
                {t.untrustedTextWarning} ({snapshot.privacy.untrustedInstructionWarnings})
              </div>
            )}

            <section className="summary-card" aria-label="Form progress summary">
              <div className="page-meta">
                <span className="page-title">{snapshot.page.pageTitle || snapshot.page.origin}</span>
                <span className="page-origin">
                  {snapshot.page.origin}
                  {snapshot.page.formCount > 1 ? ` · ${snapshot.page.formCount} forms` : ''}
                </span>
              </div>

              {snapshot.taskGraph.counts.requiredFields > 0 && (
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Required field completion"
                >
                  <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
              )}

              <div className="counts-grid">
                <div className="count-chip valid">
                  <span className="num">
                    {snapshot.taskGraph.counts.completedRequired}/
                    {snapshot.taskGraph.counts.requiredFields}
                  </span>
                  <span className="lbl">{t.counts.completed}</span>
                </div>
                <div className="count-chip blocking">
                  <span className="num">{blockingCount}</span>
                  <span className="lbl">{t.counts.blocking}</span>
                </div>
                <div className="count-chip missing">
                  <span className="num">{snapshot.taskGraph.counts.missingRequired}</span>
                  <span className="lbl">{t.counts.missing}</span>
                </div>
                <div className="count-chip invalid">
                  <span className="num">{snapshot.taskGraph.counts.invalidFields}</span>
                  <span className="lbl">{t.counts.invalid}</span>
                </div>
                <div className="count-chip">
                  <span className="num">{snapshot.taskGraph.counts.optionalFields}</span>
                  <span className="lbl">{t.counts.optional}</span>
                </div>
                <div className="count-chip">
                  <span className="num">{snapshot.privacy.excludedSensitiveCount}</span>
                  <span className="lbl">{t.counts.excludedSensitive}</span>
                </div>
              </div>

              {nextRequiredField && (
                <div className="next-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleHighlight(nextRequiredField)}
                  >
                    {t.nextRequired}: {nextRequiredField.label}
                  </button>
                </div>
              )}
            </section>

            <div className="tablist" role="tablist" aria-label="OpenPath views">
              {TAB_ORDER.map((tab) => (
                <button
                  key={tab}
                  ref={(el) => {
                    tabRefs.current[tab] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab}`}
                  aria-selected={activeTab === tab}
                  aria-controls={`panel-${tab}`}
                  tabIndex={activeTab === tab ? 0 : -1}
                  className="tab-btn"
                  onClick={() => setActiveTab(tab)}
                  onKeyDown={(e) => handleTabKeyDown(e, tab)}
                >
                  {t.tabs[tab]}
                </button>
              ))}
            </div>

            {activeTab === 'steps' && (
              <section
                id="panel-steps"
                role="tabpanel"
                aria-labelledby="tab-steps"
                className="stack"
              >
                {snapshot.taskGraph.steps.length === 0 ? (
                  <div className="empty-card">
                    <p>{t.noFieldsFound}</p>
                  </div>
                ) : (
                  snapshot.taskGraph.steps.map((step) => (
                    <article key={step.stepId} className="step-card">
                      <div className="step-header">
                        <div>
                          <h2 className="step-title">
                            {step.order + 1}. {step.title}
                          </h2>
                          <div className="step-meta">
                            <span
                              className={`rule-pill ${
                                step.ruleSource === 'site-provided' ? 'rule-site' : 'rule-inferred'
                              }`}
                            >
                              {step.ruleSource === 'site-provided'
                                ? t.ruleSource.siteProvided
                                : t.ruleSource.inferred}
                            </span>
                            {step.isRepeatedGroup && (
                              <span className="rule-pill rule-inferred">
                                {t.repeatedGroupLabel}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="status-badge status-unknown">
                          {step.completedRequiredCount}/{step.requiredCount} req
                        </span>
                      </div>

                      <div className="step-fields">
                        {step.fieldIds.map((fieldId) => {
                          const field = fieldsById.get(fieldId);
                          return field ? renderFieldRow(field) : null;
                        })}
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {activeTab === 'fields' && (
              <section
                id="panel-fields"
                role="tabpanel"
                aria-labelledby="tab-fields"
                className="stack"
              >
                <input
                  type="search"
                  className="search-input"
                  value={fieldQuery}
                  onChange={(e) => setFieldQuery(e.target.value)}
                  placeholder={t.fieldSearchPlaceholder}
                  aria-label={t.fieldSearchPlaceholder}
                />
                <div className="filter-row" role="group" aria-label="Filter fields by status">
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
                <div className="field-list">
                  {filteredFields.length === 0 ? (
                    <div className="empty-card">
                      <p>{t.noFieldsFound}</p>
                    </div>
                  ) : (
                    filteredFields.map(renderFieldRow)
                  )}
                </div>
              </section>
            )}

            {activeTab === 'glossary' && (
              <section
                id="panel-glossary"
                role="tabpanel"
                aria-labelledby="tab-glossary"
                className="stack"
              >
                <input
                  type="search"
                  className="search-input"
                  value={glossaryQuery}
                  onChange={(e) => setGlossaryQuery(e.target.value)}
                  placeholder={t.glossarySearchPlaceholder}
                  aria-label={t.glossarySearchPlaceholder}
                />

                {!glossaryQuery.trim() && relevantGlossary.length > 0 && (
                  <div className="notice notice-info">
                    <strong>Detected on this page</strong>
                    {relevantGlossary.map((g) => g.term[locale]).join(' · ')}
                  </div>
                )}

                {searchedGlossary.length === 0 ? (
                  <div className="empty-card">
                    <p>{t.glossaryEmpty}</p>
                  </div>
                ) : (
                  searchedGlossary.map((entry) => (
                    <article key={entry.id} className="glossary-card">
                      <h3>{entry.term[locale]}</h3>
                      <p>{entry.plainDefinition[locale]}</p>
                      <p className="note">{entry.exampleNote[locale]}</p>
                      {speechAvailable && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ marginTop: 6 }}
                          onClick={() =>
                            handleReadAloud(
                              `${entry.term[locale]}. ${entry.plainDefinition[locale]}`
                            )
                          }
                        >
                          {t.readAloud}
                        </button>
                      )}
                    </article>
                  ))
                )}
              </section>
            )}

            {activeTab === 'privacy' && (
              <section
                id="panel-privacy"
                role="tabpanel"
                aria-labelledby="tab-privacy"
                className="stack"
              >
                <article className="step-card">
                  <h2 className="step-title">{t.checkpoint.heading}</h2>
                  <p className="field-reason">{t.checkpoint.description}</p>

                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={checkpointSettings.optInEnabled}
                      onChange={(e) => void handleToggleCheckpointOptIn(e.target.checked)}
                    />
                    <span>{t.checkpoint.optInToggle}</span>
                  </label>

                  <p className="field-reason">{t.checkpoint.resumeNote}</p>

                  {checkpointSettings.optInEnabled && (
                    <div className="action-bar">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void handleSaveCheckpoint()}
                      >
                        {t.checkpoint.saveButton}
                      </button>
                      {savedCheckpoint && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => void handleDeleteCheckpoint()}
                        >
                          {t.checkpoint.deleteButton}
                        </button>
                      )}
                    </div>
                  )}

                  {checkpointNotice && (
                    <div className="notice notice-success" style={{ marginTop: 8 }}>
                      {checkpointNotice}
                    </div>
                  )}

                  {savedCheckpoint ? (
                    <div className="evidence-box" style={{ marginTop: 8 }}>
                      <div>
                        <strong>{t.checkpoint.savedLabel}:</strong>{' '}
                        {savedCheckpoint.completedFieldIds.length} field IDs (no values)
                      </div>
                      <div>
                        <strong>{t.checkpoint.expiresLabel}:</strong>{' '}
                        {new Date(savedCheckpoint.expiresAt).toLocaleString()}
                      </div>
                      {reconciliation && reconciliation.fingerprintMatched && !reconciliation.expired && (
                        <div>
                          Live check: {reconciliation.matchedStillValidIds.length} still valid,{' '}
                          {reconciliation.regressedMissingOrInvalidIds.length} now missing/invalid
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="field-reason" style={{ marginTop: 8 }}>
                      {t.checkpoint.noneSaved}
                    </p>
                  )}
                </article>

                <article className="step-card">
                  <h2 className="step-title">Privacy scan report</h2>
                  <ul className="guarantee-list">
                    <li>Typed values captured: 0 (valuesCaptured = false)</li>
                    <li>Hidden fields excluded: {snapshot.privacy.excludedHiddenCount}</li>
                    <li>Disabled fields excluded: {snapshot.privacy.excludedDisabledCount}</li>
                    <li>Sensitive / upload fields skipped: {snapshot.privacy.excludedSensitiveCount}</li>
                    <li>Personal patterns redacted: {snapshot.privacy.redactedPatternCount ?? 0}</li>
                    <li>Cross-origin iframes (unsupported): {snapshot.privacy.crossOriginFrameCount}</li>
                    <li>Custom ARIA / contenteditable (unsupported): {snapshot.privacy.unsupportedWidgetCount ?? 0}</li>
                    <li>Open shadow roots detected: {snapshot.privacy.shadowRootCount ?? 0}</li>
                    <li>Untrusted instruction warnings: {snapshot.privacy.untrustedInstructionWarnings}</li>
                  </ul>
                  {Object.keys(snapshot.privacy.excludedByCategory).length > 0 && (
                    <div className="field-reason" style={{ marginTop: 6 }}>
                      Skipped categories:{' '}
                      {Object.entries(snapshot.privacy.excludedByCategory)
                        .map(([cat, count]) => `${cat}: ${count}`)
                        .join(', ')}
                    </div>
                  )}
                  <p className="field-reason" style={{ marginTop: 6 }}>
                    Honest limit: on-device scanning still reads visible, non-sensitive page structure in memory while running. Nothing leaves this device.
                  </p>
                </article>

                <article className="step-card">
                  <h2 className="step-title">{t.safetyListTitle}</h2>
                  <ul className="guarantee-list">
                    {t.safetyGuarantees.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </article>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
