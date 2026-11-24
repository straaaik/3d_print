'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CockpitModal } from '../../shared/ui/CockpitModal';
import { formatCurrency } from '../../shared/lib/format';
import { calculateProjectResources } from '../../shared/lib/formulas';
import { setDraftComparison, type CalculationDraft } from '../../shared/lib/calculationDraft';
import { ReceiptPaperTicket } from './ReceiptStack';
import type { ProjectWorkspaceLine } from './ProjectWorkspaceControls';

interface ComparisonStageProps {
  draft: CalculationDraft;
  lines: ProjectWorkspaceLine[];
  currencySymbol?: string;
  onUpdate: (change: CalculationDraft | ((draft: CalculationDraft) => CalculationDraft)) => void;
}

/** Clicking a selected paper removes it; a third paper replaces the right-hand one. */
export function toggleComparisonReceipt(draft: CalculationDraft, id: string): CalculationDraft {
  if (!draft.items.some(item => item.id === id)) return draft;
  const selected = draft.compareItemIds;
  return setDraftComparison(draft, selected.includes(id) ? selected.filter(value => value !== id)
    : selected.length < 2 ? [...selected, id] : [selected[0], id]);
}

function ComparisonSummary({ left, right, currency }: {
  left: ProjectWorkspaceLine; right: ProjectWorkspaceLine; currency: string;
}) {
  const unitDelta = right.result.finalPricePerUnit - left.result.finalPricePerUnit;
  const leftResources = calculateProjectResources([left]);
  const rightResources = calculateProjectResources([right]);
  const metrics = [
    { label: 'Цена за штуку', delta: unitDelta },
    { label: 'Себестоимость / шт.', delta: right.result.baseCostPerUnit - left.result.baseCostPerUnit },
    { label: 'Плановая прибыль партии', delta: right.result.profitTotal - left.result.profitTotal },
  ];
  return <section aria-label="Краткое сравнение" className="min-w-0 lg:pt-12 text-center lg:text-left">
    <p className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Правый чек к левому</p>
    <h3 className="mt-3 font-sans text-xl leading-snug text-[var(--cockpit-accent-color)]">
      {Math.abs(unitDelta) < 0.005 ? 'Одинаковая цена за штуку'
        : <>Правый чек {unitDelta < 0 ? 'дешевле' : 'дороже'}<br />на {formatCurrency(Math.abs(unitDelta), currency)} за штуку</>}
    </h3>
    <dl className="mt-4 lg:mt-7 grid grid-cols-3 gap-3 lg:block lg:space-y-5 font-mono text-[10px] lg:text-[11px]">
      {metrics.map(({ label, delta }) => <div key={label}>
        <dt className="text-neutral-500">{label}</dt>
        <dd className="mt-1 text-sm tabular-nums text-neutral-200">
          {Math.abs(delta) < 0.005 ? 'Без разницы' : `${delta > 0 ? '+' : '−'}${formatCurrency(Math.abs(delta), currency)}`}
        </dd>
      </div>)}
    </dl>
    <div className="mt-4 lg:mt-7 space-y-2 text-[11px] leading-relaxed text-neutral-400">
      {left.quantity !== right.quantity && <p>Тираж различается: {left.quantity} и {right.quantity} шт. Цену сравниваем за штуку, прибыль — за всю партию.</p>}
      {left.inputs?.filament?.id !== right.inputs?.filament?.id && <p>В чеках используются разные материалы.</p>}
      {Math.abs(rightResources.printHours - leftResources.printHours) >= 0.005 && <p>Печать правой партии {rightResources.printHours < leftResources.printHours ? 'короче' : 'дольше'} на {Math.abs(rightResources.printHours - leftResources.printHours).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ч.</p>}
      <p>Плановая прибыль: цена партии минус её себестоимость.</p>
    </div>
  </section>;
}

export function ComparisonStage({ draft, lines, currencySymbol = '₽', onUpdate }: ComparisonStageProps) {
  const reduceMotion = useReducedMotion();
  const selected = draft.compareItemIds;
  const pair = selected.map(id => ({ item: draft.items.find(item => item.id === id), line: lines.find(line => line.id === id) }));
  const left = pair[0];
  const right = pair[1];
  const ready = Boolean(left?.item && left.line && right?.item && right.line);
  return <div className="space-y-8 min-w-0">
    <div className="space-y-3">
      <p aria-live="polite" className="font-mono text-[11px] text-neutral-400">
        {selected.length === 0 ? 'Выберите два чека для сравнения.'
          : selected.length === 1 ? 'Выберите второй чек.' : 'Выберите другой чек, чтобы заменить правый. Повторный клик снимает выбор.'}
      </p>
      <div role="group" aria-label="Выбор чеков для сравнения" className="flex flex-wrap gap-2">
        {draft.items.map((item, index) => {
          const position = selected.indexOf(item.id);
          return <motion.button key={item.id} type="button" aria-pressed={position >= 0}
            aria-label={`Сравнить чек ${index + 1}: ${item.name}`} data-comparison-choice={item.id}
            onClick={() => onUpdate(previous => toggleComparisonReceipt(previous, item.id))}
            initial={false} animate={{ opacity: position >= 0 ? 1 : 0.65 }}
            whileHover={{ opacity: 1, y: reduceMotion ? 0 : -2 }} whileTap={{ y: 0 }}
            transition={{ duration: 0.2 }}
            className="relative flex items-center gap-3 max-w-full bg-[var(--cockpit-accent-color,#D2CCBB)] px-4 py-3 text-neutral-950 font-mono text-xs text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/60">
            <span className="text-[10px] text-neutral-600 tabular-nums">{String(index + 1).padStart(2, '0')}</span>
            <span className="truncate max-w-44">{item.name || 'Без названия'}</span>
            {position >= 0 && <span className="text-[9px] text-neutral-600 uppercase tracking-wider">{position === 0 ? 'Слева' : 'Справа'}</span>}
            {position >= 0 && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-neutral-950" />}
          </motion.button>;
        })}
      </div>
    </div>
    {ready && left?.item && left.line && right?.item && right.line ? <div
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,360px)_minmax(180px,1fr)_minmax(0,360px)] gap-6 items-start"
      data-comparison-pair>
      <motion.div key={`left-${left.item.id}`} data-comparison-side="left" className="order-2 lg:order-1 min-w-0 w-full max-w-[360px] mx-auto shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
        initial={{ opacity: 0, x: reduceMotion ? 0 : -16, rotateY: reduceMotion ? 0 : 8 }}
        animate={{ opacity: 1, x: 0, rotateY: 0 }} transition={{ duration: reduceMotion ? 0.12 : 0.42, ease: [0.16, 1, 0.3, 1] }}>
        <ReceiptPaperTicket item={left.item} line={left.line} currencySymbol={currencySymbol} showActions={false} />
      </motion.div>
      <div className="order-1 md:col-span-2 lg:col-span-1 lg:order-2">
        <ComparisonSummary left={left.line} right={right.line} currency={currencySymbol} />
      </div>
      <motion.div key={`right-${right.item.id}`} data-comparison-side="right" className="order-3 min-w-0 w-full max-w-[360px] mx-auto shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
        initial={{ opacity: 0, x: reduceMotion ? 0 : 16, rotateY: reduceMotion ? 0 : -8 }}
        animate={{ opacity: 1, x: 0, rotateY: 0 }} transition={{ duration: reduceMotion ? 0.12 : 0.42, ease: [0.16, 1, 0.3, 1] }}>
        <ReceiptPaperTicket item={right.item} line={right.line} currencySymbol={currencySymbol} showActions={false} />
      </motion.div>
    </div> : <div className="min-h-48 flex items-center justify-center text-center">
      <p className="max-w-xs font-sans text-xl text-neutral-500">
        {draft.items.length < 2 ? 'Добавьте ещё одну деталь в калькуляторе, чтобы сравнить два чека.' : 'Первый выбранный чек будет слева, второй — справа.'}
      </p>
    </div>}
  </div>;
}

interface ComparisonModalProps extends Omit<ComparisonStageProps, 'draft'> {
  draft: CalculationDraft | null; isOpen: boolean; onClose: () => void;
}
export function ComparisonModal({ isOpen, onClose, draft, ...props }: ComparisonModalProps) {
  return <CockpitModal isOpen={isOpen && Boolean(draft)} onClose={onClose} title="Сравнение расчётов" maxWidth="5xl" frameless>
    {draft && <ComparisonStage draft={draft} {...props} />}
  </CockpitModal>;
}
