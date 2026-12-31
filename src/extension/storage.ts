import {
  DEFAULT_CHECKPOINT_TTL_HOURS,
  isCheckpointExpired,
  makeCheckpointStorageKey,
} from '@openpath/core/checkpoint';
import {
  isPlainObject,
  isSupportedLocale,
  validateCheckpointRecord,
  type CheckpointRecord,
  type CheckpointSettings,
  type SupportedLocale,
} from '@openpath/core/schema';

const LOCALE_KEY = 'openpath.pref.locale';
const CHECKPOINT_SETTINGS_KEY = 'openpath.pref.checkpointSettings';

function getStorageArea(): chrome.storage.LocalStorageArea | null {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    return chrome.storage.local;
  }
  return null;
}

export async function loadLocalePreference(): Promise<SupportedLocale> {
  const storage = getStorageArea();
  if (!storage) return 'en';
  const result = await storage.get(LOCALE_KEY);
  const value = result[LOCALE_KEY];
  return isSupportedLocale(value) ? value : 'en';
}

export async function saveLocalePreference(locale: SupportedLocale): Promise<void> {
  const storage = getStorageArea();
  if (!storage) return;
  await storage.set({ [LOCALE_KEY]: locale });
}

export async function loadCheckpointSettings(): Promise<CheckpointSettings> {
  const storage = getStorageArea();
  const fallback: CheckpointSettings = {
    optInEnabled: false,
    ttlHours: DEFAULT_CHECKPOINT_TTL_HOURS,
  };
  if (!storage) return fallback;
  const result = await storage.get(CHECKPOINT_SETTINGS_KEY);
  const raw = result[CHECKPOINT_SETTINGS_KEY];
  if (!isPlainObject(raw)) return fallback;
  const optInEnabled = raw.optInEnabled === true;
  const ttlHours =
    typeof raw.ttlHours === 'number' && Number.isFinite(raw.ttlHours)
      ? Math.min(Math.max(Math.round(raw.ttlHours), 1), 168)
      : DEFAULT_CHECKPOINT_TTL_HOURS;
  return { optInEnabled, ttlHours };
}

export async function saveCheckpointSettings(settings: CheckpointSettings): Promise<void> {
  const storage = getStorageArea();
  if (!storage) return;
  await storage.set({
    [CHECKPOINT_SETTINGS_KEY]: {
      optInEnabled: Boolean(settings.optInEnabled),
      ttlHours: Math.min(Math.max(Math.round(settings.ttlHours), 1), 168),
    },
  });
}

export async function loadCheckpoint(
  origin: string,
  formFingerprint: string
): Promise<CheckpointRecord | null> {
  const storage = getStorageArea();
  if (!storage) return null;
  const key = makeCheckpointStorageKey(origin, formFingerprint);
  const result = await storage.get(key);
  const validated = validateCheckpointRecord(result[key]);
  if (!validated) {
    if (result[key] !== undefined) {
      await storage.remove(key);
    }
    return null;
  }
  if (isCheckpointExpired(validated)) {
    await storage.remove(key);
    return null;
  }
  return validated;
}

export async function saveCheckpoint(record: CheckpointRecord): Promise<boolean> {
  const storage = getStorageArea();
  if (!storage) return false;
  const validated = validateCheckpointRecord(record);
  if (!validated) return false;
  const key = makeCheckpointStorageKey(validated.origin, validated.formFingerprint);
  await storage.set({ [key]: validated });
  return true;
}

export async function deleteCheckpoint(origin: string, formFingerprint: string): Promise<void> {
  const storage = getStorageArea();
  if (!storage) return;
  const key = makeCheckpointStorageKey(origin, formFingerprint);
  await storage.remove(key);
}

export async function pruneExpiredCheckpoints(): Promise<number> {
  const storage = getStorageArea();
  if (!storage) return 0;
  const all = await storage.get(null);
  const keysToRemove: string[] = [];
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith('openpath.checkpoint:')) continue;
    const validated = validateCheckpointRecord(value);
    if (!validated || isCheckpointExpired(validated)) {
      keysToRemove.push(key);
    }
  }
  if (keysToRemove.length > 0) {
    await storage.remove(keysToRemove);
  }
  return keysToRemove.length;
}
