'use client';

import React, { useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { convertAdjustment, hasAdjustment, restoreAdjustment, type AdjustmentControlState, type AdjustmentMode, type AdjustmentValues } from '../../shared/lib/calculatorOptions';
import { formatCurrency } from '../../shared/lib/format';
import { ModeToggle, StatCard, StatCardAction } from '../../shared/ui/StatCard';
import { NumberInput } from '../../shared/ui/NumberInput';

export interface CalculatorAdjustmentOption {
  id: string;
  scope: 'item' | 'project';
  name: string;
  description: string;
  values: AdjustmentValues;
  defaults: AdjustmentValues;
  mode?: AdjustmentMode;
  basis?: number;
  notice?: string;
  control?: AdjustmentControlState;
  isDiscount: boolean;
  onChange: (values: AdjustmentValues, mode?: AdjustmentMode, control?: AdjustmentControlState) => void;
}

function AdjustmentCard({ option: row, currency }: { option: CalculatorAdjustmentOption; currency: string }) {
  const id = useId();
  const reduceMotion = useReducedMotion();
  const [localEnabled, setEnabled] = useState(hasAdjustment(row.values));
  const enabled = hasAdjustment(row.values) || (row.control?.enabled ?? localEnabled);
  const [localMode, setLocalMode] = useState<AdjustmentMode>(row.values.amount > 0 && !row.values.percent ? 'fixed' : 'percent');
  const [modeError, setModeError] = useState(false);
  const mode = row.mode ?? localMode;
  const remembered = useRef<AdjustmentValues | undefined>(undefined);
  const mixed = row.values.percent > 0 && row.values.amount > 0;
  const title = row.isDiscount ? 'Скидка' : 'Надбавка';
  const unit = mode === 'percent' ? '%' : currency;
  const duration = reduceMotion ? 0 : 0.24;
  const toggle = () => {
    setModeError(false);
    if (enabled) {
      remembered.current = { ...row.values };
      row.onChange({ percent: 0, amount: 0 }, mode, { enabled: false, remembered: { ...row.values } });
    } else {
      const restored = restoreAdjustment(row.control?.remembered ?? remembered.current, mode === 'fixed' ? { percent: 0, amount: 0 } : row.defaults);
      row.onChange(restored, mode, { enabled: true, remembered: restored });
    }
    setEnabled(!enabled);
  };
  const changeMode = (nextMode: AdjustmentMode) => {
    if (nextMode === mode && !mixed) return;
    if ((row.basis ?? 0) <= 0 && row.values.amount > 0) {
      setModeError(true);
      return;
    }
    setModeError(false);
    const converted = (row.basis ?? 0) > 0 ? convertAdjustment(row.values, nextMode, row.basis!)
      : { percent: 0, amount: 0 };
    row.onChange({ percent: row.isDiscount ? Math.min(100, converted.percent) : converted.percent, amount: converted.amount }, nextMode);
    setLocalMode(nextMode);
  };
  const changeValue = (value: number | null) => {
    setModeError(false);
    const safe = Number.isFinite(value) ? Math.max(0, value ?? 0) : 0;
    row.onChange(mode === 'percent' ? { ...row.values, percent: row.isDiscount ? Math.min(100, safe) : safe }
      : { ...row.values, amount: safe }, mode);
  };
  const effect = (row.basis ?? 0) * row.values.percent / 100 + row.values.amount;

  return <div role="group" aria-label={title} className="min-w-0 self-start">
    <StatCard label={title} htmlFor={enabled ? `${id}-value` : undefined}
      action={<div className="flex shrink-0 items-center gap-1.5">
        {enabled && <ModeToggle ariaLabel={`Единицы: ${title.toLowerCase()}`} value={mode} onChange={changeMode}
          options={[{ value: 'percent', label: '%', title: 'Процент от цены расчёта' }, { value: 'fixed', label: currency, title: 'Сумма на всю партию' }]} />}
        <StatCardAction active={enabled} aria-expanded={enabled} aria-controls={id}
          aria-label={`${enabled ? 'Убрать' : 'Добавить'} ${row.isDiscount ? 'скидку' : 'надбавку'}`} onClick={toggle}>
          {enabled ? 'Убрать' : 'Добавить'}
          <motion.span aria-hidden="true" animate={{ rotate: enabled ? 180 : 0 }} transition={{ duration }} className="shrink-0">
            <ChevronDown className="h-2.5 w-2.5" />
          </motion.span>
        </StatCardAction>
      </div>}>
      <motion.div id={id} initial={false} animate={{ height: enabled ? 'auto' : 0, opacity: enabled ? 1 : 0 }}
        transition={{ duration, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden" inert={!enabled} aria-hidden={!enabled}>
        <AnimatePresence initial={false}>
          {enabled && <motion.div key="fields" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.12 }}>
            <NumberInput key={mode} id={`${id}-value`} variant="inline" label={`${title}, ${unit}`} aria-label={`${title}, ${unit}`}
              value={mode === 'percent' ? Number(row.values.percent.toPrecision(8)) : row.values.amount} min={0}
              max={row.isDiscount && mode === 'percent' ? 100 : undefined} unit={unit} onChange={changeValue} />
            <div className="mt-2 space-y-2 border-t border-white/5 pt-2 text-[10px] leading-relaxed text-neutral-500">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span>Только этот расчёт · на всю партию</span>
                {effect > 0 && <span className="tabular-nums text-neutral-300">{row.isDiscount ? '−' : '+'}{formatCurrency(effect, currency)}</span>}
              </div>
              {mixed && <p className="text-amber-400">Ранее сохранены процент и сумма. Выберите % или {currency}, чтобы объединить их в одном режиме.</p>}
              {modeError && (row.basis ?? 0) <= 0 && <p role="status" className="text-amber-400">Укажите параметры расчёта, чтобы перевести значение в другие единицы.</p>}
              {row.notice && <p className="text-amber-400">{row.notice}</p>}
            </div>
          </motion.div>}
        </AnimatePresence>
      </motion.div>
    </StatCard>
  </div>;
}

export function CalculatorAdjustmentsPanel({ adjustments, currency = '₽' }: {
  adjustments: CalculatorAdjustmentOption[]; currency?: string;
}) {
  const legacy = adjustments.filter(row => row.scope === 'project' && hasAdjustment(row.values));
  return <section className="space-y-3" aria-label="Скидка и надбавка">
    <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
      {adjustments.filter(row => row.scope === 'item').map(row => <AdjustmentCard key={row.id} option={row} currency={currency} />)}
    </div>
    {legacy.length > 0 && <div className="space-y-2 rounded-xl border border-white/10 p-3 text-[10px] font-mono text-neutral-400" role="note">
      <p>В этом проекте остались общие условия из прежней версии. Они учитываются отдельно от текущего расчёта.</p>
      {legacy.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2">
        <span>{row.isDiscount ? 'Скидка' : 'Надбавка'} проекта: {row.values.percent}% + {formatCurrency(row.values.amount, currency)}</span>
        <StatCardAction aria-label={`Убрать ${row.isDiscount ? 'скидку' : 'надбавку'} проекта`}
          onClick={() => row.onChange({ percent: 0, amount: 0 })}>Убрать из проекта</StatCardAction>
      </div>)}
    </div>}
  </section>;
}
