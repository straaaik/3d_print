'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { getScopedStorageKey, getStorageScopeEventName } from './storageScope';

export const RECEIPT_TEMPLATE_STORAGE_KEY = '3dlabs.receipt_template.v1';

export interface ReceiptTemplate {
  companyName: string;
  companySubtitle: string;
  receiptType: string;
  authText: string;
  defaultStatus: string;
  thanksText: string;
  paymentDetails: string;
  showPaymentDetails: boolean;
  showBarcode: boolean;
  showPrinterAndFilament: boolean;
  showWeight: boolean;
  showUnitPrice: boolean;
  defaultHideSpecification: boolean;
  showCompanyName: boolean;
  showCompanySubtitle: boolean;
  showOrderNumber: boolean;
  showReceiptType: boolean;
  showOrderDate: boolean;
}

export const DEFAULT_RECEIPT_TEMPLATE: ReceiptTemplate = {
  companyName: 'KUMO CRM',
  companySubtitle: 'ПРОИЗВОДСТВЕННАЯ ЛАБОРАТОРИЯ',
  receiptType: 'ТОВАРНЫЙ ЧЕК',
  authText: 'ЭЛЕКТРОННЫЙ ДОКУМЕНТ',
  defaultStatus: 'ОПЛАЧЕНО',
  thanksText: 'СПАСИБО ЗА ДОВЕРИЕ К МАСТЕРСКОЙ!',
  paymentDetails: '',
  showPaymentDetails: true,
  showBarcode: true,
  showPrinterAndFilament: true,
  showWeight: true,
  showUnitPrice: true,
  defaultHideSpecification: false,
  showCompanyName: true,
  showCompanySubtitle: true,
  showOrderNumber: true,
  showReceiptType: true,
  showOrderDate: true,
};

export function parseReceiptTemplate(raw: string | null): ReceiptTemplate {
  if (!raw) return DEFAULT_RECEIPT_TEMPLATE;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object') return DEFAULT_RECEIPT_TEMPLATE;
    return {
      companyName: typeof value.companyName === 'string' && value.companyName.trim() ? value.companyName : DEFAULT_RECEIPT_TEMPLATE.companyName,
      companySubtitle: typeof value.companySubtitle === 'string' ? value.companySubtitle : DEFAULT_RECEIPT_TEMPLATE.companySubtitle,
      receiptType: typeof value.receiptType === 'string' && value.receiptType.trim() ? value.receiptType : DEFAULT_RECEIPT_TEMPLATE.receiptType,
      authText: typeof value.authText === 'string' ? value.authText : DEFAULT_RECEIPT_TEMPLATE.authText,
      defaultStatus: typeof value.defaultStatus === 'string' ? value.defaultStatus : DEFAULT_RECEIPT_TEMPLATE.defaultStatus,
      thanksText: typeof value.thanksText === 'string' ? value.thanksText : DEFAULT_RECEIPT_TEMPLATE.thanksText,
      paymentDetails: typeof value.paymentDetails === 'string' ? value.paymentDetails : DEFAULT_RECEIPT_TEMPLATE.paymentDetails,
      showPaymentDetails: typeof value.showPaymentDetails === 'boolean' ? value.showPaymentDetails : DEFAULT_RECEIPT_TEMPLATE.showPaymentDetails,
      showBarcode: typeof value.showBarcode === 'boolean' ? value.showBarcode : DEFAULT_RECEIPT_TEMPLATE.showBarcode,
      showPrinterAndFilament: typeof value.showPrinterAndFilament === 'boolean' ? value.showPrinterAndFilament : DEFAULT_RECEIPT_TEMPLATE.showPrinterAndFilament,
      showWeight: typeof value.showWeight === 'boolean' ? value.showWeight : DEFAULT_RECEIPT_TEMPLATE.showWeight,
      showUnitPrice: typeof value.showUnitPrice === 'boolean' ? value.showUnitPrice : DEFAULT_RECEIPT_TEMPLATE.showUnitPrice,
      defaultHideSpecification: typeof value.defaultHideSpecification === 'boolean' ? value.defaultHideSpecification : DEFAULT_RECEIPT_TEMPLATE.defaultHideSpecification,
      showCompanyName: typeof value.showCompanyName === 'boolean' ? value.showCompanyName : DEFAULT_RECEIPT_TEMPLATE.showCompanyName,
      showCompanySubtitle: typeof value.showCompanySubtitle === 'boolean' ? value.showCompanySubtitle : DEFAULT_RECEIPT_TEMPLATE.showCompanySubtitle,
      showOrderNumber: typeof value.showOrderNumber === 'boolean' ? value.showOrderNumber : DEFAULT_RECEIPT_TEMPLATE.showOrderNumber,
      showReceiptType: typeof value.showReceiptType === 'boolean' ? value.showReceiptType : DEFAULT_RECEIPT_TEMPLATE.showReceiptType,
      showOrderDate: typeof value.showOrderDate === 'boolean' ? value.showOrderDate : DEFAULT_RECEIPT_TEMPLATE.showOrderDate,
    };
  } catch {
    return DEFAULT_RECEIPT_TEMPLATE;
  }
}

const listeners = new Set<() => void>();
const memoryOverlays = new Map<string, string>();

function getSnapshot(): string | null {
  if (typeof window === 'undefined') return null;
  const key = getScopedStorageKey(RECEIPT_TEMPLATE_STORAGE_KEY);
  const memoryValue = memoryOverlays.get(key);
  if (memoryValue !== undefined) return memoryValue;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    const key = getScopedStorageKey(RECEIPT_TEMPLATE_STORAGE_KEY);
    if (event.key === key || event.key === null) {
      if (event.key === null) memoryOverlays.clear();
      else memoryOverlays.delete(key);
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(getStorageScopeEventName(), listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(getStorageScopeEventName(), listener);
  };
}

const serverSnapshot = () => null;

export function saveReceiptTemplate(template: ReceiptTemplate): boolean {
  if (typeof window === 'undefined') return false;
  const key = getScopedStorageKey(RECEIPT_TEMPLATE_STORAGE_KEY);
  const raw = JSON.stringify(template);
  let persisted = true;
  try {
    window.localStorage.setItem(key, raw);
    memoryOverlays.delete(key);
  } catch {
    memoryOverlays.set(key, raw);
    persisted = false;
  }
  listeners.forEach((listener) => listener());
  return persisted;
}

export function resetReceiptTemplate(): boolean {
  return saveReceiptTemplate(DEFAULT_RECEIPT_TEMPLATE);
}

/**
 * Хук для использования и обновления шаблона чека.
 * Синхронизируется реактивно между всеми вкладками и окнами браузера.
 */
export function useReceiptTemplate() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
  const template = useMemo(() => parseReceiptTemplate(raw), [raw]);

  const updateTemplate = (patch: Partial<ReceiptTemplate>): boolean => {
    const next = { ...template, ...patch };
    return saveReceiptTemplate(next);
  };

  return {
    template,
    updateTemplate,
    resetTemplate: resetReceiptTemplate,
  };
}
