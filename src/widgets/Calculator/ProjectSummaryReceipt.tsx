'use client';

import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowUp, Boxes, Copy, FolderPlus, HelpCircle, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { PaperSurface } from '../../shared/ui/PaperSurface';
import { CustomTooltip, Tooltip } from '../../shared/ui/Tooltip';
import { ReceiptAgreedPrice } from '../../shared/ui/ReceiptAgreedPrice';
import { calculateProjectResources, type ProjectTotalsResult } from '../../shared/lib/formulas';
import { formatCurrency } from '../../shared/lib/format';
import type { ProjectCatalogKind } from '../../shared/lib/projectCatalog';
import type { ProjectWorkspaceLine } from './ProjectWorkspaceControls';
import { CockpitDropdown } from '../../shared/ui/CockpitDropdown';
import { ModeToggle } from '../../shared/ui/StatCard';

export interface ProjectSummaryReceiptProps {
  projectName: string;
  lines: ProjectWorkspaceLine[];
  totals: ProjectTotalsResult;
  currencySymbol?: string;
  activeItemId?: string;
  onSelectItem?: (id: string) => void;
  onNameChange?: (name: string) => void;
  onAgreedPriceChange?: (price: number | null) => void;
  onAddItem: () => void;
  onCopyItem?: (id: string) => void;
  onDeleteItem?: (id: string) => void;
  onMoveItem?: (id: string, direction: -1 | 1) => void;
  onCreateOrder?: () => void;
  priceStale?: boolean;
  onConfirmPrice?: () => void;
  targetMargin?: number;
  onTargetMarginChange?: (value: number) => void;
  onCreate?: (kind: Exclude<ProjectCatalogKind, 'products'>) => void;
  disabled?: boolean;
}

// The production receipt's type, rules and spacing use the inverse paper palette.
const darkPaper = {
  '--color-neutral-950': 'var(--cockpit-accent-color)',
  '--color-neutral-900': 'color-mix(in srgb, var(--cockpit-accent-color) 96%, black)',
  '--color-neutral-800': 'color-mix(in srgb, var(--cockpit-accent-color) 88%, black)',
  '--color-neutral-700': 'color-mix(in srgb, var(--cockpit-accent-color) 70%, black)',
  '--color-neutral-600': 'color-mix(in srgb, var(--cockpit-accent-color) 48%, black)',
  '--color-neutral-500': 'color-mix(in srgb, var(--cockpit-accent-color) 40%, black)',
  '--color-emerald-900': '#80b99d',
  '--color-rose-950': '#f0a0a0',
  backgroundColor: '#090909',
  display: 'flex',
  flexDirection: 'column',
} as CSSProperties;

function ReceiptRow({ label, value, currency, signed = false }: {
  label: ReactNode; value: number; currency: string; signed?: boolean;
}) {
  return <div className="flex items-baseline justify-between text-xs font-mono gap-2">
    <span className="min-w-0">{label}</span>
    <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
    <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">{signed && value >= 0 ? '+' : ''}{formatCurrency(value, currency)}</span>
  </div>;
}

export function ProjectSummaryReceipt({ projectName, lines, totals, currencySymbol = '₽', activeItemId,
  onSelectItem, onNameChange, onAgreedPriceChange, onAddItem, onCopyItem, onDeleteItem, onCreate, onMoveItem,
  onCreateOrder, priceStale, onConfirmPrice, targetMargin, onTargetMarginChange, disabled = false }: ProjectSummaryReceiptProps) {
  const detailsId = useId();
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [compact, setCompact] = useState(false);
  const filteredLines = lines.filter(line => `${line.name} ${line.inputs?.filament?.name ?? ''} ${line.inputs?.printer?.name ?? ''}`.toLocaleLowerCase('ru-RU').includes(query.trim().toLocaleLowerCase('ru-RU')));
  const listRef = useRef<HTMLOListElement>(null);
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.18;
  const resources = calculateProjectResources(lines);
  const sum = (getValue: (line: ProjectWorkspaceLine) => number) => lines.reduce((value, line) => value + getValue(line), 0);
  const number = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  const hiredLabor = sum(line => line.result.isOwnerLabor || line.result.laborMode === 'cost_no_markup' ? 0 : line.result.laborCost);
  const noMarkupLabor = sum(line => line.result.laborMode === 'cost_no_markup' ? line.result.laborCost : 0);
  const extras = sum(line => line.result.customCostsBreakdown.filter(row => row.target === 'cost').reduce((value, row) => value + row.totalAmount, 0));
  const defect = sum(line => line.result.defectCost);
  const electricity = sum(line => calculateProjectResources([line]).printHours * (line.inputs?.printer?.power_w ?? 0) / 1000);
  const revealActive = () => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !active) return;
    const top = active.offsetTop;
    const bottom = top + active.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  };
  useLayoutEffect(revealActive, [activeItemId, lines.length, query, compact, mobileExpanded]);

  return <PaperSurface as="section" aria-label="Проект" data-project-button-variant="black-ticket"
    style={darkPaper} className="min-w-0 p-5 select-none text-neutral-950">
    <div className="xl:hidden space-y-3">
      {!mobileExpanded && <>
        <p className="text-[10px] uppercase tracking-widest text-neutral-700">Весь проект · {lines.length} поз. · {totals.quantity} шт.</p>
        <h3 className="font-sans text-xl font-bold [overflow-wrap:anywhere]">{projectName || 'Новый проект'}</h3>
        <p className="font-mono text-2xl font-bold tabular-nums">{formatCurrency(totals.totalFinalPrice, currencySymbol)}</p>
        {priceStale && <p role="status" className="text-xs text-neutral-800">Согласованная цена требует проверки</p>}
        <div style={{ '--color-neutral-950': '#0a0a0a', '--color-neutral-900': '#171717', '--color-neutral-800': '#262626' } as CSSProperties}>
        <CockpitDropdown value={activeItemId} onChange={onSelectItem} ariaLabel="Активная деталь проекта" wrapOptionLabels hideStatusDot usePortal
          options={lines.map((line, index) => ({ value: line.id, label: `${String(index + 1).padStart(2, '0')} · ${line.name}`,
            badge: formatCurrency(line.result.totalFinalPrice, currencySymbol) }))} disabled={disabled || !onSelectItem} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <motion.button type="button" onClick={onAddItem} disabled={disabled} whileHover={{ opacity: 0.75 }} transition={{ duration }}
            className="min-h-11 rounded border border-neutral-600/40 text-xs font-bold cursor-pointer">Добавить деталь</motion.button>
          {onCreateOrder && <motion.button type="button" onClick={onCreateOrder} disabled={disabled} whileHover={{ opacity: 0.75 }} transition={{ duration }}
            className="min-h-11 rounded border border-neutral-600/40 text-xs font-bold cursor-pointer">Оформить весь проект</motion.button>}
        </div>
      </>}
      <motion.button type="button" aria-expanded={mobileExpanded} aria-controls={detailsId}
        onClick={() => setMobileExpanded(value => !value)} whileHover={{ opacity: 0.75 }} transition={{ duration }}
        className="min-h-11 w-full text-xs underline decoration-dotted underline-offset-4 cursor-pointer">
        {mobileExpanded ? 'Свернуть чек проекта' : 'Подробный чек проекта'}
      </motion.button>
    </div>
    <div id={detailsId} className={mobileExpanded ? 'block' : 'hidden xl:block'}>
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] sm:text-[11px] text-neutral-700 tracking-wider font-medium">
        <span className="font-bold text-neutral-900">KUMO CRM · PRODUCTION</span><span>№ KUMO-CALC-2026</span>
      </div>
      <div className="border-b border-dashed border-neutral-600/30 my-2.5" />
      {onNameChange ? <input aria-label="Название проекта" value={projectName} disabled={disabled}
        onChange={event => onNameChange(event.target.value)}
        onBlur={() => { if (!projectName.trim()) onNameChange('Новый проект'); }}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
        placeholder="Название проекта"
        className="min-w-0 w-full bg-transparent text-xl sm:text-2xl font-bold font-sans tracking-tight text-neutral-950 leading-tight outline-none border-b border-transparent focus:border-neutral-950/40" />
        : <h3 className="min-w-0 text-xl sm:text-2xl font-bold font-sans tracking-tight text-neutral-950 leading-tight truncate border-b border-transparent">{projectName || 'Без названия'}</h3>}
      <p className="text-xs text-neutral-700 font-mono mt-0.5">Весь проект · Позиций: {lines.length} · {totals.quantity} шт.</p>

      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-600">
          <span className="font-bold uppercase tracking-widest">Расчёты проекта</span>
          <Tooltip content="Добавить деталь"><motion.button type="button" onClick={onAddItem} disabled={disabled} aria-label="Добавить расчёт в проект"
            whileHover={{ opacity: 0.7 }} transition={{ duration }} className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded border border-neutral-600/40 text-neutral-950 cursor-pointer disabled:opacity-30">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /></motion.button></Tooltip>
        </div>
        {lines.length > 1 && <ModeToggle ariaLabel="Вид состава проекта" value={compact ? 'compact' : 'details'} onChange={value => setCompact(value === 'compact')}
          options={[{ value: 'details', label: 'Подробно' }, { value: 'compact', label: 'Компактно' }]} />}
        {(lines.length > 4 || query) && <div className="space-y-1">
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="Поиск расчётов проекта"
            placeholder="Найти деталь, материал, принтер" className="w-full min-w-0 rounded border border-neutral-600/40 bg-transparent px-2 py-2 text-xs text-neutral-950" />
          <div className="flex flex-wrap justify-between gap-2 text-[10px] text-neutral-700"><span>Найдено {filteredLines.length} из {lines.length}</span>
            <motion.button type="button" onClick={() => { setQuery(''); requestAnimationFrame(revealActive); }} whileHover={{ opacity: 0.7 }} transition={{ duration }}
              className="min-h-8 underline cursor-pointer">К активному расчёту</motion.button></div>
        </div>}
        <ol ref={listRef} aria-label="Состав проекта" style={{ maxHeight: 'min(320px, 40vh)', overflowY: 'auto', position: 'relative' }} className="space-y-1.5">
          {filteredLines.map(line => {
            const index = lines.indexOf(line), itemResources = calculateProjectResources([line]);
            const active = line.id === activeItemId;
            const actionClass = 'flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded border border-neutral-600/40 text-neutral-950 cursor-pointer disabled:opacity-30';
            return <motion.li key={line.id} layout={reducedMotion ? false : 'position'} transition={{ duration }} style={{
              backgroundColor: active ? 'color-mix(in srgb, var(--cockpit-accent-color) 8%, transparent)' : 'transparent',
              borderLeft: '2px solid ' + (active ? 'var(--cockpit-accent-color)' : 'transparent'),
            }}>
              <motion.button type="button" aria-label={`Открыть расчёт ${index + 1}: ${line.name}`}
                aria-current={active ? 'true' : undefined} aria-controls={`receipt-sheet-${line.id}`}
                onClick={() => onSelectItem?.(line.id)} disabled={!onSelectItem} whileHover={onSelectItem ? { opacity: 0.85 } : undefined}
                transition={{ duration }} style={{ width: '100%', textAlign: 'left', padding: '6px 8px' }}
                className="font-mono text-xs cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/60">
                <span className="flex items-baseline justify-between gap-2 text-neutral-800">
                  <span className="min-w-0 [overflow-wrap:anywhere]"><span className="mr-1.5 text-neutral-600">{String(index + 1).padStart(2, '0')}</span>{line.name || 'Без названия'}</span>
                  <span className="shrink-0 font-bold text-neutral-950 whitespace-nowrap tabular-nums">{formatCurrency(line.result.totalFinalPrice, currencySymbol)}</span>
                </span>
                {!compact && <span className="mt-1 block text-[11px] text-neutral-700 [overflow-wrap:anywhere]">{line.inputs?.filament?.name ?? 'Материал не выбран'}{line.inputs?.printer?.name ? ' · ' + line.inputs.printer.name : ''}</span>}
                <span className="mt-1 block text-[10px] text-neutral-700">{line.quantity} шт. · {number(itemResources.weightG)} г · {number(itemResources.printHours)} ч</span>
              </motion.button>
              <div className="px-2 pb-2 flex flex-wrap items-end justify-between gap-2">
                {!compact && <div className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-2 gap-y-1 font-mono text-[11px] text-neutral-700 tabular-nums">
                  <span>Себест. {formatCurrency(line.result.totalBaseCost, currencySymbol)}</span><span>Прибыль {formatCurrency(line.result.profitTotal, currencySymbol)}</span>
                </div>}
                <div role="group" aria-label={`Действия расчёта ${index + 1}: ${line.name}`} className="flex flex-wrap gap-1">
                  {onMoveItem && lines.length > 1 && <>
                    <motion.button type="button" onClick={() => onMoveItem(line.id, -1)} disabled={disabled || index === 0}
                      aria-label={`Переместить расчёт ${index + 1} вверх`} whileHover={{ opacity: 0.7 }} transition={{ duration }} className={actionClass}><ArrowUp className="h-3 w-3" aria-hidden="true" /></motion.button>
                    <motion.button type="button" onClick={() => onMoveItem(line.id, 1)} disabled={disabled || index === lines.length - 1}
                      aria-label={`Переместить расчёт ${index + 1} вниз`} whileHover={{ opacity: 0.7 }} transition={{ duration }} className={actionClass}><ArrowDown className="h-3 w-3" aria-hidden="true" /></motion.button>
                  </>}
                  {onCopyItem && <motion.button type="button" onClick={() => onCopyItem(line.id)} disabled={disabled}
                    aria-label={`Копировать расчёт ${index + 1}: ${line.name}`} whileHover={{ opacity: 0.7 }} transition={{ duration }} className={actionClass}><Copy className="h-3 w-3" aria-hidden="true" /></motion.button>}
                  {onDeleteItem && <motion.button type="button" onClick={() => onDeleteItem(line.id)} disabled={disabled || lines.length < 2}
                    aria-label={`Удалить расчёт ${index + 1}: ${line.name}`} whileHover={{ opacity: 0.7 }} transition={{ duration }} className={actionClass}><Trash2 className="h-3 w-3" aria-hidden="true" /></motion.button>}
                </div>
              </div>
            </motion.li>;
          })}
        </ol>
        {!filteredLines.length && <p className="text-xs text-neutral-700">По этому запросу расчётов нет. Общий итог включает все позиции.</p>}
      </div>

      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-600">
          <span className="font-bold uppercase tracking-widest">Себестоимость</span><span>прямые затраты</span>
        </div>
        <div className="space-y-1.5 text-xs font-mono text-neutral-800">
          <ReceiptRow label={`• Пластик (${number(resources.weightG)} г)`} value={sum(line => line.result.materialCost)} currency={currencySymbol} />
          <ReceiptRow label={`• Амортизация (${resources.printHours.toFixed(2)} ч)`} value={sum(line => line.result.depreciationCost)} currency={currencySymbol} />
          <ReceiptRow label={`• Электроэнергия (${electricity.toFixed(2)} кВт·ч)`} value={sum(line => line.result.electricityCost)} currency={currencySymbol} />
          {defect > 0 && <ReceiptRow label="• Брак" value={defect} currency={currencySymbol} />}
          {hiredLabor > 0 && <ReceiptRow label="• Наёмный труд" value={hiredLabor} currency={currencySymbol} />}
          {noMarkupLabor > 0 && <ReceiptRow label="• Ручной труд · Без наценки" value={noMarkupLabor} currency={currencySymbol} />}
          {extras > 0 && <ReceiptRow label="• Дополнительные расходы" value={extras} currency={currencySymbol} />}
          <div className="flex justify-between pt-1.5 border-t border-neutral-600/30 text-xs font-mono font-bold text-neutral-950">
            <span>Итого себестоимость:</span><span className="whitespace-nowrap tabular-nums">{formatCurrency(totals.totalBaseCost, currencySymbol)}</span>
          </div>
        </div>
      </div>
      <div data-paper-perforation className="relative my-4 -mx-5 flex items-center"><div className="border-b border-dashed border-neutral-600/40 w-full" /></div>
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-600">
          <span className="font-bold uppercase tracking-widest">Наценка и прибыль</span><span>доход мастерской</span>
        </div>
        <div className="space-y-1.5 text-xs font-mono text-neutral-800">
          <ReceiptRow label="• Наценка и услуги расчётов" value={totals.baseRetailPrice - totals.totalBaseCost} currency={currencySymbol} signed />
          {totals.urgencyCost > 0 && <ReceiptRow label="• Надбавка проекта" value={totals.urgencyCost} currency={currencySymbol} signed />}
          {totals.discountTotal > 0 && <ReceiptRow label="• Скидка проекта" value={-totals.discountTotal} currency={currencySymbol} />}
          {totals.isMinOrderApplied && <ReceiptRow label="Минимальная цена" value={totals.computedFinalPrice} currency={currencySymbol} />}
          {totals.agreedPrice !== null && <>
            <ReceiptRow label="Расчётная цена" value={totals.computedFinalPrice} currency={currencySymbol} />
            <ReceiptRow label="Корректировка цены" value={totals.priceAdjustment} currency={currencySymbol} />
            <ReceiptRow label="Согласованная цена" value={totals.agreedPrice} currency={currencySymbol} />
          </>}
          <div className="flex justify-between pt-1.5 border-t border-neutral-600/30 text-xs font-mono font-bold text-neutral-950">
            <span>Чистая прибыль:</span><span className={`whitespace-nowrap tabular-nums ${totals.profitTotal < 0 ? 'text-rose-950' : 'text-emerald-900'}`}>{totals.profitTotal >= 0 ? '+' : ''}{formatCurrency(totals.profitTotal, currencySymbol)} ({number(totals.marginPercent)}%)</span>
          </div>
        </div>
      </div>
      <div className="pt-3 border-t border-neutral-500/40 mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-xs font-mono font-bold tracking-wider text-neutral-700 uppercase">Итого к оплате</span>
          <CustomTooltip title="Итоговая цена проекта" description="Стоимость всех расчётов с учётом общих условий проекта."
            formula="Итого = Сумма расчётов + Надбавка − Скидка + Корректировка цены" accentColor="neutral" align="right">
            <motion.span whileHover={{ opacity: 0.75 }} transition={{ duration }} className="inline-flex w-3.5 h-3.5 text-neutral-600 cursor-help">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            </motion.span>
          </CustomTooltip>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-950 tracking-tight whitespace-nowrap tabular-nums">{formatCurrency(totals.totalFinalPrice, currencySymbol)}</div>
          <div className="text-[10.5px] font-mono text-neutral-700 block font-bold">за весь проект</div>
        </div>
      </div>
      {onAgreedPriceChange && <ReceiptAgreedPrice scope="project" agreedPrice={totals.agreedPrice}
        calculatedPrice={totals.computedFinalPrice} currencySymbol={currencySymbol} onChange={onAgreedPriceChange} disabled={disabled}
        stale={priceStale} onConfirmPrice={onConfirmPrice} costPrice={totals.totalBaseCost}
        minimumPrice={totals.minOrderPrice}
        targetMargin={targetMargin} onTargetMarginChange={onTargetMarginChange} />}
      {totals.isBelowCost && <p role="status" className="mt-2 text-xs font-mono text-rose-950">Цена ниже себестоимости</p>}
      <div className="border-b border-dashed border-neutral-600/35 my-3" />
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-600 font-medium"><span>AUTH · 0XKUMOCRM2026</span><span>PROJECT · ESTIMATE</span></div>
        <div className="flex items-center justify-center gap-[2px] h-6 py-0.5" aria-hidden="true">
          {[2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 2, 3, 1, 2, 1, 4, 1, 2, 3, 1, 2].map((width, index) => <div key={index} className="bg-neutral-950 h-full rounded-[0.5px]" style={{ width }} />)}
        </div>
      </div>
    </div>
    <div className="space-y-2 font-mono" style={{ paddingTop: 24 }}>
      <motion.button type="button" onClick={onAddItem} aria-label="Добавить деталь" disabled={disabled}
        whileHover={{ opacity: 0.85 }} transition={{ duration }} style={{ backgroundColor: 'var(--cockpit-accent-color)', color: '#090909' }}
        className="w-full h-11 rounded-full font-bold text-xs flex items-center justify-center gap-2 cursor-pointer">
        <Plus className="w-3.5 h-3.5" />Добавить деталь
      </motion.button>
      {onCreateOrder && <motion.button type="button" onClick={onCreateOrder} disabled={disabled} whileHover={{ opacity: 0.85 }} transition={{ duration }}
        className="w-full min-h-11 rounded border border-neutral-600/40 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />Оформить весь проект
      </motion.button>}
      {onCreate && <>
        <div className="grid grid-cols-2 gap-2">
          {([{ kind: 'collection', label: 'Коллекция', ariaLabel: 'Новая коллекция', icon: FolderPlus }, { kind: 'assembly', label: 'Сборка', ariaLabel: 'Новая сборка', icon: Boxes }] as const).map(action => <motion.button key={action.kind} type="button" aria-label={action.ariaLabel}
            onClick={() => onCreate(action.kind)} disabled={disabled} whileHover={{ opacity: 0.85 }} transition={{ duration }}
            className="h-9 rounded-xl border border-neutral-950/30 text-neutral-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
            <action.icon className="w-3.5 h-3.5 shrink-0" />{action.label}
          </motion.button>)}
        </div>
      </>}
    </div>
    </div>
  </PaperSurface>;
}
