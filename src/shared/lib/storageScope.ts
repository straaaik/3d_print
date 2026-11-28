const ANONYMOUS_SCOPE = 'anonymous';
const SCOPE_EVENT = '3d-storage-scope-changed';
const LEGACY_OWNER_KEY = '3d_labs_legacy_storage_owner';

let activeScope = ANONYMOUS_SCOPE;
let scopeRevision = 0;

export const DEV_STORAGE_SCOPE = 'dev-admin-id';

export class StorageScopeChangedError extends Error {
  constructor() {
    super('Аккаунт сменился во время операции.');
    this.name = 'StorageScopeChangedError';
  }
}

export function captureStorageScope() {
  const owner = activeScope;
  const revision = scopeRevision;
  const isCurrent = () => scopeRevision === revision;
  return {
    owner,
    isCurrent,
    assertCurrent() {
      if (!isCurrent()) throw new StorageScopeChangedError();
    },
  };
}

function normalizeScope(userId?: string | null): string {
  const trimmed = userId?.trim();
  return trimmed ? trimmed.replace(/[^a-zA-Z0-9_-]/g, '_') : ANONYMOUS_SCOPE;
}

export function getStorageScope(): string {
  return activeScope;
}

export function getScopedStorageKey(baseKey: string): string {
  return `${baseKey}::user:${activeScope}`;
}

export function getStorageScopeEventName(): string {
  return SCOPE_EVENT;
}

function shouldMigrateLegacyKey(key: string): boolean {
  if (key.includes('::user:')) return false;
  if (key === LEGACY_OWNER_KEY || key === '3d_dev_session') return false;
  if (key.startsWith('3d_auth_')) return false;
  return key.startsWith('3d_') || key.startsWith('table_');
}

/**
 * Однократно переносит прежний глобальный кэш в пространство первого
 * авторизованного пользователя. Последующие пользователи не получают доступ
 * к этим данным.
 */
function migrateLegacyStorage(userId: string): void {
  if (typeof window === 'undefined') return;
  const legacyOwner = localStorage.getItem(LEGACY_OWNER_KEY);
  if (legacyOwner && legacyOwner !== userId) return;
  if (!legacyOwner) localStorage.setItem(LEGACY_OWNER_KEY, userId);

  const legacyKeys = Object.keys(localStorage).filter(shouldMigrateLegacyKey);
  for (const legacyKey of legacyKeys) {
    const value = localStorage.getItem(legacyKey);
    if (value === null) continue;

    const scopedKey = `${legacyKey}::user:${userId}`;
    if (localStorage.getItem(scopedKey) === null) {
      localStorage.setItem(scopedKey, value);
    }
    localStorage.removeItem(legacyKey);
  }

}

export function setStorageScope(userId?: string | null): void {
  const nextScope = normalizeScope(userId);
  if (activeScope === nextScope) return;
  if (nextScope !== ANONYMOUS_SCOPE) {
    try {
      migrateLegacyStorage(nextScope);
    } catch {
      // Browser storage may be unavailable or at quota. The new scope still applies.
    }
  }
  activeScope = nextScope;
  scopeRevision += 1;

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SCOPE_EVENT, { detail: { scope: nextScope } }));
  }
}

