import { Filament, Printer, Settings, SavedCalculation, Order, ProductCollection } from '../types';
/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase schema types are not generated in this project yet. */
import { generateRandomSeedData, SeedDataResult } from '../lib/seedGenerator';
import { createClient } from '../../lib/supabase/client';
import { isMissingDiscountColumn, mergeDiscountSetting, writeSettingsWithDiscountFallback } from '../lib/discountSettings';
import { captureStorageScope, DEV_STORAGE_SCOPE, getScopedStorageKey, getStorageScope, StorageScopeChangedError } from '../lib/storageScope';
import { createDataBackup, parseDataBackup, type ParsedDataBackup, type DataBackupSnapshot } from '../lib/dataBackup';
import { readVersionedJson, writeVersionedJson } from '../lib/versionedStorage';
import { emptyFoundationState, foundationStorageKey, isFoundationState, loadFoundationState } from '../lib/foundationStorage';
import { exportBusinessBackup, maintenanceStorage, replaceBusinessSnapshot } from './businessMaintenance';
import { createInventoryRepository, inventoryBrowserLock, type BusinessCommand } from './inventoryRepository';
import { createInventoryTransport } from './inventoryTransport';
import { projectInventoryProducts, projectInventoryOrders } from '../lib/inventoryProjection';
import { isCatalogCommand, type CatalogRestoreOptions } from '../lib/catalogCommands';
import { isBusinessOrderCommand } from '../lib/businessOrders';
import { backfillLegacyOrderItems } from '../lib/orderSnapshots';
import { createProductionRecipe } from '../lib/productionRecipe';

const STORAGE_BASE_KEYS = {
  FILAMENTS: '3d_calc_filaments',
  PRINTERS: '3d_calc_printers',
  SETTINGS: '3d_calc_settings',
  SAVED_CALCULATIONS: '3d_calc_saved_calculations',
  ORDERS: '3d_calc_orders',
  COLLECTIONS: '3d_calc_collections',
  MONTHLY_GOALS: '3d_calc_monthly_goals',
  SYNC_QUEUE: '3d_calc_sync_queue',
} as const;

export const STORAGE_KEYS = {
  get FILAMENTS() { return getScopedStorageKey(STORAGE_BASE_KEYS.FILAMENTS); },
  get PRINTERS() { return getScopedStorageKey(STORAGE_BASE_KEYS.PRINTERS); },
  get SETTINGS() { return getScopedStorageKey(STORAGE_BASE_KEYS.SETTINGS); },
  get SAVED_CALCULATIONS() { return getScopedStorageKey(STORAGE_BASE_KEYS.SAVED_CALCULATIONS); },
  get ORDERS() { return getScopedStorageKey(STORAGE_BASE_KEYS.ORDERS); },
  get COLLECTIONS() { return getScopedStorageKey(STORAGE_BASE_KEYS.COLLECTIONS); },
  get MONTHLY_GOALS() { return getScopedStorageKey(STORAGE_BASE_KEYS.MONTHLY_GOALS); },
  get SYNC_QUEUE() { return getScopedStorageKey(STORAGE_BASE_KEYS.SYNC_QUEUE); },
};

type SyncEntity = 'filaments' | 'printers' | 'settings' | 'saved_calculations' | 'orders' | 'collections' | 'monthly_goals';
type SyncAction = 'upsert' | 'delete';

interface SyncOperation {
  entity: SyncEntity;
  action: SyncAction;
  id: string;
  payload?: Record<string, unknown>;
  queuedAt: string;
  generation?: number;
}

export class DatabaseOperationError extends Error {
  constructor(operation: string, readonly causeData?: unknown) {
    const message = causeData instanceof Error ? causeData.message
      : causeData && typeof causeData === 'object' && 'message' in causeData ? String(causeData.message) : '';
    const conflict = message.match(/BUSINESS_[A-Z_]*CONFLICT/)?.[0];
    super(`Сервер отклонил операцию: ${operation}${conflict ? ` (${conflict})` : ''}`);
    this.name = 'DatabaseOperationError';
  }
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    return readVersionedJson(maintenanceStorage(), key, fallback);
  } catch (error) {
    console.warn(`Повреждён локальный кэш «${key}», использовано безопасное значение.`, error);
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  writeVersionedJson(window.localStorage, key, value);
}

function upsertLocalItem<T extends { id: string }>(key: string, item: T): T[] {
  const current = readLocalJson<T[]>(key, []);
  const next = current.map(existing => existing.id === item.id ? item : existing);
  if (!current.some(existing => existing.id === item.id)) next.unshift(item);
  writeLocalJson(key, next);
  return next;
}

function deleteLocalItem<T extends { id: string }>(key: string, id: string): T[] {
  const next = readLocalJson<T[]>(key, []).filter(item => item.id !== id);
  writeLocalJson(key, next);
  return next;
}

function withoutStlPayload(calculation: SavedCalculation): SavedCalculation {
  const safeCalculation = { ...calculation };
  delete safeCalculation.stl_file_data;
  return safeCalculation;
}

function enqueueSyncOperation(operation: Omit<SyncOperation, 'queuedAt'>): void {
  if (typeof window === 'undefined' || getStorageScope() === 'anonymous') return;
  const queue = readLocalJson<SyncOperation[]>(STORAGE_KEYS.SYNC_QUEUE, []);
  const withoutOlderVersion = queue.filter(item => !(item.entity === operation.entity && item.id === operation.id));
  const generation = loadFoundationState(maintenanceStorage(), getStorageScope()).state.generation ?? 0;
  withoutOlderVersion.push({ ...operation, generation, queuedAt: new Date().toISOString() });
  writeLocalJson(STORAGE_KEYS.SYNC_QUEUE, withoutOlderVersion);
}

function removeSyncOperation(entity: SyncEntity, id: string): void {
  if (typeof window === 'undefined') return;
  const queue = readLocalJson<SyncOperation[]>(STORAGE_KEYS.SYNC_QUEUE, []);
  writeLocalJson(STORAGE_KEYS.SYNC_QUEUE, queue.filter(item => !(item.entity === entity && item.id === id)));
}

function removeAllSyncOperations(entity: SyncEntity): void {
  if (typeof window === 'undefined') return;
  const queue = readLocalJson<SyncOperation[]>(STORAGE_KEYS.SYNC_QUEUE, []);
  writeLocalJson(STORAGE_KEYS.SYNC_QUEUE, queue.filter(item => item.entity !== entity));
}

function isOfflineFailure(error: unknown): boolean {
  if (error instanceof StorageScopeChangedError) return false;
  if (error instanceof DatabaseOperationError) {
    const cause = error.causeData;
    return !!cause && typeof cause === 'object' && 'code' in cause && cause.code === ''
      && 'message' in cause && /fetch|network|load failed/i.test(String(cause.message));
  }
  if (!(error instanceof Error)) return false;
  return error.name === 'AuthRetryableFetchError' || (error.name === 'TypeError' && /fetch|network|load failed/i.test(error.message));
}

function isMissingColumnError(error: unknown, columnName?: string): boolean {
  if (!error) return false;
  const err = error as { code?: string; message?: string; details?: string; hint?: string; causeData?: any };
  const target = err.causeData || err;
  const code = target?.code;
  const message = String(target?.message || (error instanceof Error ? error.message : ''));
  const details = String(target?.details || '');
  const text = `${message} ${details}`;

  const isColCode = code === 'PGRST204' || code === '42703';
  const isColText = /column.*does not exist/i.test(text) || /schema cache/i.test(text);

  if (columnName) {
    return (isColCode || isColText) && text.toLowerCase().includes(columnName.toLowerCase());
  }
  return isColCode || isColText;
}

function throwDatabaseError(operation: string, error: unknown): never {
  throw new DatabaseOperationError(operation, error);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

const DEFAULT_SETTINGS: Settings = {
  currency: '₽',
  electricity_rate: 4.89,
  default_printer_id: null,
  labor_rate_per_hour: 0,
  labor_time_minutes: 15,
  is_owner_labor_default: true,
  is_labor_per_unit_default: false,
  min_order_price: 300,
  enable_material_difficulty: true,
  material_multipliers: {
    pla_petg: 100,
    abs_asa: 120,
    tpu_flex: 140,
    nylon_cf: 170,
  },
  default_markup_percent: 100,
  default_defect_percent: 5,
  default_urgency_percent: 25,
  default_discount_percent: 5,
};

const DEFAULT_PRINTERS: Printer[] = [];
const DEFAULT_FILAMENTS: Filament[] = [];
const DEFAULT_SAVED_CALCULATIONS: SavedCalculation[] = [];
const DEFAULT_ORDERS: Order[] = [];

const DEFAULT_COLLECTIONS: ProductCollection[] = [];

// Инициализация клиента Supabase (базовый)
export function getSupabaseClient() {
  return createClient();
}

// Получение клиента Supabase только при наличии активной авторизованной сессии
export async function getAuthenticatedSupabaseClient() {
  const scope = captureStorageScope();
  if (process.env.NODE_ENV === 'development' && scope.owner === DEV_STORAGE_SCOPE) return null;
  if (scope.owner === 'anonymous') throwDatabaseError('требуется вход в аккаунт', null);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client.auth.getUser();
    scope.assertCurrent();
    if (isOfflineFailure(error)) return null;
    if (error || data?.user?.id !== scope.owner) throwDatabaseError('требуется повторный вход в аккаунт', error);
    return client;
  } catch (error) {
    scope.assertCurrent();
    if (isOfflineFailure(error)) return null;
    throw error;
  }
}

// Проверка доступности Supabase и наличия активной сессии
export async function checkSupabaseConnection(): Promise<boolean> {
  try {
    const authClient = await getAuthenticatedSupabaseClient();
    return !!authClient;
  } catch {
    return false;
  }
}

// ==========================================
// FILAMENTS API
// ==========================================

export async function getFilaments(): Promise<Filament[]> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('filaments')
        .select('*')
        .order('created_at', { ascending: false });
      scope.assertCurrent();

      if (error) throwDatabaseError('загрузка филаментов', error);
      const filaments = (data || []) as Filament[];
      writeLocalJson(STORAGE_KEYS.FILAMENTS, filaments);
      return filaments;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  return readLocalJson<Filament[]>(STORAGE_KEYS.FILAMENTS, DEFAULT_FILAMENTS);
}

export async function saveFilament(filament: Omit<Filament, 'id'> & { id?: string }): Promise<Filament> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  const id = filament.id || crypto.randomUUID();
  const newFilament = { ...filament, id };

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('filaments')
        .upsert(newFilament)
        .select()
        .single();
      scope.assertCurrent();

      if (error || !data) throwDatabaseError('сохранение филамента', error);
      const saved = data as Filament;
      upsertLocalItem(STORAGE_KEYS.FILAMENTS, saved);
      removeSyncOperation('filaments', saved.id);
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const saved = newFilament as Filament;
  upsertLocalItem(STORAGE_KEYS.FILAMENTS, saved);
  enqueueSyncOperation({ entity: 'filaments', action: 'upsert', id, payload: saved as unknown as Record<string, unknown> });
  return saved;
}

export async function deleteFilament(id: string): Promise<void> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { error } = await (client as any).from('filaments').delete().eq('id', id);
      scope.assertCurrent();
      if (error) throwDatabaseError('удаление филамента', error);
      deleteLocalItem<Filament>(STORAGE_KEYS.FILAMENTS, id);
      removeSyncOperation('filaments', id);
      return;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  deleteLocalItem<Filament>(STORAGE_KEYS.FILAMENTS, id);
  if (isUuid(id)) enqueueSyncOperation({ entity: 'filaments', action: 'delete', id });
}

// ==========================================
// PRINTERS API
// ==========================================

export async function getPrinters(): Promise<Printer[]> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('printers')
        .select('*')
        .order('created_at', { ascending: false });
      scope.assertCurrent();

      if (error) throwDatabaseError('загрузка принтеров', error);
      const printers = (data || []) as Printer[];
      writeLocalJson(STORAGE_KEYS.PRINTERS, printers);
      return printers;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  return readLocalJson<Printer[]>(STORAGE_KEYS.PRINTERS, DEFAULT_PRINTERS);
}

export async function savePrinter(printer: Omit<Printer, 'id'> & { id?: string }): Promise<Printer> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  const id = printer.id || crypto.randomUUID();
  const newPrinter = { ...printer, id };

  if (client) {
    try {
      let { data, error } = await (client as any)
        .from('printers')
        .upsert(newPrinter)
        .select()
        .single();
      scope.assertCurrent();

      if (error && (error.code === 'PGRST204' || String(error.message || '').includes('model_3d'))) {
        const { model_3d: _, ...fallbackPayload } = newPrinter;
        const retry = await (client as any)
          .from('printers')
          .upsert(fallbackPayload)
          .select()
          .single();
        scope.assertCurrent();
        if (!retry.error && retry.data) {
          data = { ...retry.data, model_3d: newPrinter.model_3d };
          error = null;
        }
      }

      if (error || !data) throwDatabaseError('сохранение принтера', error);
      const saved = { ...data, model_3d: newPrinter.model_3d || (data as Printer).model_3d || 'a1' } as Printer;
      upsertLocalItem(STORAGE_KEYS.PRINTERS, saved);
      removeSyncOperation('printers', saved.id);
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const saved = newPrinter as Printer;
  upsertLocalItem(STORAGE_KEYS.PRINTERS, saved);
  enqueueSyncOperation({ entity: 'printers', action: 'upsert', id, payload: saved as unknown as Record<string, unknown> });
  return saved;
}

export async function deletePrinter(id: string): Promise<void> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { error } = await (client as any).from('printers').delete().eq('id', id);
      scope.assertCurrent();
      if (error) throwDatabaseError('удаление принтера', error);
      deleteLocalItem<Printer>(STORAGE_KEYS.PRINTERS, id);
      removeSyncOperation('printers', id);
      return;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  deleteLocalItem<Printer>(STORAGE_KEYS.PRINTERS, id);
  if (isUuid(id)) enqueueSyncOperation({ entity: 'printers', action: 'delete', id });
}

// ==========================================
// SETTINGS API
// ==========================================

export async function getSettings(): Promise<Settings> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('settings')
        .select('*')
        .maybeSingle();
      scope.assertCurrent();

      if (error) throwDatabaseError('загрузка настроек', error);
      if (data) {
        const fullSettings: Settings = {
          ...DEFAULT_SETTINGS,
          ...mergeDiscountSetting(data, readLocalJson<Settings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS),
            readLocalJson<SyncOperation[]>(STORAGE_KEYS.SYNC_QUEUE, []).some(row => row.entity === 'settings' && row.action === 'upsert' && row.id === 'current')),
          material_multipliers: {
            ...DEFAULT_SETTINGS.material_multipliers,
            ...(data.material_multipliers || {}),
          },
        };
        writeLocalJson(STORAGE_KEYS.SETTINGS, fullSettings);
        return fullSettings;
      }

      return saveSettings(DEFAULT_SETTINGS);
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const cached = readLocalJson<Settings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...cached,
    material_multipliers: {
      ...DEFAULT_SETTINGS.material_multipliers,
      ...(cached.material_multipliers || {}),
    },
  };
}

export async function saveSettings(settings: Settings): Promise<Settings> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data: authData, error: authError } = await client.auth.getUser();
      scope.assertCurrent();
      if (authError || !authData.user) throwDatabaseError('проверка пользователя настроек', authError);
      const settingsToSave = {
        ...settings,
        user_id: authData.user.id,
        updated_at: new Date().toISOString(),
      };
      delete settingsToSave.discount_local_only;

      let saved: Settings;
      try {
        saved = await writeSettingsWithDiscountFallback(settingsToSave, async row =>
          (client as any).from('settings').upsert(row, { onConflict: 'user_id' }).select().single());
        scope.assertCurrent();
      } catch (error) {
        scope.assertCurrent();
        throwDatabaseError('сохранение настроек', error);
      }
      writeLocalJson(STORAGE_KEYS.SETTINGS, saved);
      if (saved.discount_local_only) enqueueSyncOperation({ entity: 'settings', action: 'upsert', id: 'current', payload: settingsToSave });
      else removeSyncOperation('settings', 'current');
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const localSettings = { ...settings, discount_local_only: true };
  writeLocalJson(STORAGE_KEYS.SETTINGS, localSettings);
  const pendingSettings = { ...settings };
  delete pendingSettings.discount_local_only;
  enqueueSyncOperation({ entity: 'settings', action: 'upsert', id: 'current', payload: pendingSettings as unknown as Record<string, unknown> });
  return localSettings;
}

// ==========================================
// SAVED CALCULATIONS (FAVORITES) API
// ==========================================

export async function getSavedCalculations(): Promise<SavedCalculation[]> {
  const scope = captureStorageScope();
  const inventory = inventoryOrderRepository();
  if (inventory?.inspect().state.legacyProducts !== undefined) {
    const state = inventory.inspect().state;
    return projectInventoryProducts(state, []);
  }
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('saved_calculations')
        .select('*')
        .order('created_at', { ascending: false });
      scope.assertCurrent();

      if (error) throwDatabaseError('загрузка расчётов', error);
      const rawCloudCalculations = ((data || []) as SavedCalculation[]).filter(row => !row.catalog_archived);
      const localCached = readLocalJson<SavedCalculation[]>(STORAGE_KEYS.SAVED_CALCULATIONS, []);
      const localMap = new Map(localCached.map(c => [c.id, c]));
      const calculations = rawCloudCalculations.map(cloudItem => {
        const localItem = localMap.get(cloudItem.id);
        if (localItem?.assembly_electronics?.length && (!cloudItem.assembly_electronics || cloudItem.assembly_electronics.length === 0)) {
          return { ...cloudItem, assembly_electronics: localItem.assembly_electronics };
        }
        return cloudItem;
      });
      writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, calculations.map(withoutStlPayload));
      return calculations;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) {
        console.warn('Не удалось загрузить расчёты из Supabase, используется локальный кэш:', error);
      }
    }
  }

  return readLocalJson<SavedCalculation[]>(STORAGE_KEYS.SAVED_CALCULATIONS, DEFAULT_SAVED_CALCULATIONS).filter(row => !row.catalog_archived);
}

export async function addSavedCalculation(
  calc: Omit<SavedCalculation, 'id' | 'created_at'>
): Promise<SavedCalculation> {
  const scope = captureStorageScope();
  const id = crypto.randomUUID();
  const newCalc: SavedCalculation = {
    ...calc,
    id,
    created_at: new Date().toISOString(),
  };
  const ownerId = getStorageScope() === 'anonymous' ? undefined : getStorageScope();
  const inventoryResult = await executeInventoryOrder({ kind: 'saveCatalogProduct', id: crypto.randomUUID(),
    occurredAt: newCalc.created_at!, product: { ...newCalc, user_id: ownerId }, expectedRevision: 0, isNew: true });
  scope.assertCurrent();
  if (inventoryResult) return inventoryResult.state.legacyProducts!.find(item => item.id === id)!;
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      let data: any = null;
      let error: any = null;

      const res = await (client as any)
        .from('saved_calculations')
        .insert(newCalc)
        .select()
        .single();
      scope.assertCurrent();
      data = res.data;
      error = res.error;

      if (error && isMissingColumnError(error, 'assembly_electronics')) {
        console.warn('Колонка assembly_electronics отсутствует в Supabase, сохраняем без неё в облако с fallback в локальный кэш.');
        const { assembly_electronics, ...calcWithoutElectronics } = newCalc;
        const retryRes = await (client as any)
          .from('saved_calculations')
          .insert(calcWithoutElectronics)
          .select()
          .single();
        scope.assertCurrent();
        if (!retryRes.error && retryRes.data) {
          data = { ...retryRes.data, assembly_electronics: newCalc.assembly_electronics };
          error = null;
        }
      }

      if (error || !data) throwDatabaseError('сохранение расчёта', error);
      const saved = { ...((data || newCalc) as SavedCalculation), ...(newCalc.assembly_electronics ? { assembly_electronics: newCalc.assembly_electronics } : {}) };
      upsertLocalItem(STORAGE_KEYS.SAVED_CALCULATIONS, withoutStlPayload(saved));
      removeSyncOperation('saved_calculations', saved.id);
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const safe = withoutStlPayload(newCalc);
  upsertLocalItem(STORAGE_KEYS.SAVED_CALCULATIONS, safe);
  enqueueSyncOperation({ entity: 'saved_calculations', action: 'upsert', id, payload: safe as unknown as Record<string, unknown> });
  return newCalc;
}

export async function updateSavedCalculation(
  calc: SavedCalculation
): Promise<SavedCalculation> {
  const scope = captureStorageScope();
  const ownerId = getStorageScope() === 'anonymous' ? undefined : getStorageScope();
  const inventoryResult = await executeInventoryOrder({ kind: 'saveCatalogProduct', id: crypto.randomUUID(),
    occurredAt: new Date().toISOString(), product: { ...calc, user_id: calc.user_id ?? ownerId },
    expectedRevision: calc.catalog_revision ?? 0, isNew: false });
  scope.assertCurrent();
  if (inventoryResult) return inventoryResult.state.legacyProducts!.find(item => item.id === calc.id)!;
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      let data: any = null;
      let error: any = null;

      const res = await (client as any)
        .from('saved_calculations')
        .upsert(calc)
        .select()
        .single();
      scope.assertCurrent();
      data = res.data;
      error = res.error;

      if (error && isMissingColumnError(error, 'assembly_electronics')) {
        console.warn('Колонка assembly_electronics отсутствует в Supabase, обновляем без неё в облаке с fallback в локальный кэш.');
        const { assembly_electronics, ...calcWithoutElectronics } = calc;
        const retryRes = await (client as any)
          .from('saved_calculations')
          .upsert(calcWithoutElectronics)
          .select()
          .single();
        scope.assertCurrent();
        if (!retryRes.error && retryRes.data) {
          data = { ...retryRes.data, assembly_electronics: calc.assembly_electronics };
          error = null;
        }
      }

      if (error || !data) throwDatabaseError('обновление расчёта', error);
      const saved = { ...((data || calc) as SavedCalculation), ...(calc.assembly_electronics ? { assembly_electronics: calc.assembly_electronics } : {}) };
      upsertLocalItem(STORAGE_KEYS.SAVED_CALCULATIONS, withoutStlPayload(saved));
      removeSyncOperation('saved_calculations', saved.id);
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const safe = withoutStlPayload(calc);
  upsertLocalItem(STORAGE_KEYS.SAVED_CALCULATIONS, safe);
  enqueueSyncOperation({ entity: 'saved_calculations', action: 'upsert', id: calc.id, payload: safe as unknown as Record<string, unknown> });
  return calc;
}

export async function deleteSavedCalculation(id: string): Promise<boolean> {
  const scope = captureStorageScope();
  const inventoryResult = await executeInventoryOrder({ kind: 'archiveCatalogProducts', id: crypto.randomUUID(),
    occurredAt: new Date().toISOString(), productIds: [id] });
  scope.assertCurrent();
  if (inventoryResult) return true;
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { error } = await (client as any)
        .from('saved_calculations')
        .delete()
        .eq('id', id);
      scope.assertCurrent();

      if (error) throwDatabaseError('удаление расчёта', error);
      deleteLocalItem<SavedCalculation>(STORAGE_KEYS.SAVED_CALCULATIONS, id);
      removeSyncOperation('saved_calculations', id);
      return true;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  deleteLocalItem<SavedCalculation>(STORAGE_KEYS.SAVED_CALCULATIONS, id);
  if (isUuid(id)) enqueueSyncOperation({ entity: 'saved_calculations', action: 'delete', id });
  return true;
}

export async function clearAllSavedCalculations(): Promise<boolean> {
  await restoreAllSavedCalculations([]);
  return true;
}

/**
 * Атомарно восстанавливает весь список сохранённых расчётов (для Undo).
 * Заменяет clearAll + addOne-by-one на единую операцию.
 */
export async function restoreAllSavedCalculations(calculations: SavedCalculation[], options: CatalogRestoreOptions = {}): Promise<void> {
  const scope = captureStorageScope();
  const inventoryResult = await executeInventoryOrder({ kind: 'restoreCatalog', id: crypto.randomUUID(),
    occurredAt: new Date().toISOString(), products: calculations, ...options });
  scope.assertCurrent();
  if (inventoryResult) return;
  assertLegacyMaintenanceSafe();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  const safeList = calculations.map(withoutStlPayload);

  if (client) {
    try {
      const { error } = await client.rpc('restore_saved_calculations_snapshot', { p_items: calculations });
      scope.assertCurrent();
      if (error) throwDatabaseError('восстановление снимка расчётов', error);
      writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, safeList);
      removeAllSyncOperations('saved_calculations');
      return;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const current = readLocalJson<SavedCalculation[]>(STORAGE_KEYS.SAVED_CALCULATIONS, []);
  const nextIds = new Set(safeList.map(item => item.id));
  current.filter(item => !nextIds.has(item.id)).forEach(item => {
    if (isUuid(item.id)) enqueueSyncOperation({ entity: 'saved_calculations', action: 'delete', id: item.id });
  });
  safeList.forEach(item => enqueueSyncOperation({
    entity: 'saved_calculations',
    action: 'upsert',
    id: item.id,
    payload: item as unknown as Record<string, unknown>,
  }));
  writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, safeList);
}

// ==========================================
// COLLECTIONS API
// ==========================================

export async function getCollections(): Promise<ProductCollection[]> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('collections')
        .select('*')
        .order('created_at', { ascending: false });
      scope.assertCurrent();

      if (error) throwDatabaseError('загрузка коллекций', error);
      const collections = (data || []) as ProductCollection[];
      writeLocalJson(STORAGE_KEYS.COLLECTIONS, collections);
      return collections;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  return readLocalJson<ProductCollection[]>(STORAGE_KEYS.COLLECTIONS, DEFAULT_COLLECTIONS);
}

export async function saveCollection(
  col: Omit<ProductCollection, 'id' | 'created_at'> & { id?: string }
): Promise<ProductCollection> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  const id = col.id || crypto.randomUUID();
  const newCol: ProductCollection = {
    ...col,
    id,
    created_at: new Date().toISOString(),
  };

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('collections')
        .upsert(newCol)
        .select()
        .single();
      scope.assertCurrent();

      if (error || !data) throwDatabaseError('сохранение коллекции', error);
      const saved = data as ProductCollection;
      upsertLocalItem(STORAGE_KEYS.COLLECTIONS, saved);
      removeSyncOperation('collections', saved.id);
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  upsertLocalItem(STORAGE_KEYS.COLLECTIONS, newCol);
  enqueueSyncOperation({ entity: 'collections', action: 'upsert', id, payload: newCol as unknown as Record<string, unknown> });
  return newCol;
}

export async function updateCollection(col: ProductCollection): Promise<ProductCollection> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('collections')
        .upsert(col)
        .select()
        .single();
      scope.assertCurrent();

      if (error || !data) throwDatabaseError('обновление коллекции', error);
      const saved = data as ProductCollection;
      upsertLocalItem(STORAGE_KEYS.COLLECTIONS, saved);
      removeSyncOperation('collections', saved.id);
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  upsertLocalItem(STORAGE_KEYS.COLLECTIONS, col);
  enqueueSyncOperation({ entity: 'collections', action: 'upsert', id: col.id, payload: col as unknown as Record<string, unknown> });
  return col;
}

export async function deleteCollection(id: string, deleteContainedProducts = false): Promise<boolean> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  const contained = (await getSavedCalculations()).filter(row => row.collection_id === id);
  scope.assertCurrent();
  if (contained.length) await restoreAllSavedCalculations(deleteContainedProducts ? [] : contained.map(row => ({
    ...row, collection_id: undefined, collection_name: undefined,
  })), { productIds: contained.map(row => row.id),
    expectedRevisions: Object.fromEntries(contained.map(row => [row.id, row.catalog_revision ?? 0])) });
  scope.assertCurrent();

  if (client) {
    try {
      const { error } = await (client as any)
        .from('collections')
        .delete()
        .eq('id', id);
      scope.assertCurrent();

      if (error) throwDatabaseError('удаление коллекции', error);
      deleteLocalItem<ProductCollection>(STORAGE_KEYS.COLLECTIONS, id);
      removeSyncOperation('collections', id);
      return true;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  deleteLocalItem<ProductCollection>(STORAGE_KEYS.COLLECTIONS, id);
  if (isUuid(id)) enqueueSyncOperation({ entity: 'collections', action: 'delete', id });
  return true;
}

export async function clearAllCollections(): Promise<boolean> {
  await restoreAllCollections([]);
  return true;
}

export async function restoreAllCollections(collections: ProductCollection[]): Promise<void> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  if (client) {
    try {
      const { error } = await client.rpc('restore_collections_snapshot', { p_items: collections });
      scope.assertCurrent();
      if (error) throwDatabaseError('восстановление снимка коллекций', error);
      writeLocalJson(STORAGE_KEYS.COLLECTIONS, collections);
      removeAllSyncOperations('collections');
      return;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const current = readLocalJson<ProductCollection[]>(STORAGE_KEYS.COLLECTIONS, []);
  const nextIds = new Set(collections.map(item => item.id));
  current.filter(item => !nextIds.has(item.id)).forEach(item => {
    if (isUuid(item.id)) enqueueSyncOperation({ entity: 'collections', action: 'delete', id: item.id });
  });
  collections.forEach(item => enqueueSyncOperation({
    entity: 'collections', action: 'upsert', id: item.id, payload: item as unknown as Record<string, unknown>,
  }));
  writeLocalJson(STORAGE_KEYS.COLLECTIONS, collections);
}

export interface OrderRestoreOptions {
  orderIds: string[];
  expectedRevisions: Record<string, number>;
  activeItemIds?: Record<string, string[]>;
}

/** Targeted metadata Undo preserves current allocations, production and unrelated orders. */
export async function restoreAllOrders(orders: Order[], options?: OrderRestoreOptions): Promise<void> {
  const scope = captureStorageScope();
  if (options) {
    const view = await executeInventoryOrder({ kind: 'restoreBusinessOrders', id: crypto.randomUUID(),
      occurredAt: new Date().toISOString(), orders: orders.map(({ items: _items, ...order }) => order), ...options });
    scope.assertCurrent();
    if (view) return;
    throw new Error('Для безопасной отмены загрузите актуальный складской учёт. Изменения сохранены.');
  }
  const repository = inventoryOrderRepository();
  if (repository) {
    const state = repository.inspect().state;
    if (state.orderItems.some(item => item.cost_provenance !== 'legacy' || item.archived)
      || state.legacyOrders?.some(order => order.order_revision !== undefined || order.order_archived)) {
      throw new Error('Отмена требует списка изменённых заказов и их актуальных ревизий. История производства сохранена.');
    }
  }
  const inventoryResult = await executeInventoryOrder({ kind: 'restoreLegacyOrders', id: crypto.randomUUID(),
    occurredAt: new Date().toISOString(), orders });
  scope.assertCurrent();
  if (inventoryResult) return;
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  if (client) {
    try {
      const { error } = await client.rpc('restore_orders_snapshot', { p_orders: orders });
      scope.assertCurrent();
      if (error) throwDatabaseError('восстановление снимка заказов', error);
      writeLocalJson(STORAGE_KEYS.ORDERS, orders);
      removeAllSyncOperations('orders');
      return;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  const currentOrders = readLocalJson<Order[]>(STORAGE_KEYS.ORDERS, []);
  restoreLocalInventorySnapshot(currentOrders, orders);
  writeLocalJson(STORAGE_KEYS.ORDERS, orders);

  const snapshotIds = new Set(orders.map(order => order.id));
  for (const current of currentOrders) {
    if (!snapshotIds.has(current.id)) {
      enqueueSyncOperation({ entity: 'orders', action: 'delete', id: current.id });
    }
  }
  for (const order of orders) {
    enqueueSyncOperation({ entity: 'orders', action: 'upsert', id: order.id, payload: order as unknown as Record<string, unknown> });
  }
}

// ==========================================
// ORDERS API
// ==========================================

function inventoryOrderRepository() {
  if (typeof window === 'undefined') return null;
  const ownerId = getStorageScope();
  const loaded = loadFoundationState(window.localStorage, ownerId);
  if (loaded.status !== 'ready') throw new Error('Складской кэш недоступен; изменение заказов отменено.');
  if (loaded.state.legacyOrders === undefined) return null;
  return createInventoryRepository({ ownerId, storage: window.localStorage, lock: inventoryBrowserLock,
    transport: isUuid(ownerId) ? createInventoryTransport(ownerId, drainLegacySyncQueue) : undefined });
}

async function executeInventoryOrder(command: BusinessCommand) {
  const scope = captureStorageScope();
  let repository = inventoryOrderRepository();
  if (!repository && (isCatalogCommand(command) || isBusinessOrderCommand(command)) && typeof window !== 'undefined' && getStorageScope() !== 'anonymous') {
    const ownerId = getStorageScope();
    repository = createInventoryRepository({ ownerId, storage: window.localStorage, lock: inventoryBrowserLock,
      transport: isUuid(ownerId) ? createInventoryTransport(ownerId, drainLegacySyncQueue) : undefined });
    const view = await repository.load(readLocalJson<Filament[]>(STORAGE_KEYS.FILAMENTS, []),
      readLocalJson<SavedCalculation[]>(STORAGE_KEYS.SAVED_CALCULATIONS, []), readLocalJson<Order[]>(STORAGE_KEYS.ORDERS, []));
    scope.assertCurrent();
    window.dispatchEvent(new CustomEvent('business_inventory_updated', { detail: view }));
  }
  if (!repository) return null;
  const view = await repository.execute(command);
  scope.assertCurrent();
  window.dispatchEvent(new CustomEvent('business_inventory_updated', { detail: view }));
  if (isCatalogCommand(command) && view.syncError?.includes('BUSINESS_CATALOG_REVISION_CONFLICT')) {
    throw new Error(view.syncError);
  }
  if (isBusinessOrderCommand(command) && view.syncError?.includes('BUSINESS_ORDER_REVISION_CONFLICT')) {
    throw new Error(view.syncError);
  }
  return view;
}

export async function getOrders(): Promise<Order[]> {
  const scope = captureStorageScope();
  const inventory = inventoryOrderRepository();
  if (inventory) return projectInventoryOrders(inventory.inspect().state, []);
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });
      scope.assertCurrent();

      if (error) throwDatabaseError('загрузка заказов', error);
      const orders = (data || []) as Order[];
      writeLocalJson(STORAGE_KEYS.ORDERS, orders);
      return orders.filter(order => !order.order_archived);
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  return readLocalJson<Order[]>(STORAGE_KEYS.ORDERS, DEFAULT_ORDERS).filter(order => !order.order_archived);
}

function restoreLocalInventorySnapshot(currentOrders: Order[], nextOrders: Order[]): void {
  const calculations = readLocalJson<SavedCalculation[]>(STORAGE_KEYS.SAVED_CALCULATIONS, []);
  if (calculations.length === 0) return;

  const stockByProduct = new Map(calculations.map(product => [product.id, product.stock_quantity || 0]));
  for (const order of currentOrders) {
    if (order.type === 'income' && order.product_id) {
      stockByProduct.set(order.product_id, (stockByProduct.get(order.product_id) || 0) + Math.max(0, order.quantity || 0));
    }
  }
  for (const order of nextOrders) {
    if (order.type === 'income' && order.product_id) {
      const available = stockByProduct.get(order.product_id) || 0;
      const required = Math.max(0, order.quantity || 0);
      if (available < required) throw new Error(`Недостаточно товара «${order.title}» для восстановления заказа`);
      stockByProduct.set(order.product_id, available - required);
    }
  }

  writeLocalJson(
    STORAGE_KEYS.SAVED_CALCULATIONS,
    calculations.map(product => ({ ...product, stock_quantity: stockByProduct.get(product.id) ?? product.stock_quantity }))
  );
}

function applyLocalInventoryChange(previous: Order | undefined, next: Order | undefined, enforceAvailability = true): void {
  const calculations = readLocalJson<SavedCalculation[]>(STORAGE_KEYS.SAVED_CALCULATIONS, []);
  if (calculations.length === 0) {
    if (enforceAvailability && next?.type === 'income' && next.product_id) {
      throw new Error('Связанный товар не найден в локальном каталоге');
    }
    return;
  }

  const updated = calculations.map(product => ({ ...product }));
  if (previous?.type === 'income' && previous.product_id) {
    const product = updated.find(item => item.id === previous.product_id);
    if (product) product.stock_quantity = (product.stock_quantity || 0) + Math.max(0, previous.quantity || 0);
  }
  if (next?.type === 'income' && next.product_id) {
    const product = updated.find(item => item.id === next.product_id);
    if (!product) {
      if (enforceAvailability) throw new Error('Связанный товар не найден в локальном каталоге');
      writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, updated);
      return;
    }
    const required = Math.max(0, next.quantity || 0);
    const available = product.stock_quantity || 0;
    product.stock_quantity = Math.max(0, available - required);
  }
  writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, updated);
}

export async function saveOrder(order: Omit<Order, 'id'> & { id?: string }): Promise<Order> {
  const scope = captureStorageScope();
  const { items: submittedItems, ...head } = order;
  const ownerId = getStorageScope();
  const inventoryOrder = { ...head, user_id: head.user_id ?? ownerId, id: order.id || crypto.randomUUID(),
    created_at: order.created_at || new Date().toISOString() } as Order;
  const loaded = typeof window === 'undefined' ? null : loadFoundationState(window.localStorage, ownerId);
  const previous = (loaded?.status === 'ready' ? loaded.state.legacyOrders?.find(row => row.id === inventoryOrder.id) : undefined)
    ?? readLocalJson<Order[]>(STORAGE_KEYS.ORDERS, []).find(row => row.id === inventoryOrder.id);
  const occurredAt = new Date().toISOString();
  let items = submittedItems;
  if (inventoryOrder.type === 'income' && !items && !previous) {
    items = backfillLegacyOrderItems([inventoryOrder], [], ownerId);
    const products = loaded?.status === 'ready' ? loaded.state.legacyProducts
      ?? readLocalJson<SavedCalculation[]>(STORAGE_KEYS.SAVED_CALCULATIONS, []) : [];
    const product = products?.find(row => row.id === inventoryOrder.product_id);
    if (product && loaded?.status === 'ready') {
      const recipe = createProductionRecipe(product, loaded.state, products ?? [],
        readLocalJson<Filament[]>(STORAGE_KEYS.FILAMENTS, []), readLocalJson<Printer[]>(STORAGE_KEYS.PRINTERS, []),
        readLocalJson<Settings | null>(STORAGE_KEYS.SETTINGS, null));
      items = items.map(item => ({ ...item, snapshot: { ...item.snapshot, recipe } }));
    }
  }
  const normalizedItems = items?.map(item => ({ ...item, user_id: inventoryOrder.user_id!,
    order_id: inventoryOrder.id, source_order_id: inventoryOrder.id,
    created_at: item.created_at || occurredAt }));
  const inventoryResult = await executeInventoryOrder({ kind: 'saveBusinessOrder', id: crypto.randomUUID(),
    occurredAt, order: inventoryOrder, ...(normalizedItems ? { items: normalizedItems } : {}),
    expectedRevision: order.order_revision ?? 0, isNew: !previous });
  scope.assertCurrent();
  if (inventoryResult) return projectInventoryOrders(inventoryResult.state, []).find(item => item.id === inventoryOrder.id)!;
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  const id = order.id || crypto.randomUUID();
  const cachedOrders = readLocalJson<Order[]>(STORAGE_KEYS.ORDERS, []);
  const previousOrder = cachedOrders.find(item => item.id === id);

  let order_number = order.order_number;
  const created_at = order.created_at || new Date().toISOString();

  if (client) {
    try {
      const payload = { ...order, id, created_at };
      const { data, error } = await client.rpc('save_order_with_inventory', { p_order: payload });
      scope.assertCurrent();
      if (error) throwDatabaseError('сохранение заказа', error);
      const saved = data as unknown as Order;
      applyLocalInventoryChange(previousOrder, saved, false);
      const updated = cachedOrders.filter(item => item.id !== id && item.id !== saved.id);
      updated.unshift(saved);
      writeLocalJson(STORAGE_KEYS.ORDERS, updated);
      removeSyncOperation('orders', saved.id);
      return saved;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  if (!order_number) {
    const maxNum = cachedOrders.reduce((max, item) => Math.max(max, item.order_number || 0), 1000);
    order_number = maxNum + 1;
  }
  const newOrder = { ...order, id, created_at, order_number } as Order;
  applyLocalInventoryChange(previousOrder, newOrder);
  const updated = cachedOrders.map(item => item.id === id ? newOrder : item);
  if (!cachedOrders.some(item => item.id === id)) updated.unshift(newOrder);
  writeLocalJson(STORAGE_KEYS.ORDERS, updated);
  enqueueSyncOperation({ entity: 'orders', action: 'upsert', id, payload: newOrder as unknown as Record<string, unknown> });
  return newOrder;
}

export async function deleteOrder(id: string): Promise<boolean> {
  return deleteOrders([id]);
}

export async function deleteOrders(ids: string[]): Promise<boolean> {
  const scope = captureStorageScope();
  if (ids.length === 0) return true;
  const inventoryResult = await executeInventoryOrder({ kind: 'archiveBusinessOrders', id: crypto.randomUUID(),
    occurredAt: new Date().toISOString(), orderIds: ids });
  scope.assertCurrent();
  if (inventoryResult) return true;
  const cloudIds = ids.filter(isUuid);
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  const cached = readLocalJson<Order[]>(STORAGE_KEYS.ORDERS, []);
  const deletedOrders = cached.filter(order => ids.includes(order.id));

  if (client && cloudIds.length > 0) {
    try {
      const { error } = await client.rpc('delete_orders_atomic', { p_ids: cloudIds });
      scope.assertCurrent();
      if (error) throwDatabaseError('удаление заказов', error);
      for (const order of deletedOrders) applyLocalInventoryChange(order, undefined, false);
      writeLocalJson(STORAGE_KEYS.ORDERS, cached.filter(order => !ids.includes(order.id)));
      for (const id of ids) removeSyncOperation('orders', id);
      return true;
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
    }
  }

  for (const order of deletedOrders) applyLocalInventoryChange(order, undefined);
  writeLocalJson(STORAGE_KEYS.ORDERS, cached.filter(order => !ids.includes(order.id)));
  for (const id of cloudIds) enqueueSyncOperation({ entity: 'orders', action: 'delete', id });
  return true;
}

// ==========================================
// DATABASE CLEANUP & RANDOM SEED API
// ==========================================

/**
 * Полностью удаляет все данные из всех таблиц (orders, saved_calculations, settings, filaments, printers)
 * как в Supabase (если подключен и авторизован), так и в LocalStorage.
 */
type DatabaseClient = {
  from: (table: string) => any;
  rpc?: (functionName: string, args?: Record<string, unknown>) => Promise<{ error?: unknown } | null | undefined>;
  auth?: { getUser?: () => Promise<{ data?: { user?: { id: string } | null }; error?: unknown }> };
};

function requireSupabaseSuccess(operation: string, response: { error?: unknown } | null | undefined): void {
  if (response?.error) throwDatabaseError(operation, response.error);
}

async function applyAtomicCloudSnapshot(
  client: DatabaseClient,
  snapshot: Record<string, unknown>,
  operation: string,
): Promise<void> {
  if (!client.rpc) {
    throw new DatabaseOperationError(`${operation}: отсутствует RPC restore_database_snapshot`);
  }
  const response = await client.rpc('restore_database_snapshot', { p_snapshot: snapshot });
  if ((response?.error as { code?: string } | undefined)?.code === 'PGRST202') {
    throw new Error('Облачное восстановление требует обновления базы. Данные и локальный кэш сохранены.');
  }
  requireSupabaseSuccess(operation, response);
}

function clearLocalDatabaseTables(): void {
  if (typeof window === 'undefined') return;
  writeLocalJson(STORAGE_KEYS.FILAMENTS, []);
  writeLocalJson(STORAGE_KEYS.PRINTERS, []);
  writeLocalJson(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, []);
  writeLocalJson(STORAGE_KEYS.ORDERS, []);
  writeLocalJson(STORAGE_KEYS.COLLECTIONS, []);
  writeLocalJson(STORAGE_KEYS.MONTHLY_GOALS, DEFAULT_MONTHLY_GOALS_CONFIG);
  writeLocalJson(STORAGE_KEYS.SYNC_QUEUE, []);
}

function maintenanceDefaults(): DataBackupSnapshot {
  return { filaments: [], printers: [], settings: DEFAULT_SETTINGS, savedCalculations: [], collections: [], orders: [],
    monthlyGoals: DEFAULT_MONTHLY_GOALS_CONFIG };
}

export function exportCompleteDataBackup() {
  return exportBusinessBackup(maintenanceDefaults());
}

function hasBusinessCache(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(foundationStorageKey(getStorageScope())) !== null;
}

function maintenanceRows(snapshot: ParsedDataBackup): Record<string, unknown> {
  return { printers: (snapshot.printers ?? []).map(item => toPrinterRow(item)),
    filaments: (snapshot.filaments ?? []).map(item => toFilamentRow(item)),
    settings: snapshot.settings ? [toSettingsRow(snapshot.settings)] : [],
    collections: (snapshot.collections ?? []).map(item => toCollectionRow(item)),
    saved_calculations: (snapshot.savedCalculations ?? []).map(item => ({ ...toSavedCalculationRow(item),
      catalog_revision: item.catalog_revision ?? 0, catalog_archived: item.catalog_archived ?? false })),
    orders: (snapshot.orders ?? []).map(item => ({ ...toOrderRow(item),
      order_revision: item.order_revision ?? 0, order_archived: item.order_archived ?? false })),
    monthly_goals: toMonthlyGoalRows(snapshot.monthlyGoals ?? DEFAULT_MONTHLY_GOALS_CONFIG) };
}

async function replaceModernSnapshot(snapshot: ParsedDataBackup, client: DatabaseClient | null): Promise<void> {
  const scope = captureStorageScope();
  await inventoryBrowserLock(foundationStorageKey(scope.owner), async () => {
    scope.assertCurrent();
    await replaceBusinessSnapshot(snapshot, maintenanceRows(snapshot), maintenanceDefaults(), client?.rpc ? { rpc: client.rpc.bind(client) } : null);
  });
}

/** Legacy snapshots do not carry the inventory ledger. Never silently mix generations. */
export function assertLegacyMaintenanceSafe(): void {
  if (typeof window === 'undefined') return;
  const loaded = loadFoundationState(window.localStorage, getStorageScope());
  const state = loaded.state;
  const pending = (state as typeof state & { pendingInventory?: unknown[] }).pendingInventory;
  if (loaded.status !== 'ready' || state.variants.length || state.finishedBalances.length ||
    state.projects.length || state.orderItems.length || state.manufacturers.length || state.materialTypes.length || state.materialLines.length
    || state.legacyOrders?.length || pending?.length) {
    throw new Error('Эта операция не поддерживает складскую историю. Данные сохранены; требуется полная резервная копия со складом.');
  }
}

/** Clears cloud tables first, then makes local caches and the sync queue empty. */
export async function clearAllDatabaseTablesWithClient(client: DatabaseClient | null): Promise<void> {
  const scope = captureStorageScope();
  if (hasBusinessCache()) {
    const snapshot = parseDataBackup(createDataBackup(maintenanceDefaults(), emptyFoundationState(getStorageScope())), getStorageScope());
    await replaceModernSnapshot(snapshot, client);
    scope.assertCurrent();
    return;
  }
  assertLegacyMaintenanceSafe();
  if (client) {
    await applyAtomicCloudSnapshot(client, {
      monthly_goals: [],
      orders: [],
      saved_calculations: [],
      collections: [],
      settings: [],
      filaments: [],
      printers: [],
    }, 'атомарная очистка базы');
    scope.assertCurrent();
  }
  clearLocalDatabaseTables();
}

export async function clearAllDatabaseTables(): Promise<void> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  await clearAllDatabaseTablesWithClient(client);
  scope.assertCurrent();
}

/**
 * Очищает все таблицы и заполняет базу случайно сгенерированными реалистичными данными.
 */
function writeSeedToLocalStorage(seedData: SeedDataResult): void {
  if (typeof window === 'undefined') return;
  writeLocalJson(STORAGE_KEYS.PRINTERS, seedData.printers);
  writeLocalJson(STORAGE_KEYS.FILAMENTS, seedData.filaments);
  writeLocalJson(STORAGE_KEYS.SETTINGS, seedData.settings);
  writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, seedData.savedCalculations.map(withoutStlPayload));
  writeLocalJson(STORAGE_KEYS.ORDERS, seedData.orders);
  writeLocalJson(STORAGE_KEYS.COLLECTIONS, seedData.collections || []);
  writeLocalJson(STORAGE_KEYS.MONTHLY_GOALS, DEFAULT_MONTHLY_GOALS_CONFIG);
  writeLocalJson(STORAGE_KEYS.SYNC_QUEUE, []);
}

/** Restores generated data without changing local caches until every cloud write has succeeded. */
export async function resetAndSeedDatabaseWithClient(seedData: SeedDataResult, client: DatabaseClient | null): Promise<SeedDataResult> {
  const scope = captureStorageScope();
  if (hasBusinessCache()) {
    const snapshot = parseDataBackup(createDataBackup({ ...seedData, collections: seedData.collections ?? [],
      monthlyGoals: DEFAULT_MONTHLY_GOALS_CONFIG }));
    await replaceModernSnapshot(snapshot, client);
    scope.assertCurrent();
    return seedData;
  }
  assertLegacyMaintenanceSafe();
  if (client) {
    await applyAtomicCloudSnapshot(client, {
      printers: seedData.printers.map(item => toPrinterRow(item)),
      filaments: seedData.filaments.map(item => toFilamentRow(item)),
      settings: [toSettingsRow(seedData.settings)],
      collections: (seedData.collections || []).map(item => toCollectionRow(item)),
      saved_calculations: seedData.savedCalculations.map(item => toSavedCalculationRow(item)),
      orders: seedData.orders.map(item => toOrderRow(item)),
      monthly_goals: [],
    }, 'атомарная очистка и заполнение базы');
    scope.assertCurrent();
  }
  writeSeedToLocalStorage(seedData);
  return seedData;
}

export async function resetAndSeedDatabase(customSeed?: SeedDataResult): Promise<SeedDataResult> {
  if (process.env.NODE_ENV !== 'development') throw new Error('Демо-данные доступны в режиме разработки.');
  const scope = captureStorageScope();
  const seedData = customSeed || generateRandomSeedData();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  return resetAndSeedDatabaseWithClient(seedData, client);
}

export const clearAllData = clearAllDatabaseTables;
export const seedRandomData = resetAndSeedDatabase;

// ==========================================
// MONTHLY GOALS API
// ==========================================

export type GoalTargetType = 'profit' | 'income';

export interface MonthlyGoalsConfig {
  defaultGoal: number;
  targetType: GoalTargetType;
  monthlyGoals: Record<string, number>;
}

export const DEFAULT_MONTHLY_GOALS_CONFIG: MonthlyGoalsConfig = {
  defaultGoal: 0,
  targetType: 'profit',
  monthlyGoals: {},
};

export async function getMonthlyGoalsConfig(): Promise<MonthlyGoalsConfig> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  if (client) {
    try {
      const { data, error } = await (client as any)
        .from('monthly_goals')
        .select('*');
      scope.assertCurrent();

      if (!error && data) {
        let defaultGoal = 0;
        const monthlyGoals: Record<string, number> = {};

        data.forEach((row: any) => {
          const amt = Number(row.target_amount) || 0;
          if (row.month_key === 'default') {
            defaultGoal = amt;
          } else if (row.month_key) {
            monthlyGoals[row.month_key] = amt;
          }
        });

        const config: MonthlyGoalsConfig = {
          defaultGoal,
          targetType: 'profit',
          monthlyGoals,
        };

        if (typeof window !== 'undefined') {
          localStorage.setItem(STORAGE_KEYS.MONTHLY_GOALS, JSON.stringify(config));
        }
        return config;
      }
      console.warn('Ошибка получения целей из Supabase, используем кэш:', error);
   } catch (e) {
      console.error('Ошибка соединения с Supabase при получении целей:', e);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MONTHLY_GOALS);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          defaultGoal: typeof parsed.defaultGoal === 'number' && parsed.defaultGoal >= 0 ? parsed.defaultGoal : 0,
          targetType: 'profit',
          monthlyGoals: parsed.monthlyGoals && typeof parsed.monthlyGoals === 'object' ? parsed.monthlyGoals : {},
        };
      }
   } catch (err) {
      console.error('Ошибка чтения целей из localStorage:', err);
    }
  }
  return DEFAULT_MONTHLY_GOALS_CONFIG;
}

export function getCachedMonthlyGoalsConfig(): MonthlyGoalsConfig {
  if (typeof window === 'undefined') return DEFAULT_MONTHLY_GOALS_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MONTHLY_GOALS);
    if (!raw) return DEFAULT_MONTHLY_GOALS_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      defaultGoal: typeof parsed.defaultGoal === 'number' && parsed.defaultGoal >= 0 ? parsed.defaultGoal : 0,
      targetType: 'profit',
      monthlyGoals: parsed.monthlyGoals && typeof parsed.monthlyGoals === 'object' ? parsed.monthlyGoals : {},
    };
 } catch {
    return DEFAULT_MONTHLY_GOALS_CONFIG;
  }
}

export async function saveMonthlyGoal(monthKey: string, targetAmount: number): Promise<void> {
  const scope = captureStorageScope();
  const cleanAmount = Math.max(0, Number(targetAmount) || 0);
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();

  if (client) {
    try {
      const { error } = await (client as any)
        .from('monthly_goals')
        .upsert(
          {
            month_key: monthKey,
            target_amount: cleanAmount,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,month_key' }
        );
      scope.assertCurrent();
      if (error) throwDatabaseError('сохранение месячной цели', error);
      removeSyncOperation('monthly_goals', monthKey);
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
      enqueueSyncOperation({
        entity: 'monthly_goals',
        action: 'upsert',
        id: monthKey,
        payload: { month_key: monthKey, target_amount: cleanAmount, updated_at: new Date().toISOString() },
      });
    }
  } else {
    enqueueSyncOperation({
      entity: 'monthly_goals',
      action: 'upsert',
      id: monthKey,
      payload: { month_key: monthKey, target_amount: cleanAmount, updated_at: new Date().toISOString() },
    });
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MONTHLY_GOALS);
      const current = raw ? JSON.parse(raw) : { defaultGoal: 0, targetType: 'profit', monthlyGoals: {} };
      if (monthKey === 'default') {
        current.defaultGoal = cleanAmount;
      } else {
        current.monthlyGoals = current.monthlyGoals || {};
        current.monthlyGoals[monthKey] = cleanAmount;
      }
      localStorage.setItem(STORAGE_KEYS.MONTHLY_GOALS, JSON.stringify(current));
      window.dispatchEvent(new Event('monthly_goals_updated'));
   } catch (err) {
      console.error('Ошибка сохранения цели в localStorage:', err);
    }
  }
}

export async function saveMonthlyGoalsConfig(config: MonthlyGoalsConfig): Promise<void> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  const rows = [
    { month_key: 'default', target_amount: config.defaultGoal, updated_at: new Date().toISOString() },
    ...Object.entries(config.monthlyGoals || {}).map(([monthKey, amount]) => ({
      month_key: monthKey,
      target_amount: amount,
      updated_at: new Date().toISOString(),
    })),
  ];

  if (client) {
    try {
      const { error } = await (client as any)
        .from('monthly_goals')
        .upsert(rows, { onConflict: 'user_id,month_key' });
      scope.assertCurrent();
      if (error) throwDatabaseError('сохранение конфигурации целей', error);
      rows.forEach(row => removeSyncOperation('monthly_goals', row.month_key));
    } catch (error) {
      scope.assertCurrent();
      if (!isOfflineFailure(error)) throw error;
      rows.forEach(row => enqueueSyncOperation({
        entity: 'monthly_goals',
        action: 'upsert',
        id: row.month_key,
        payload: row,
      }));
    }
  } else {
    rows.forEach(row => enqueueSyncOperation({ entity: 'monthly_goals', action: 'upsert', id: row.month_key, payload: row }));
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEYS.MONTHLY_GOALS, JSON.stringify(config));
      window.dispatchEvent(new Event('monthly_goals_updated'));
   } catch (err) {
      console.error('Ошибка сохранения целей в localStorage:', err);
    }
  }
}

function toMonthlyGoalRows(config: MonthlyGoalsConfig) {
  const updatedAt = new Date().toISOString();
  return [
    { month_key: 'default', target_amount: config.defaultGoal, updated_at: updatedAt },
    ...Object.entries(config.monthlyGoals).map(([monthKey, amount]) => ({
      month_key: monthKey,
      target_amount: amount,
      updated_at: updatedAt,
    })),
  ];
}

function toFilamentRow(item: Filament, userId?: string): Record<string, unknown> {
  return {
    id: item.id,
    ...(userId ? { user_id: userId } : {}),
    ...(item.created_at ? { created_at: item.created_at } : {}),
    name: item.name,
    weight_g: item.weight_g,
    price: item.price,
    ...(item.color !== undefined ? { color: item.color } : {}),
  };
}

function toPrinterRow(item: Printer, userId?: string): Record<string, unknown> {
  return {
    id: item.id,
    ...(userId ? { user_id: userId } : {}),
    ...(item.created_at ? { created_at: item.created_at } : {}),
    name: item.name,
    power_w: item.power_w,
    price: item.price,
    lifespan_hours: item.lifespan_hours,
    ...(item.color !== undefined ? { color: item.color } : {}),
  };
}

function toSettingsRow(settings: Settings, userId?: string): Record<string, unknown> {
  return {
    ...(userId ? { user_id: userId } : {}),
    ...(settings.updated_at ? { updated_at: settings.updated_at } : {}),
    currency: settings.currency,
    electricity_rate: settings.electricity_rate,
    default_printer_id: settings.default_printer_id,
    labor_rate_per_hour: settings.labor_rate_per_hour,
    labor_time_minutes: settings.labor_time_minutes,
    ...(settings.is_owner_labor_default !== undefined ? { is_owner_labor_default: settings.is_owner_labor_default } : {}),
    ...(settings.is_labor_per_unit_default !== undefined ? { is_labor_per_unit_default: settings.is_labor_per_unit_default } : {}),
    ...(settings.min_order_price !== undefined ? { min_order_price: settings.min_order_price } : {}),
    ...(settings.enable_material_difficulty !== undefined ? { enable_material_difficulty: settings.enable_material_difficulty } : {}),
    ...(settings.material_multipliers !== undefined ? { material_multipliers: settings.material_multipliers } : {}),
    default_markup_percent: settings.default_markup_percent,
    default_defect_percent: settings.default_defect_percent,
    ...(settings.default_discount_percent !== undefined ? { default_discount_percent: settings.default_discount_percent } : {}),
    ...(settings.default_urgency_percent !== undefined ? { default_urgency_percent: settings.default_urgency_percent } : {}),
  };
}

function toCollectionRow(item: ProductCollection, userId?: string): Record<string, unknown> {
  return {
    id: item.id,
    ...(userId ? { user_id: userId } : {}),
    ...(item.created_at ? { created_at: item.created_at } : {}),
    name: item.name,
    ...(item.category !== undefined ? { category: item.category } : {}),
    ...(item.tags !== undefined ? { tags: item.tags } : {}),
    ...(item.description !== undefined ? { description: item.description } : {}),
    ...(item.color !== undefined ? { color: item.color } : {}),
  };
}

function toSavedCalculationRow(item: SavedCalculation, userId?: string): Record<string, unknown> {
  const columns = [
    'id', 'created_at', 'name', 'type', 'filament_name', 'filament_color', 'printer_name',
    'weight_g', 'hours', 'minutes', 'quantity', 'base_cost', 'final_price', 'filament_id',
    'printer_id', 'labor_minutes', 'labor_rate_per_hour', 'is_owner_labor', 'is_labor_per_unit',
    'markup_percent', 'defect_percent', 'collection_id', 'collection_name', 'assembly_parts',
    'assembly_hardware', 'assembly_electronics', 'assembly_labor_minutes', 'assembly_labor_cost', 'custom_cost_items',
    'discount_percent', 'discount_amount', 'urgency_percent', 'urgency_amount', 'category', 'tags',
    'stock_quantity', 'stl_url', 'stl_file_name', 'stl_file_data',
    'catalog_revision', 'catalog_archived', 'calculation_snapshot', 'agreed_price',
  ] as const;
  const row = Object.fromEntries(columns.filter(column => item[column] !== undefined).map(column => [column, item[column]]));
  if (userId) row.user_id = userId;
  return row;
}

function toOrderRow(item: Order, userId?: string): Record<string, unknown> {
  const columns = [
    'id', 'created_at', 'order_number', 'date', 'type', 'title', 'quantity', 'base_amount',
    'urgency_type', 'urgency_percent', 'urgency_amount', 'discount_type', 'discount_percent',
    'discount_amount', 'amount', 'cost', 'cost_items', 'payments', 'payment', 'client', 'client_name',
    'contact', 'contacts', 'deadline', 'status', 'notes', 'product_id', 'agreed_price', 'order_revision', 'order_archived',
  ] as const;
  const row = Object.fromEntries(columns.filter(column => item[column] !== undefined).map(column => [column, item[column]]));
  if (userId) row.user_id = userId;
  return row;
}

function toMonthlyGoalRowsForUser(config: MonthlyGoalsConfig, userId?: string): Record<string, unknown>[] {
  return toMonthlyGoalRows(config).map(row => userId ? { ...row, user_id: userId } : row);
}

async function restoreCloudDatabaseSnapshot(client: DatabaseClient, snapshot: ParsedDataBackup): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (snapshot.filaments !== undefined) payload.filaments = snapshot.filaments.map(item => toFilamentRow(item));
  if (snapshot.printers !== undefined) payload.printers = snapshot.printers.map(item => toPrinterRow(item));
  if (snapshot.settings !== undefined) payload.settings = snapshot.settings === null ? [] : [toSettingsRow(snapshot.settings)];
  if (snapshot.collections !== undefined) payload.collections = snapshot.collections.map(item => toCollectionRow(item));
  if (snapshot.savedCalculations !== undefined) {
    payload.saved_calculations = snapshot.savedCalculations.map(item => toSavedCalculationRow(item));
  }
  if (snapshot.orders !== undefined) payload.orders = snapshot.orders.map(item => toOrderRow(item));
  if (snapshot.monthlyGoals !== undefined) payload.monthly_goals = toMonthlyGoalRowsForUser(snapshot.monthlyGoals);
  await applyAtomicCloudSnapshot(client, payload, 'атомарное восстановление снимка базы');
}

function writeRestoredSnapshotToLocalStorage(snapshot: ParsedDataBackup): void {
  if (typeof window === 'undefined') return;
  if (snapshot.filaments !== undefined) writeLocalJson(STORAGE_KEYS.FILAMENTS, snapshot.filaments);
  if (snapshot.printers !== undefined) writeLocalJson(STORAGE_KEYS.PRINTERS, snapshot.printers);
  if (snapshot.settings !== undefined) writeLocalJson(STORAGE_KEYS.SETTINGS, snapshot.settings);
  if (snapshot.savedCalculations !== undefined) writeLocalJson(STORAGE_KEYS.SAVED_CALCULATIONS, snapshot.savedCalculations.map(withoutStlPayload));
  if (snapshot.collections !== undefined) writeLocalJson(STORAGE_KEYS.COLLECTIONS, snapshot.collections);
  // V1 did not contain orders or monthly goals: their absence preserves existing data.
  if (snapshot.orders !== undefined) writeLocalJson(STORAGE_KEYS.ORDERS, snapshot.orders);
  if (snapshot.monthlyGoals !== undefined) writeLocalJson(STORAGE_KEYS.MONTHLY_GOALS, snapshot.monthlyGoals);
  writeLocalJson(STORAGE_KEYS.SYNC_QUEUE, []);
}

/** Validates the complete backup before touching cloud or local storage. */
export async function restoreDatabaseSnapshotWithClient(input: unknown, client: DatabaseClient | null): Promise<ParsedDataBackup> {
  const scope = captureStorageScope();
  const snapshot = parseDataBackup(input, getStorageScope());
  if (snapshot.version === 3) {
    await replaceModernSnapshot(snapshot, client);
    scope.assertCurrent();
    return snapshot;
  }
  assertLegacyMaintenanceSafe();
  if (client) await restoreCloudDatabaseSnapshot(client, snapshot);
  scope.assertCurrent();
  writeRestoredSnapshotToLocalStorage(snapshot);
  return snapshot;
}

export async function restoreDatabaseSnapshot(snapshot: unknown): Promise<void> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  await restoreDatabaseSnapshotWithClient(snapshot, client);
  scope.assertCurrent();
}

// ==========================================
// OFFLINE-TO-ONLINE AUTO SYNCHRONIZATION API
// ==========================================

export interface SyncDataResult {
  settings: Settings;
  filaments: Filament[];
  printers: Printer[];
  savedCalculations: SavedCalculation[];
  collections: ProductCollection[];
  orders: Order[];
  goals: MonthlyGoalsConfig;
}

/**
 * Автоматическая фоновая синхронизация данных из локального хранилища в облако.
 * Вызывается при восстановлении интернет-соединения.
 */
export async function syncLocalStorageToSupabase(): Promise<SyncDataResult | null> {
  if (typeof window === 'undefined') return null;
  const scope = captureStorageScope();
  return inventoryBrowserLock(foundationStorageKey(scope.owner), async () => {
    if (!scope.isCurrent()) return null;
    return syncLegacyDataUnlocked();
  });
}

/** Caller holds the inventory owner lock; never acquire it recursively here. */
export async function drainLegacySyncQueue(): Promise<void> {
  const scope = captureStorageScope();
  const client = await getAuthenticatedSupabaseClient();
  scope.assertCurrent();
  if (!client || typeof window === 'undefined') throw new Error('Нет соединения для синхронизации прежней очереди.');
    const { data: authData, error: authError } = await client.auth.getUser();
    scope.assertCurrent();
    if (authError || !authData.user) throwDatabaseError('авторизация синхронизации', authError);

    // Реплицируем только реальные локальные изменения. Снимки кэша не отправляются
    // целиком, поэтому устаревший браузер не может затереть свежие облачные данные.
    const queue = readLocalJson<SyncOperation[]>(STORAGE_KEYS.SYNC_QUEUE, []);
    if (queue.length === 0) return;
    const { data: remote, error: snapshotError } = await client.rpc('business_inventory_snapshot');
    scope.assertCurrent();
    if (snapshotError) {
      if (['PGRST202', 'PGRST205', '42P01'].includes(snapshotError.code ?? '')) {
        throw new Error('Изменения сохранены на этом устройстве. Для безопасной синхронизации прежней очереди требуется SQL-миграция.');
      }
      throwDatabaseError('проверка поколения прежней очереди', snapshotError);
    }
    const local = loadFoundationState(maintenanceStorage(), getStorageScope());
    if (local.status !== 'ready' || !isFoundationState(remote, getStorageScope()) || remote.user_id !== authData.user.id) {
      throw new Error('Не удалось проверить полную локальную и серверную копию; прежняя очередь сохранена.');
    }
    const generation = remote.generation ?? 0;
    if (generation !== (local.state.generation ?? 0) || queue.some(operation => (operation.generation ?? 0) !== generation)) {
      throw new Error('BUSINESS_GENERATION_CONFLICT: база восстановлена на другом устройстве; прежняя очередь сохранена для восстановления.');
    }
    for (const operation of queue) {
      let error: unknown = null;

      if (operation.entity === 'orders') {
        if (operation.action === 'delete') {
          if (isUuid(operation.id)) {
            ({ error } = await client.rpc('delete_orders_atomic', { p_ids: [operation.id] }));
            scope.assertCurrent();
          }
        } else if (operation.payload) {
          ({ error } = await client.rpc('save_order_with_inventory', { p_order: operation.payload }));
          scope.assertCurrent();
        }
      } else {
        // Preflight catches old caches; the RPC holds the restore lock and checks
        // generation again, closing a reset between the read and this write.
        const applyResource = (payload = operation.payload) => client.rpc('business_apply_legacy_resource', {
          p_generation: operation.generation ?? 0, p_operation: { ...operation, payload },
        });
        ({ error } = await applyResource());
        scope.assertCurrent();
        if (error && operation.entity === 'saved_calculations' && isMissingColumnError(error, 'assembly_electronics')) {
          console.warn('Колонка assembly_electronics отсутствует в Supabase при синхронизации очереди, синхронизируем без неё.');
          const { assembly_electronics, ...payloadWithoutElectronics } = operation.payload!;
          const retryRes = await applyResource(payloadWithoutElectronics);
          scope.assertCurrent();
          error = retryRes.error;
        }
      }

      if (error) {
        if (operation.entity === 'settings' && isMissingDiscountColumn(error)) continue;
        if (typeof error === 'object' && ['PGRST202', 'PGRST205', '42P01'].includes(String((error as { code?: string }).code))) {
          throw new Error('Изменения сохранены на этом устройстве. Для безопасной синхронизации прежней очереди требуется SQL-миграция.');
        }
        throwDatabaseError(`синхронизация ${operation.entity}/${operation.action}`, error);
      }
      removeSyncOperation(operation.entity, operation.id);
    }
}

async function syncLegacyDataUnlocked(): Promise<SyncDataResult | null> {
  const scope = captureStorageScope();
  try {
    await drainLegacySyncQueue();
    scope.assertCurrent();

    // После подтверждения журнала облако становится источником актуального снимка.
    const [cloudSettings, cloudFilaments, cloudPrinters, cloudCalcs, cloudCollections, cloudOrders, cloudGoals] = await Promise.all([
      getSettings(),
      getFilaments(),
      getPrinters(),
      getSavedCalculations(),
      getCollections(),
      getOrders(),
      getMonthlyGoalsConfig(),
    ]);
    scope.assertCurrent();

    return {
      settings: cloudSettings,
      filaments: cloudFilaments,
      printers: cloudPrinters,
      savedCalculations: cloudCalcs,
      collections: cloudCollections,
      orders: cloudOrders,
      goals: cloudGoals,
    };
 } catch (err) {
    console.error('Ошибка в syncLocalStorageToSupabase:', err);
    return null;
  }
}
