'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, X } from 'lucide-react';
import { formatCurrency } from '../lib/format';
import { normalizeNumericValue } from '../lib/numericInput';
import { NumberInput } from './NumberInput';
import { profitabilityTarget } from '../lib/calculatorWorkspace';

export interface ReceiptAgreedPriceProps {
  scope: 'item' | 'project';
  agreedPrice: number | null;
  calculatedPrice: number;
  currencySymbol?: string;
  onChange: (price: number | null) => void;
  disabled?: boolean;
  stale?: boolean;
  onConfirmPrice?: () => void;
  costPrice?: number;
  minimumPrice?: number;
  targetMargin?: number;
  onTargetMarginChange?: (value: number) => void;
}

/** Both paper palettes inherit their text and rules from the containing receipt. */
export function ReceiptAgreedPrice({ scope, agreedPrice, calculatedPrice, currencySymbol = '₽',
  onChange, disabled = false, stale = false, onConfirmPrice, costPrice, targetMargin = 30,
  onTargetMarginChange, minimumPrice = 0 }: ReceiptAgreedPriceProps) {
  const id = useId();
  const reduceMotion = useReducedMotion();
  const [editorOpen, setEditing] = useState(false);
  const editing = editorOpen && !disabled;
  const [showProfitability, setShowProfitability] = useState(false);
  const [draftPrice, setDraftPrice] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const subject = scope === 'project' ? 'проекта' : 'расчёта';
  const label = `Согласованная цена ${subject}`;
  const hasAgreedPrice = agreedPrice !== null;
  const duration = reduceMotion ? 0 : 0.2;
  const recommendation = profitabilityTarget(costPrice ?? 0, targetMargin, minimumPrice);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    }
  }, [editing]);

  const close = () => {
    setEditing(false);
    triggerRef.current?.focus({ preventScroll: true });
  };
  const apply = () => {
    onChange(normalizeNumericValue(inputRef.current?.value ?? '', draftPrice, { min: 0, allowEmpty: true }));
    close();
  };
  const buttonClass = 'h-9 w-9 shrink-0 rounded border border-neutral-950/30 text-neutral-950 flex items-center justify-center cursor-pointer disabled:opacity-40';

  return <div role="group" aria-label={label} className="mt-1 min-w-0 font-mono text-neutral-950 [&_input]:text-neutral-950">
    {hasAgreedPrice && <div className="text-right text-[10.5px] text-neutral-700 tabular-nums">
      По расчёту: {formatCurrency(calculatedPrice, currencySymbol)}
    </div>}
    {hasAgreedPrice && stale && <div role="status" className="mt-2 space-y-1 rounded border border-neutral-600/40 p-2 text-[11px] text-neutral-800">
      <p>Параметры изменились после согласования цены. Проверьте сумму.</p>
      <p className="tabular-nums">Разница с расчётом: {formatCurrency(calculatedPrice - agreedPrice!, currencySymbol)}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <motion.button type="button" onClick={onConfirmPrice} disabled={disabled || !onConfirmPrice}
          whileHover={{ opacity: 0.7 }} transition={{ duration }} className="min-h-9 underline cursor-pointer">Подтвердить прежнюю цену</motion.button>
        <motion.button type="button" onClick={() => onChange(null)} disabled={disabled} whileHover={{ opacity: 0.7 }}
          transition={{ duration }} className="min-h-9 underline cursor-pointer">Пересчитать цену</motion.button>
      </div>
    </div>}
    <div className="flex justify-end">
      <motion.button ref={triggerRef} type="button" aria-expanded={editing} aria-controls={`${id}-editor`}
        aria-label={`${hasAgreedPrice ? 'Изменить согласованную цену' : 'Согласовать цену'} ${subject}`}
        onClick={() => {
          if (editing) close();
          else { setDraftPrice(agreedPrice ?? calculatedPrice); setEditing(true); }
        }} disabled={disabled} whileHover={{ opacity: 0.7 }} transition={{ duration }}
        className="inline-flex min-h-8 items-center gap-1.5 text-[11px] text-neutral-950 underline decoration-dotted underline-offset-4 cursor-pointer disabled:opacity-40">
        {hasAgreedPrice ? 'Изменить согласованную цену' : 'Согласовать цену'}
        <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
      </motion.button>
    </div>
    <motion.form id={`${id}-editor`} initial={false} aria-hidden={!editing} inert={!editing}
      animate={{ height: editing ? 'auto' : 0, opacity: editing ? 1 : 0 }} transition={{ duration, ease: 'easeOut' }}
      className="overflow-hidden" onSubmit={event => { event.preventDefault(); apply(); }}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
      }}>
      <div className="space-y-2 pt-2">
        <label htmlFor={`${id}-price`} className="block text-[11px] text-neutral-800">{label}</label>
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-baseline gap-1 rounded border border-neutral-950/30 px-2 py-1.5 [&_input]:text-neutral-950">
            <NumberInput key={editing ? 'editing' : 'closed'} ref={inputRef} id={`${id}-price`} variant="inline" label={label}
              value={draftPrice} onChange={setDraftPrice} allowEmpty min={0} disabled={disabled || !editing}
              className="selection:bg-neutral-950/20! selection:text-neutral-950!"
              placeholder="По расчёту" aria-describedby={`${id}-hint`} />
            <span className="shrink-0 text-xs text-neutral-700">{currencySymbol}</span>
          </div>
          <motion.button type="submit" aria-label={`Применить цену ${subject}`} disabled={disabled || !editing}
            whileHover={{ opacity: 0.7 }} transition={{ duration }} className={`${buttonClass} bg-neutral-950/15`}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </motion.button>
          <motion.button type="button" aria-label="Отменить изменение цены" onClick={close} disabled={disabled || !editing}
            whileHover={{ opacity: 0.7 }} transition={{ duration }} className={buttonClass}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </motion.button>
        </div>
        <p id={`${id}-hint`} className="text-[10px] leading-relaxed text-neutral-700">Пусто — по расчёту · 0 — бесплатно</p>
        <motion.button type="button" onClick={() => { onChange(null); close(); }} disabled={disabled || !editing}
          aria-label={`Вернуть расчётную цену ${subject}`} whileHover={{ opacity: 0.7 }} transition={{ duration }}
          className="min-h-8 text-[11px] underline decoration-dotted underline-offset-4 text-neutral-950 cursor-pointer disabled:opacity-40">
          По расчёту
        </motion.button>
      </div>
    </motion.form>
    {costPrice !== undefined && <div className="mt-2 border-t border-neutral-600/25 pt-1">
      <motion.button type="button" aria-expanded={showProfitability} aria-controls={`${id}-profitability`}
        onClick={() => setShowProfitability(value => !value)} whileHover={{ opacity: 0.7 }} transition={{ duration }}
        className="min-h-9 text-[11px] text-neutral-800 underline decoration-dotted underline-offset-4 cursor-pointer">Рентабельность</motion.button>
      <motion.div id={`${id}-profitability`} initial={false} animate={{ height: showProfitability ? 'auto' : 0, opacity: showProfitability ? 1 : 0 }}
        transition={{ duration }} inert={!showProfitability} aria-hidden={!showProfitability} className="overflow-hidden text-[11px] text-neutral-800">
        <p className="tabular-nums">Безубыточность: {formatCurrency(costPrice, currencySymbol)}</p>
        <label className="mt-2 flex flex-wrap items-center gap-2">Целевая маржа
          <NumberInput label={`Целевая маржа ${subject}`} value={targetMargin} onChange={value => onTargetMarginChange?.(value ?? 30)}
            min={0} max={95} unit="%" variant="inline" className="max-w-16" disabled={disabled} />
        </label>
        <p className="mt-2 tabular-nums">Цена для маржи от {targetMargin}%: {formatCurrency(recommendation.price, currencySymbol)}</p>
        <p className="tabular-nums">Плановая прибыль: {formatCurrency(recommendation.profit, currencySymbol)}</p>
        {minimumPrice > 0 && <p className="text-[10px]">Учтена минимальная цена: {formatCurrency(minimumPrice, currencySymbol)}</p>}
        <p className="mt-1 text-[10px]">Маржа — доля прибыли в цене. Безубыточность покрывает прямые затраты. Личный труд в режиме «В прибыль» считается доходом.</p>
        {recommendation.price <= 0 && <p className="mt-1 text-[10px]">Добавьте затраты, чтобы рассчитать рекомендованную цену.</p>}
        <motion.button type="button" disabled={disabled || recommendation.price <= 0} onClick={() => onChange(recommendation.price)}
          whileHover={{ opacity: 0.7 }} transition={{ duration }} className="min-h-9 underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Применить рекомендованную цену</motion.button>
      </motion.div>
    </div>}
  </div>;
}
