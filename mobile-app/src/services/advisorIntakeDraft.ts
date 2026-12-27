// src/services/advisorIntakeDraft.ts
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export interface SavedDraftPhoto {
  uri: string;
  fileName?: string | null;
  mimeType?: string;
  zone: string;
}

export interface AdvisorIntakeDraft {
  vin: string;
  intakeOdometer: string;
  selectedMilestone: number;
  fuelLevel: string;
  selectedZones: string[];
  initialSymptoms: string;
  customerId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  photos: SavedDraftPhoto[];
  savedAt: string;
}

const DRAFT_DIR_KEY = 'mekong.advisor.intake.draft.v1';
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function sanitizeVinKey(vin: string): string {
  return vin.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hasMeaningfulDraftContent(
  draft: Pick<AdvisorIntakeDraft, 'initialSymptoms' | 'photos' | 'intakeOdometer'>,
  baselineMileage?: number,
): boolean {
  if (draft.initialSymptoms.trim().length > 0) return true;
  if (draft.photos.length > 0) return true;
  if (
    baselineMileage != null &&
    draft.intakeOdometer.trim() !== '' &&
    draft.intakeOdometer.trim() !== String(baselineMileage)
  ) {
    return true;
  }
  return false;
}

export function readAdvisorIntakeDraft(vin: string, now = Date.now()): AdvisorIntakeDraft | null {
  const key = sanitizeVinKey(vin);
  if (!key) return null;

  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      raw = globalThis.localStorage?.getItem(`${DRAFT_DIR_KEY}.${key}`) ?? null;
    } else {
      const directory = new Directory(Paths.document, DRAFT_DIR_KEY);
      if (!directory.exists) return null;
      const target = new File(directory, `${key}.json`);
      if (!target.exists) return null;
      raw = target.textSync();
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdvisorIntakeDraft>;
    if (!parsed || sanitizeVinKey(String(parsed.vin ?? '')) !== key || typeof parsed.savedAt !== 'string') {
      return null;
    }
    const savedTime = Date.parse(parsed.savedAt);
    if (!Number.isFinite(savedTime) || now - savedTime > DRAFT_TTL_MS) {
      clearAdvisorIntakeDraft(key);
      return null;
    }
    const photos: SavedDraftPhoto[] = Array.isArray(parsed.photos)
      ? parsed.photos.filter(
          (item): item is SavedDraftPhoto =>
            Boolean(item && typeof item.uri === 'string' && item.uri.trim() && typeof item.zone === 'string'),
        )
      : [];
    return {
      vin: key,
      intakeOdometer: typeof parsed.intakeOdometer === 'string' ? parsed.intakeOdometer : '',
      selectedMilestone: typeof parsed.selectedMilestone === 'number' ? parsed.selectedMilestone : 10000,
      fuelLevel: typeof parsed.fuelLevel === 'string' ? parsed.fuelLevel : '1/2',
      selectedZones: Array.isArray(parsed.selectedZones)
        ? parsed.selectedZones.filter((z): z is string => typeof z === 'string')
        : ['Cản trước'],
      initialSymptoms: typeof parsed.initialSymptoms === 'string' ? parsed.initialSymptoms : '',
      customerId: typeof parsed.customerId === 'string' ? parsed.customerId : '',
      customerName: typeof parsed.customerName === 'string' ? parsed.customerName : null,
      customerPhone: typeof parsed.customerPhone === 'string' ? parsed.customerPhone : null,
      photos,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function saveAdvisorIntakeDraft(draft: AdvisorIntakeDraft): void {
  const key = sanitizeVinKey(draft.vin);
  if (!key) return;
  const serialized = JSON.stringify({ ...draft, vin: key });

  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(`${DRAFT_DIR_KEY}.${key}`, serialized);
      return;
    }
    const directory = new Directory(Paths.document, DRAFT_DIR_KEY);
    directory.create({ idempotent: true });
    const target = new File(directory, `${key}.json`);
    const temporary = new File(directory, `${key}.tmp`);
    if (temporary.exists) temporary.delete();
    temporary.create();
    temporary.writeSync(serialized);
    if (target.exists) target.delete();
    temporary.moveSync(target);
  } catch {
    // Non-fatal: never block advisor typing or photo capture if local disk write fails.
  }
}

export function clearAdvisorIntakeDraft(vin: string): void {
  const key = sanitizeVinKey(vin);
  if (!key) return;

  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(`${DRAFT_DIR_KEY}.${key}`);
      return;
    }
    const directory = new Directory(Paths.document, DRAFT_DIR_KEY);
    if (!directory.exists) return;
    const target = new File(directory, `${key}.json`);
    if (target.exists) target.delete();
  } catch {
    // Ignore cleanup errors.
  }
}

export function listAdvisorIntakeDrafts(now = Date.now()): AdvisorIntakeDraft[] {
  const drafts: AdvisorIntakeDraft[] = [];
  try {
    if (Platform.OS === 'web') {
      const storage = globalThis.localStorage;
      if (!storage) return drafts;
      const prefix = `${DRAFT_DIR_KEY}.`;
      const matchingVins: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(prefix)) {
          matchingVins.push(key.slice(prefix.length));
        }
      }
      for (const vin of matchingVins) {
        const parsed = readAdvisorIntakeDraft(vin, now);
        if (parsed) drafts.push(parsed);
      }
    } else {
      const directory = new Directory(Paths.document, DRAFT_DIR_KEY);
      if (!directory.exists) return drafts;
      for (const entry of directory.list()) {
        if (!(entry instanceof File) || !entry.name.endsWith('.json')) continue;
        const vin = entry.name.slice(0, -5);
        const parsed = readAdvisorIntakeDraft(vin, now);
        if (parsed) drafts.push(parsed);
      }
    }
  } catch {
    return drafts;
  }
  return drafts.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
}

export function countAdvisorIntakeDrafts(now = Date.now()): number {
  return listAdvisorIntakeDrafts(now).length;
}

export function clearAllAdvisorIntakeDrafts(): number {
  let cleared = 0;
  try {
    if (Platform.OS === 'web') {
      const storage = globalThis.localStorage;
      if (!storage) return 0;
      const prefix = `${DRAFT_DIR_KEY}.`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(prefix)) keysToRemove.push(key);
      }
      for (const key of keysToRemove) {
        storage.removeItem(key);
        cleared += 1;
      }
      return cleared;
    }
    const directory = new Directory(Paths.document, DRAFT_DIR_KEY);
    if (!directory.exists) return 0;
    for (const entry of directory.list()) {
      if (entry instanceof File && entry.name.endsWith('.json')) {
        entry.delete();
        cleared += 1;
      }
    }
  } catch {
    // Ignore cleanup errors.
  }
  return cleared;
}
