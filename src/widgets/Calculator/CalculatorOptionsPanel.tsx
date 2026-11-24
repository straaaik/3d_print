'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Package, Plus, Trash2 } from 'lucide-react';
import type { CustomCostItem } from '../../shared/types';
import { DEFAULT_COST_CATEGORIES } from '../../shared/lib/costCategories';
import { formatCurrency } from '../../shared/lib/format';
import { ServiceOptionBadge } from '../../shared/ui/ServiceOptionBadge';

export interface CalculatorOptionsPanelProps {
  services: CustomCostItem[];
  onServicesChange: (services: CustomCostItem[]) => void;
  currency?: string;
  quantity?: number;
  markup?: number;
  totalAmount?: number;
}

/**
 * Modernized Additional Services Panel matching the Meridian Cockpit Console.
 * Quick-add catalogue sits on top, and active service cards appear below the catalogue
 * with silky-smooth FLIP exit and layout repositioning animations.
 */
export function CalculatorOptionsPanel({
  services,
  onServicesChange,
  currency = '₽',
  quantity = 1,
  markup = 0,
  totalAmount,
}: CalculatorOptionsPanelProps) {
  const [newServiceId, setNewServiceId] = useState<string | null>(null);
  const presets = DEFAULT_COST_CATEGORIES.filter(row => row.id !== 'print');

  const effectiveQuantity = Math.max(1, Math.trunc(quantity || 1));
  const effectiveMarkup = Math.max(0, markup || 0);

  // Active services currently included in calculation
  const activeServices = services.filter(row => row.isEnabled);

  // Inactive preset options that can be quickly added
  const inactivePresets = presets.filter(preset => {
    const existing = services.find(row => row.id === preset.id);
    return !existing || !existing.isEnabled;
  });

  // Inactive custom services previously added
  const inactiveCustomServices = services.filter(
    row => !row.isEnabled && !presets.some(p => p.id === row.id)
  );

  const totalCost = useMemo(() => {
    if (totalAmount !== undefined) return totalAmount;
    return activeServices.reduce((sum, item) => {
      const mode = item.mode ?? (item.target === 'profit' ? 'profit_only' : 'cost_with_markup');
      const batch = (item.amount || 0) * (item.isPerUnit ? effectiveQuantity : 1);
      const retail = mode === 'cost_with_markup'
        ? Math.round(batch * (1 + effectiveMarkup / 100) * 100) / 100
        : batch;
      return sum + retail;
    }, 0);
  }, [totalAmount, activeServices, effectiveQuantity, effectiveMarkup]);

  const changeService = (id: string, patch: Partial<CustomCostItem>) => {
    onServicesChange(services.map(row => (row.id === id ? { ...row, ...patch, id: row.id } : row)));
  };

  const toggleService = (id: string) => {
    const current = services.find(row => row.id === id);
    if (current) {
      onServicesChange(services.map(row => (row.id === id ? { ...row, isEnabled: !row.isEnabled } : row)));
    } else {
      const preset = presets.find(row => row.id === id);
      if (!preset) return;
      onServicesChange([
        ...services,
        {
          id,
          name: preset.name,
          amount: preset.defaultAmount ?? 0,
          isEnabled: true,
          isPerUnit: preset.isPerUnit ?? false,
          mode: preset.defaultTarget === 'profit' ? 'profit_only' : 'cost_with_markup',
        },
      ]);
    }
  };

  const removeService = (id: string) => {
    onServicesChange(services.filter(row => row.id !== id));
  };

  const addCustomService = () => {
    const id = crypto.randomUUID();
    onServicesChange([
      ...services,
      {
        id,
        name: 'Своя услуга',
        amount: 0,
        isEnabled: true,
        isPerUnit: false,
        mode: 'cost_with_markup',
      },
    ]);
    setNewServiceId(id);
  };

  return (
    <div className="@container space-y-3.5 font-mono" role="region" aria-label="Дополнительные услуги и опции">
      {/* 1. Шапка секции со счетчиком и суммой */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs uppercase tracking-wider text-neutral-400 select-none">
            Дополнительные услуги и опции
          </h3>
          {activeServices.length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-neutral-300 font-bold select-none">
              {activeServices.length}
            </span>
          )}
        </div>
        {totalCost > 0 && (
          <span className="text-xs font-bold text-neutral-300">
            +{formatCurrency(totalCost, currency)} в чек
          </span>
        )}
      </div>

      {/* 2. Каталог доступных услуг (СВЕРХУ) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-neutral-500 uppercase tracking-wider select-none">
          <span>{activeServices.length === 0 ? 'Выберите услугу для расчёта' : 'Добавить услугу'}</span>
          <span className="text-[10px] text-neutral-600 font-normal">нажмите для включения</span>
        </div>

        <div className="flex flex-wrap gap-1.5 items-center">
          {inactivePresets.map(preset => {
            const Icon = preset.icon;
            const existing = services.find(row => row.id === preset.id);
            const savedAmount = existing?.amount ?? preset.defaultAmount ?? 0;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => toggleService(preset.id)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.07] text-neutral-300 hover:text-white text-xs transition-colors cursor-pointer select-none active:scale-[0.98]"
                title={`Добавить «${preset.name}» (${savedAmount > 0 ? `${savedAmount} ${currency}` : '0 ' + currency})`}
              >
                <Icon className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span>{preset.name}</span>
                <Plus className="w-3 h-3 text-neutral-500 ml-0.5 shrink-0" />
              </button>
            );
          })}

          {inactiveCustomServices.map(custom => (
            <div
              key={custom.id}
              className="flex items-center rounded-lg border border-white/10 bg-white/[0.03] hover:border-white/20 text-xs transition-colors"
            >
              <button
                type="button"
                onClick={() => toggleService(custom.id)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-neutral-300 hover:text-white cursor-pointer active:scale-[0.98]"
                title={`Включить «${custom.name}»`}
              >
                <Package className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span>{custom.name}</span>
                <Plus className="w-3 h-3 text-neutral-500 ml-0.5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => removeService(custom.id)}
                className="p-1.5 pr-2 text-neutral-500 hover:text-rose-400 transition-colors cursor-pointer"
                title="Удалить свою услугу"
                aria-label={`Удалить: ${custom.name}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={addCustomService}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-white/15 bg-transparent hover:border-white/30 hover:bg-white/[0.04] text-neutral-400 hover:text-neutral-200 text-xs transition-colors cursor-pointer active:scale-[0.98]"
            title="Создать свою дополнительную услугу"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Своя услуга</span>
          </button>
        </div>
      </div>

      {/* 3. Сетка добавленных услуг (НИЖЕ СПИСКА с плавной FLIP-анимацией) */}
      <div className="space-y-2 pt-2 border-t border-white/5">
        <div className="flex items-center justify-between text-[11px] text-neutral-400 uppercase tracking-wider select-none">
          <span>Включено в расчёт ({activeServices.length})</span>
        </div>

        <div className="relative grid grid-cols-1 @min-[600px]:grid-cols-2 gap-2.5">
          <AnimatePresence mode="popLayout" initial={false}>
            {activeServices.map(item => {
              const isCustom = !presets.some(p => p.id === item.id);
              return (
                <ServiceOptionBadge
                  key={item.id}
                  item={item}
                  currency={currency}
                  quantity={effectiveQuantity}
                  markup={effectiveMarkup}
                  onToggle={() => toggleService(item.id)}
                  onChange={patch => changeService(item.id, patch)}
                  startEditingName={newServiceId === item.id}
                  onFinishEditingName={() => setNewServiceId(null)}
                  onRemove={isCustom ? () => removeService(item.id) : undefined}
                />
              );
            })}
          </AnimatePresence>
        </div>

        {activeServices.length === 0 && (
          <p className="text-[11px] text-neutral-500 py-1">
            Услуги не выбраны. Нажмите на опцию в каталоге выше, чтобы включить её в расчёт.
          </p>
        )}
      </div>
    </div>
  );
}
