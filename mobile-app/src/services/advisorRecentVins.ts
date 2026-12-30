// src/services/advisorRecentVins.ts
// Real shift-local history of VINs actually looked up by the Service Advisor
// during the current shift (max 5 items, 12h TTL, cleared on sign-out). Zero fake data.

export interface RecentAdvisorVin {
  vin: string;
  licensePlate: string;
  model: string;
  updatedAt: number;
}

const RECENT_VINS_STORAGE_SLOT = 'mekong.advisor.recent_vins.v1';
const MAX_RECENT_VINS = 5;
const RECENT_TTL_MS = 12 * 60 * 60 * 1000;

let memoryEntries: RecentAdvisorVin[] = [];

function getWebStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore restricted storage contexts
  }
  return null;
}

function normalizeEntries(entries: unknown, now: number): RecentAdvisorVin[] {
  if (!Array.isArray(entries)) return [];
  const seen = new Set<string>();
  const cleaned: RecentAdvisorVin[] = [];
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const candidate = raw as Partial<RecentAdvisorVin>;
    const vin = typeof candidate.vin === 'string' ? candidate.vin.trim().toUpperCase() : '';
    const licensePlate = typeof candidate.licensePlate === 'string' ? candidate.licensePlate.trim() : '';
    const model = typeof candidate.model === 'string' ? candidate.model.trim() : '';
    const updatedAt = typeof candidate.updatedAt === 'number' && Number.isFinite(candidate.updatedAt)
      ? candidate.updatedAt
      : 0;
    if (!vin || seen.has(vin) || now - updatedAt > RECENT_TTL_MS) continue;
    seen.add(vin);
    cleaned.push({ vin, licensePlate, model, updatedAt });
  }
  cleaned.sort((a, b) => b.updatedAt - a.updatedAt);
  return cleaned.slice(0, MAX_RECENT_VINS);
}

function persistEntries(entries: RecentAdvisorVin[]): void {
  memoryEntries = entries;
  const storage = getWebStorage();
  if (!storage) return;
  try {
    if (entries.length === 0) {
      storage.removeItem(RECENT_VINS_STORAGE_SLOT);
    } else {
      storage.setItem(RECENT_VINS_STORAGE_SLOT, JSON.stringify(entries));
    }
  } catch {
    // Best-effort web persistence
  }
}

export function listRecentAdvisorVins(now = Date.now()): RecentAdvisorVin[] {
  let source: unknown = memoryEntries;
  if (memoryEntries.length === 0) {
    const storage = getWebStorage();
    if (storage) {
      try {
        const raw = storage.getItem(RECENT_VINS_STORAGE_SLOT);
        if (raw) source = JSON.parse(raw);
      } catch {
        source = [];
      }
    }
  }
  const active = normalizeEntries(source, now);
  if (active.length !== memoryEntries.length) {
    persistEntries(active);
  }
  return active;
}

export function recordRecentAdvisorVin(
  entry: { vin: string; licensePlate?: string | null; model?: string | null },
  now = Date.now(),
): RecentAdvisorVin[] {
  const vin = entry.vin.trim().toUpperCase();
  if (!vin) return listRecentAdvisorVins(now);
  const existing = listRecentAdvisorVins(now).filter((item) => item.vin !== vin);
  const next: RecentAdvisorVin[] = [
    {
      vin,
      licensePlate: (entry.licensePlate ?? '').trim(),
      model: (entry.model ?? '').trim(),
      updatedAt: now,
    },
    ...existing,
  ].slice(0, MAX_RECENT_VINS);
  persistEntries(next);
  return next;
}

export function clearRecentAdvisorVins(): void {
  persistEntries([]);
}

export function formatShortVehicleModel(model: string): string {
  const trimmed = model.trim().replace(/^Toyota\s+/i, '');
  if (!trimmed) return 'Xe dịch vụ';
  return trimmed.length > 16 ? `${trimmed.slice(0, 15)}…` : trimmed;
}
