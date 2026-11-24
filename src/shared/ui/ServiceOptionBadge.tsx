'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { Check, Package, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { CustomCostItem } from '../types';
import { DEFAULT_COST_CATEGORIES } from '../lib/costCategories';
import { formatCurrency } from '../lib/format';
import { NumberInput } from './NumberInput';
import { ModeToggle } from './StatCard';
import { AccountingModeToggle } from './AccountingModeToggle';

export interface ServiceOptionBadgeProps {
  item: CustomCostItem;
  onToggle: () => void;
  onChange: (patch: Partial<CustomCostItem>) => void;
  currency?: string;
  /** Custom services can edit their name and be permanently removed. */
  onRemove?: () => void;
  startEditingName?: boolean;
  onFinishEditingName?: () => void;
  quantity?: number;
  markup?: number;
}

/** Service card styled to match StatCard and the Meridian Cockpit Console design. */
export const ServiceOptionBadge = React.forwardRef<HTMLDivElement, ServiceOptionBadgeProps>(function ServiceOptionBadge({
  item,
  onToggle,
  onChange,
  currency = '₽',
  onRemove,
  startEditingName = false,
  onFinishEditingName,
  quantity = 1,
  markup = 0,
}, ref) {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState(startEditingName);
  const [nameDraft, setNameDraft] = useState(item.name);
  const reduced = useReducedMotion();
  const isPresent = useIsPresent();

  const category = DEFAULT_COST_CATEGORIES.find(row => row.id === item.id);
  const Icon = category?.icon ?? Package;
  const mode = item.mode ?? (item.target === 'profit' ? 'profit_only' : 'cost_with_markup');

  const effectiveQuantity = Math.max(1, Math.trunc(quantity || 1));
  const effectiveMarkup = Math.max(0, markup || 0);
  const batchCost = (item.amount || 0) * (item.isPerUnit ? effectiveQuantity : 1);
  const retailEffect = mode === 'cost_with_markup'
    ? Math.round(batchCost * (1 + effectiveMarkup / 100) * 100) / 100
    : batchCost;

  useEffect(() => {
    if (renaming) {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }
  }, [renaming]);

  const rename = () => {
    setNameDraft(item.name);
    setRenaming(true);
  };

  const saveName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed) {
      onChange({ name: trimmed });
    }
    setRenaming(false);
    onFinishEditingName?.();
  };

  const cancelRename = () => {
    setNameDraft(item.name);
    setRenaming(false);
    onFinishEditingName?.();
  };

  // popLayout must receive this DOM ref so siblings can move during the exit fade.
  if (item.isEnabled) {
    return (
      <motion.div
        ref={ref}
        data-service-cell={item.id}
        data-service-editor={item.id}
        role="group"
        aria-label={`Услуга: ${item.name}`}
        aria-hidden={!isPresent}
        inert={!isPresent}
        layout={reduced ? false : 'position'}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.12 } }}
        whileHover={{ borderColor: 'rgba(255,255,255,0.2)' }}
        transition={{ duration: 0.16, layout: { duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: reduced ? 0 : 0.12 } }}
        className="bg-white/[0.03] border border-white/10 focus-within:border-white/30 rounded-xl p-3.5 flex flex-col justify-between font-mono gap-3 min-w-0"
      >
        {/* Шапка карточки */}
        <div className="flex items-center justify-between gap-2 min-h-[26px]">
          {renaming && onRemove ? (
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <Pencil className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
              <input
                ref={nameInputRef}
                aria-label="Название своей услуги"
                value={nameDraft}
                placeholder="Название услуги"
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-xs font-bold text-white border-b border-white/30 focus:border-white focus:outline-none px-1 py-0.5"
                onFocus={event => event.currentTarget.select()}
                onChange={event => setNameDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    saveName();
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    cancelRename();
                  }
                }}
              />
              <button
                type="button"
                onClick={saveName}
                className="p-1 text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                title="Сохранить название"
                aria-label="Сохранить название"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0 text-neutral-300">
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-xs text-neutral-200 truncate" title={item.name}>
                    {item.name}
                  </span>
                  {onRemove && (
                    <button
                      type="button"
                      onClick={rename}
                      className="p-0.5 text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer"
                      title="Переименовать"
                      aria-label={`Переименовать: ${item.name}`}
                    >
                      <Pencil className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
                {category?.description && !onRemove && (
                  <span className="text-[10px] text-neutral-500 truncate block">
                    {category.description}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-1 shrink-0">
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                className="w-6 h-6 rounded flex items-center justify-center text-neutral-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                title="Удалить свою услугу"
                aria-label={`Удалить: ${item.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggle}
              className="w-6 h-6 rounded flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Отключить услугу"
              aria-label={`Отключить услугу: ${item.name}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Цена и выбор начисления */}
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-1.5 flex-1 min-w-0">
            <NumberInput
              variant="inline"
              label={`Цена: ${item.name}`}
              aria-label={`Цена: ${item.name}`}
              value={item.amount}
              min={0}
              unit={currency}
              className="!text-xl sm:!text-2xl !font-bold font-mono !text-white max-w-[140px]"
              onFocus={event => event.currentTarget.select()}
              onChange={value => onChange({ amount: value ?? 0 })}
            />
          </div>
          <ModeToggle ariaLabel={`Начисление: ${item.name}`} value={item.isPerUnit ? 'unit' : 'batch'}
            onChange={value => onChange({ isPerUnit: value === 'unit' })}
            options={[
              { value: 'unit', label: 'За шт.', title: 'Начисляется на каждую деталь (умножается на тираж)' },
              { value: 'batch', label: 'За заказ', title: 'Фиксированная цена на весь заказ / тираж' },
            ]} />
        </div>

        {/* Подвал с режимом учёта и расчётом в чек */}
        <div className="mt-1 pt-2 border-t border-white/5 space-y-1.5 text-[10px] font-mono">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-neutral-500 select-none">Учёт:</span>
            <AccountingModeToggle ariaLabel={`Учёт: ${item.name}`} value={mode}
              onChange={value => onChange({ mode: value, target: value === 'profit_only' ? 'profit' : 'cost' })} />
          </div>
          <div className="flex items-center justify-between text-neutral-400 pt-0.5">
            <span className="text-neutral-500 truncate">
              {item.isPerUnit ? `${effectiveQuantity} шт. × ${item.amount} ${currency}` : 'Фиксированно на заказ'}
            </span>
            <span className="text-neutral-300 font-bold shrink-0">
              В чек: +{formatCurrency(retailEffect, currency)}
            </span>
          </div>
        </div>
      </motion.div>
    );
  }

  // Inactive variant (button/badge)
  return (
    <div
      ref={ref}
      data-service-cell={item.id}
      role="group"
      aria-label={`Услуга: ${item.name}`}
      className="flex items-center justify-between h-10 px-3 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/20 transition-all font-mono text-xs text-neutral-300 min-w-0"
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer h-full active:scale-[0.98] transition-transform"
        title={item.name}
      >
        <Icon className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
        <span className="truncate">{item.name}</span>
        {category?.defaultAmount && item.amount === 0 ? (
          <span className="text-[10px] text-neutral-500 ml-auto mr-1">{category.defaultAmount} {currency}</span>
        ) : item.amount > 0 ? (
          <span className="text-[10px] text-neutral-400 ml-auto mr-1">{item.amount} {currency}</span>
        ) : null}
        <Plus className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
      </button>
      {onRemove && (
        <div className="flex items-center gap-1 pl-1 ml-1 border-l border-white/10">
          <button
            type="button"
            onClick={rename}
            className="p-1 text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer"
            title="Переименовать"
            aria-label={`Переименовать: ${item.name}`}
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="p-1 text-neutral-500 hover:text-rose-400 transition-colors cursor-pointer"
            title="Удалить"
            aria-label={`Удалить: ${item.name}`}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
});
