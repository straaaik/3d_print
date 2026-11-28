'use client';

import React from 'react';
import { formatCurrency } from '../lib/format';
import type { CustomCostBreakdownItem, DetailedCalculationResult,
  ProjectTotalsResult, CalculateCostParams } from '../lib/formulas';
import { calculateProjectResources } from '../lib/formulas';
import { COST_ACCOUNTING_OPTIONS, resolveLaborAccountingMode } from '../lib/costAccounting';
import { PaperSurface } from './PaperSurface';
import { ReceiptDisclosure } from './ReceiptDisclosure';

export interface ReceiptProjectLine {
  id?: string;
  inputs?: CalculateCostParams;
  name: string;
  quantity: number;
  result: DetailedCalculationResult;
}

export type CalculationReceiptProps = (
  | { kind: 'print'; result: DetailedCalculationResult; title?: string; currency?: string }
  | { kind: 'project'; result: ProjectTotalsResult; lines: ReceiptProjectLine[];
      title?: string; currency?: string;
      /** Hides the per-position breakdown when every position has its own receipt on screen. */
      compact?: boolean;
      /** A bounded position list alongside project totals for the project modal. */
      layout?: 'detailed' | 'summary' }) & { presentation?: 'card' | 'paper' };

const modeLabels: Record<CustomCostBreakdownItem['mode'], string> = {
  profit_only: 'В прибыль',
  cost_with_markup: 'С наценкой',
  cost_no_markup: 'Без наценки',
};

/** Explicit accounting note remains readable on paper and in exported receipts. */
export function ReceiptNoMarkupNote({ perUnit = false }: { perUnit?: boolean }) {
  return <span data-receipt-no-markup className="inline-block max-w-full rounded bg-neutral-950 align-baseline"
    title="Входит в себестоимость и добавляется в цену без наценки">
    <span className={`inline-block rounded border border-white/10 bg-white/5 px-1 py-0.5 text-[10px] font-bold leading-tight text-neutral-200 ${perUnit ? '' : 'whitespace-nowrap'}`}>
      Без наценки{perUnit ? ' · за шт.' : ''}
    </span>
  </span>;
}

function ReceiptRow({ label, value, currency, strong = false }: {
  label: string; value: number; currency: string; strong?: boolean;
}) {
  return <div className={`flex items-baseline justify-between gap-3 py-1 ${strong ? 'font-semibold' : ''}`}>
    <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span><span className="tabular-nums whitespace-nowrap">{formatCurrency(value, currency)}</span>
  </div>;
}

function PriceSummary({ result, currency }: {
  result: DetailedCalculationResult | ProjectTotalsResult; currency: string;
}) {
  return <>
    <ReceiptRow label="Себестоимость" value={result.totalBaseCost} currency={currency} />
    <ReceiptRow label="Цена до общих корректировок" value={result.baseRetailPrice} currency={currency} />
    {result.urgencyCost > 0 && <ReceiptRow label="Надбавка" value={result.urgencyCost} currency={currency} />}
    {result.discountTotal > 0 && <ReceiptRow label="Скидка" value={-result.discountTotal} currency={currency} />}
    {result.isMinOrderApplied && <ReceiptRow label="Минимальная цена" value={result.computedFinalPrice} currency={currency} />}
    {result.agreedPrice !== null && <>
      <ReceiptRow label="Расчётная цена" value={result.computedFinalPrice} currency={currency} />
      <ReceiptRow label="Корректировка цены" value={result.priceAdjustment} currency={currency} />
      <ReceiptRow label="Согласованная цена" value={result.agreedPrice} currency={currency} strong />
    </>}
    <div className="border-y border-dashed border-neutral-950/30 mt-3 py-3 flex flex-wrap items-baseline justify-between gap-3">
      <span className="text-[10px] uppercase tracking-wider font-semibold">Итоговая цена</span>
      <span className="font-semibold text-2xl tracking-tight tabular-nums whitespace-nowrap">{formatCurrency(result.totalFinalPrice, currency)}</span>
    </div>
    <div className="mt-2">
      <ReceiptRow label="Плановая прибыль" value={result.plannedProfit} currency={currency} />
    </div>
    {result.isBelowCost && <p role="status" className="mt-2 border border-rose-900/40 bg-rose-950/10 px-2 py-1 text-rose-950 font-semibold">
      Цена ниже себестоимости
    </p>}
  </>;
}

function PrintDetails({ result, currency }: { result: DetailedCalculationResult; currency: string }) {
  return <>
    <ReceiptRow label="Материал" value={result.materialCost} currency={currency} />
    <ReceiptRow label="Электроэнергия" value={result.electricityCost} currency={currency} />
    <ReceiptRow label="Амортизация" value={result.depreciationCost} currency={currency} />
    <ReceiptRow label="Брак и тесты" value={result.defectCost} currency={currency} />
    <ReceiptRow label={`${result.isOwnerLabor ? 'Труд владельца' : 'Труд мастера'} · ${COST_ACCOUNTING_OPTIONS.find(option => option.value === resolveLaborAccountingMode(result.isOwnerLabor, result.laborMode))?.label}`}
      value={result.laborCost} currency={currency} />
    {result.customCostsBreakdown.map(item => <div key={item.id} className="flex justify-between gap-3 py-1">
      <span className="min-w-0 [overflow-wrap:anywhere]">{item.name} {item.mode === 'cost_no_markup'
        ? <ReceiptNoMarkupNote perUnit={item.isPerUnit} />
        : <span className="text-neutral-700">· {modeLabels[item.mode ?? (item.target === 'profit' ? 'profit_only' : 'cost_with_markup')]}{item.isPerUnit ? ' · за шт.' : ''}</span>}</span>
      <span className="tabular-nums whitespace-nowrap">{formatCurrency(item.totalAmount, currency)}</span>
    </div>)}
  </>;
}

/** Batch values come directly from the engine; project corrections remain in project totals. */
export function CalculationLineDetails({ line, currency = '₽' }: { line: ReceiptProjectLine; currency?: string }) {
  const resources = calculateProjectResources([line]);
  const number = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  return <div className="space-y-4 text-xs font-mono text-neutral-950">
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] text-neutral-700 [overflow-wrap:anywhere]">
      <p>Материал: {line.inputs?.filament?.name || 'Не выбран'}</p>
      <p>Принтер: {line.inputs?.printer?.name || 'Не выбран'}</p>
      <p>Вес партии: {number(resources.weightG)} г</p>
      <p>Печать партии: {number(resources.printHours)} ч</p>
      <p>Тираж: {line.quantity} шт.</p>
      <p>Ручной труд: {number(line.result.effectiveLaborMinutes)} мин</p>
    </div>
    <div>
      <h4 className="mb-2 text-[10px] uppercase tracking-wider text-neutral-600">Затраты и услуги партии</h4>
      <PrintDetails result={line.result} currency={currency} />
    </div>
    <div>
      <h4 className="mb-2 text-[10px] uppercase tracking-wider text-neutral-600">Цена и прибыль партии</h4>
      <ReceiptRow label={`Наценка, ${number(line.result.appliedMarkupPercent)}%`} value={line.result.printFinalPrice - line.result.totalBaseCost} currency={currency} />
      <PriceSummary result={line.result} currency={currency} />
      <ReceiptRow label="Цена за штуку" value={line.result.finalPricePerUnit} currency={currency} />
      <p className="mt-1 text-[11px] text-neutral-700">Маржа: {number(line.result.marginPercent)}%</p>
    </div>
    <p className="text-[10px] leading-relaxed text-neutral-600">Суммы за всю партию. Общие скидки и согласованная цена проекта учитываются отдельно в итогах проекта.</p>
  </div>;
}

export function ProjectReceiptTotals({ result, currency = '₽' }: { result: ProjectTotalsResult; currency?: string }) {
  return <>
    <PriceSummary result={result} currency={currency} />
    <p className="mt-1 text-[11px] text-neutral-700">Маржа проекта: {result.marginPercent.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%</p>
    <details className="mt-3 border-t border-dashed border-neutral-950/20 pt-2">
      <summary className="cursor-pointer text-[10px] text-neutral-700 focus-visible:outline focus-visible:outline-1 focus-visible:outline-neutral-950/40">Оплаты и долг</summary>
      <div className="mt-2">
        <ReceiptRow label="Получено оплат" value={result.payment} currency={currency} />
        <ReceiptRow label="Фактическая прибыль" value={result.actualProfit} currency={currency} />
        <ReceiptRow label="Долг" value={result.debt} currency={currency} />
      </div>
    </details>
  </>;
}

function ProjectSummary({ lines, result, currency }: {
  lines: ReceiptProjectLine[]; result: ProjectTotalsResult; currency: string;
}) {
  const resources = calculateProjectResources(lines);
  return <div data-project-summary className="min-h-0 overflow-y-auto overscroll-contain">
    <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 border-b border-dashed border-neutral-600/30 pb-3 text-[11px] text-neutral-700 tabular-nums">
      <span>Позиций: {resources.positionCount} · Изделий: {result.quantity} шт.</span>
      <span>Общий вес: {resources.weightG.toLocaleString('ru-RU', { maximumFractionDigits: 3 })} г</span>
      <span>Время печати: {resources.printHours.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ч</span>
    </div>
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <div className="min-w-0">
        <div role="region" aria-label="Позиции проекта" tabIndex={0}
          className="max-h-[32dvh] md:max-h-[46dvh] overflow-y-auto overscroll-contain focus-visible:outline focus-visible:outline-1 focus-visible:outline-neutral-950/40">
          <table className="w-full table-fixed text-left text-[11px] tabular-nums">
            <thead className="sticky top-0 z-10 bg-[var(--cockpit-accent-color)]">
              <tr className="border-b border-neutral-950/20 text-[10px] uppercase tracking-wider text-neutral-600">
                <th scope="col" className="py-2 pr-2 font-medium">Расчёт / тираж</th>
                <th scope="col" className="hidden sm:table-cell w-24 py-2 pl-2 text-right font-medium">Себест.</th>
                <th scope="col" className="w-28 py-2 pl-2 text-right font-medium">Сумма</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => <tr key={line.id ?? index} className="border-b border-dashed border-neutral-950/15">
                <td colSpan={3}>
                  <ReceiptDisclosure label={`Расчёт: ${line.name}`} summary={<span className="flex items-start gap-2">
                    <span className="min-w-0 flex-1"><span className="block font-semibold [overflow-wrap:anywhere]">{line.name} · {line.quantity} шт.</span>
                      <span className="mt-0.5 block text-[10px] text-neutral-600 sm:hidden">Себест.: {formatCurrency(line.result.totalBaseCost, currency)}</span></span>
                    <span className="hidden sm:block w-24 shrink-0 text-right whitespace-nowrap">{formatCurrency(line.result.totalBaseCost, currency)}</span>
                    <span className="w-24 shrink-0 text-right font-semibold whitespace-nowrap">{formatCurrency(line.result.totalFinalPrice, currency)}</span>
                  </span>}>
                    <CalculationLineDetails line={line} currency={currency} />
                  </ReceiptDisclosure>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {resources.materials.length > 0 && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-neutral-700 [overflow-wrap:anywhere]">
          {resources.materials.map(material => <span key={material.id}>{material.name}: {material.grams.toLocaleString('ru-RU', { maximumFractionDigits: 3 })} г</span>)}
        </div>}
      </div>
      <div aria-label="Итоги проекта" className="min-w-0 border-t border-dashed border-neutral-950/25 pt-3 md:border-t-0 md:border-l md:pl-5 md:pt-0">
        <ProjectReceiptTotals result={result} currency={currency} />
      </div>
    </div>
  </div>;
}

/** Reusable, read-only receipt for a single print batch or a calculation project. */
export function CalculationReceipt(props: CalculationReceiptProps) {
  const currency = props.currency ?? '₽';
  const resources = props.kind === 'project' ? calculateProjectResources(props.lines) : null;
  const paper = props.presentation === 'paper';
  const summary = props.kind === 'project' && props.layout === 'summary';
  const Surface = paper ? PaperSurface : 'section';
  return <Surface {...(paper ? { as: 'section' as const } : {})} aria-label={props.title ?? 'Смета расчёта'}
    data-project-receipt={props.kind === 'project' ? 'true' : undefined}
    className={`${paper ? 'p-4 sm:p-5' : 'rounded-xl border border-neutral-950/15 p-4 sm:p-5'} ${summary ? 'flex max-h-[calc(100dvh-100px)] flex-col' : ''} bg-[var(--cockpit-accent-color)] text-neutral-950 font-mono text-xs min-w-0`}>
    {paper && <div className="mb-3 flex shrink-0 flex-wrap justify-between gap-1 border-b border-dashed border-neutral-600/30 pb-2.5 text-[10px] tracking-wider text-neutral-700">
      <span className="font-bold text-neutral-900">KUMO CRM · PRODUCTION</span>
      <span>PROJECT · ESTIMATE</span>
    </div>}
    <h2 className={paper ? 'mb-3 shrink-0 font-sans text-xl sm:text-2xl font-bold tracking-tight break-words' : 'mb-3 border-b border-neutral-950/20 pb-2 font-semibold uppercase tracking-wider'}>
      {props.title ?? (props.kind === 'project' ? 'Смета проекта' : 'Смета печати')}
    </h2>
    {props.kind === 'print' ? <>
      <PrintDetails result={props.result} currency={currency} />
      <PriceSummary result={props.result} currency={currency} />
    </> : summary ? <ProjectSummary lines={props.lines} result={props.result} currency={currency} /> : <>
      <div className="mb-3 border-b border-neutral-950/20 pb-2 space-y-1 tabular-nums">
        <p>Позиций: {resources!.positionCount} · Изделий: {props.result.quantity} шт.</p>
        <p>Общий вес: {resources!.weightG.toLocaleString('ru-RU', { maximumFractionDigits: 3 })} г</p>
        <p>Время печати: {resources!.printHours.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ч</p>
        {resources!.materials.map(material => <p key={material.id}>{material.name}: {material.grams.toLocaleString('ru-RU', { maximumFractionDigits: 3 })} г</p>)}
      </div>
      {!props.compact && <div className="mb-3 space-y-3">
        {props.lines.map((line, index) => <div key={`${line.name}-${index}`} className="border-b border-neutral-950/15 pb-2">
          <div className="flex flex-wrap justify-between gap-2 font-semibold">
            <span className="min-w-0 break-words">{line.name} · {line.quantity} шт.</span>
            <span className="tabular-nums whitespace-nowrap">{formatCurrency(line.result.totalFinalPrice, currency)}</span>
          </div>
          <div className="mt-1 pl-3 text-neutral-800"><PrintDetails result={line.result} currency={currency} /></div>
        </div>)}
      </div>}
      {paper && <div data-paper-perforation className="relative -mx-5 my-4 border-b border-dashed border-neutral-600/40" />}
      <PriceSummary result={props.result} currency={currency} />
      <p className="py-1">Маржа проекта: {props.result.marginPercent.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%</p>
      <ReceiptRow label="Получено оплат" value={props.result.payment}
        currency={currency} />
      <ReceiptRow label="Фактическая прибыль" value={props.result.actualProfit} currency={currency} />
      <ReceiptRow label="Долг" value={props.result.debt} currency={currency} />
    </>}
    {paper && summary && <div data-paper-perforation className="relative -mx-4 sm:-mx-5 mt-3 shrink-0 border-b border-dashed border-neutral-600/35" />}
    {paper && <div className={summary ? 'shrink-0 pt-3' : 'mt-3 shrink-0 border-t border-dashed border-neutral-600/35 pt-3'}>
      <div className="flex flex-wrap justify-between gap-1 text-[10px] text-neutral-600">
        <span>AUTH · 0XKUMOCRM2026</span><span>CLIENT · ESTIMATE</span>
      </div>
      <div aria-hidden="true" className="mt-2 flex justify-center gap-[2px] h-6">
        {[2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2].map((width, index) =>
          <span key={index} className="bg-neutral-950 h-full" style={{ width }} />)}
      </div>
    </div>}
  </Surface>;
}
