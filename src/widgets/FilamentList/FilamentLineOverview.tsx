'use client';

import { motion } from 'motion/react';
import { ArrowUpRight, Layers3, Package, Search, X } from 'lucide-react';
import type { FoundationState } from '../../shared/types/foundation';
import type { FilamentCardLine } from '../../shared/ui/FilamentLineCard';
import { StatCard, StatCardAction } from '../../shared/ui/StatCard';
import { CockpitDropdown } from '../../shared/ui/CockpitDropdown';
import { GraphiteSpoolPreview } from '../../shared/ui/GraphiteSpoolPreview';
import { formatCurrency, formatDate } from '../../shared/lib/format';
import { defaultFilamentLineView, filamentLineSorts, getFilamentLineMaterials, getFilamentLineSummary, getFilamentTypeOptions, type FilamentLineView } from './filamentLineModel';

const grams = (value: number) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} г`;
const price = (value: number, currency: string) => `${value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 5 })} ${currency}/г`;
const metric = 'break-words text-base font-bold tabular-nums text-white sm:text-xl';

export function FilamentLineOverview({ line, state, currency, view, onViewChange, onFilamentSelect }: {
  line: FilamentCardLine;
  state: FoundationState;
  currency: string;
  view: FilamentLineView;
  onViewChange: (view: FilamentLineView) => void;
  onFilamentSelect: (id: string) => void;
}) {
  const summary = getFilamentLineSummary(line, state);
  const materials = getFilamentLineMaterials(line, state.variants, view);
  const types = getFilamentTypeOptions(line.materials);
  const update = (change: Partial<FilamentLineView>) => onViewChange({ ...view, ...change });
  const filtered = !!view.query || view.material !== null || view.availability !== 'all' || view.sort !== 'name-asc';

  return <section aria-label={`Филаменты линейки: ${line.name}`} className="min-w-0 space-y-4">
    <StatCard label="Линейка" action={<Layers3 className="h-3.5 w-3.5 text-neutral-500" />}
      footer={<div className="flex flex-wrap justify-between gap-2"><span>Статистика всей линейки</span><span>Типов: {summary.typeCount} · Цветов: {summary.colorCount}</span></div>}>
      <h2 className="break-words font-sans text-2xl font-semibold text-white">{line.name}</h2>
      <p className="mt-1 break-words text-[10px] text-neutral-500">{types.map(type => type.label).join(' · ')}</p>
    </StatCard>

    <div role="group" aria-label="Статистика линейки" className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
      <StatCard label="Филаменты" footer={`В наличии: ${summary.inStockCount} · Без остатка: ${summary.emptyCount}`}><div className={metric}>{summary.count}</div></StatCard>
      <StatCard label="Общий остаток" footer="Вес филаментов линейки"><div className={metric}>{grams(summary.stockG)}</div></StatCard>
      <StatCard label="Стоимость остатка" footer="По средней себестоимости"><div className={metric}>{formatCurrency(summary.stockValue, currency)}</div></StatCard>
      <StatCard label="Средняя себестоимость" footer="Взвешенная по остатку"><div className={metric}>{price(summary.averageCostPerG, currency)}</div></StatCard>
      <StatCard label="Закуплено" footer={`${formatCurrency(summary.purchasedValue, currency)} · Закупок: ${summary.purchaseCount}`}><div className={metric}>{grams(summary.purchasedG)}</div></StatCard>
      <StatCard label="Недостача" footer="По журналу недостач"><div className={`${metric} ${summary.deficitG > 0 ? '!text-amber-300' : ''}`}>{grams(summary.deficitG)}</div></StatCard>
    </div>
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-2 border-b border-white/10 pb-3 font-mono text-[10px] leading-relaxed text-neutral-500">
      <span>Списано по журналу: <span className="tabular-nums text-neutral-300">{grams(summary.usedG)}</span> · Операций: {summary.movementCount}</span>
      <span>Последняя закупка: {summary.lastPurchaseAt ? formatDate(summary.lastPurchaseAt) : 'ещё не было'}</span>
    </div>

    <div className="min-w-0 space-y-3">
      <div className="flex items-center gap-2">
        <motion.label whileHover={{ borderColor: 'rgba(255,255,255,0.2)' }} transition={{ duration: 0.16 }}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-neutral-500 focus-within:border-white/30">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <input aria-label="Найти филамент в линейке" placeholder="Название, материал или цвет" value={view.query} onChange={event => update({ query: event.target.value })}
            className="h-10 w-full min-w-0 bg-transparent font-mono text-xs text-white outline-none placeholder:text-neutral-600" />
        </motion.label>
        {view.query && <motion.button type="button" aria-label="Очистить поиск в линейке" onClick={() => update({ query: '' })} whileHover={{ opacity: 0.6 }} className="shrink-0 p-2 text-neutral-400"><X className="h-3.5 w-3.5" /></motion.button>}
      </div>
      <div role="group" aria-label="Типы пластика" className="flex flex-wrap gap-1.5">
        <StatCardAction active={view.material === null} aria-pressed={view.material === null} onClick={() => update({ material: null })}>Все · {summary.count}</StatCardAction>
        {types.map(type => <StatCardAction key={type.value} active={view.material === type.value} aria-pressed={view.material === type.value} onClick={() => update({ material: type.value })}>
          {type.label} · {type.count}
        </StatCardAction>)}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[480px]:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <CockpitDropdown ariaLabel="Наличие филаментов" label="Наличие" value={view.availability} hideStatusDot searchable={false}
          onChange={value => { if (value === 'all' || value === 'available' || value === 'empty') update({ availability: value }); }}
          options={[{ value: 'all', label: 'Все филаменты' }, { value: 'available', label: 'В наличии' }, { value: 'empty', label: 'Без остатка' }]} />
        <CockpitDropdown ariaLabel="Сортировка филаментов" label="Сортировка" value={view.sort} hideStatusDot searchable={false}
          onChange={value => { const sort = filamentLineSorts.find(item => item.value === value); if (sort) update({ sort: sort.value }); }} options={[...filamentLineSorts]} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <span role="status" aria-label="Результаты поиска в линейке" className="text-neutral-500">Показано: {materials.length} из {summary.count} · Остаток: {grams(materials.reduce((sum, material) => sum + material.stock, 0))}</span>
        {filtered && <StatCardAction onClick={() => onViewChange(defaultFilamentLineView)}>Сбросить фильтры</StatCardAction>}
      </div>
    </div>

    <ul aria-label={`Список филаментов: ${line.name}`} className="space-y-3">
      {materials.map(material => <li key={material.id}>
        <motion.button type="button" aria-label={`Подробнее: ${material.name}, ${material.color}, ${material.material || 'без типа'}`} aria-haspopup="dialog" onClick={() => onFilamentSelect(material.id)}
          whileHover={{ borderColor: 'rgba(255,255,255,0.2)' }} transition={{ duration: 0.16 }}
          className="w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left font-mono focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/40 sm:p-3.5">
          <div className="grid min-w-0 grid-cols-[52px_minmax(0,1fr)_14px] items-center gap-2 sm:grid-cols-[68px_minmax(0,1fr)_14px] sm:gap-3">
            <GraphiteSpoolPreview color={material.color} className="h-[52px] w-[52px] sm:h-[68px] sm:w-[68px]" />
            <div className="min-w-0">
              <h3 className="break-words font-sans text-sm font-semibold text-white">{material.name}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-neutral-500">
                <span title={material.material || 'Тип материала не указан'} className="max-w-full break-words rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-neutral-300">{material.material || 'Без типа'}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: material.color }} />{material.color}</span>
              </div>
            </div>
            <ArrowUpRight className="h-3.5 w-3.5 text-neutral-500" />
          </div>
          <div className="mt-3 grid min-w-0 grid-cols-2 gap-3 border-t border-white/5 pt-3">
            <div className="min-w-0"><span className="block text-[10px] text-neutral-500">Остаток</span><span className="mt-1 block break-words text-lg font-bold tabular-nums text-white sm:text-xl">{grams(material.stock)}</span></div>
            <div className="min-w-0"><span className="block text-[10px] text-neutral-500">За грамм</span><span className="mt-1 block break-words text-lg font-bold tabular-nums text-white sm:text-xl">{price(material.costPerG, currency)}</span></div>
          </div>
        </motion.button>
      </li>)}
    </ul>
    {materials.length === 0 && <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-center font-mono">
      <Package className="h-5 w-5 text-neutral-600" /><p className="text-xs text-neutral-400">В этой линейке ничего не найдено</p>
      <StatCardAction onClick={() => onViewChange(defaultFilamentLineView)}>Показать все филаменты</StatCardAction>
    </div>}
  </section>;
}
