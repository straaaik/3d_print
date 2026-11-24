'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Copy, Plus, Trash2, HelpCircle } from 'lucide-react';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { CustomTooltip } from '../../shared/ui/Tooltip';
import { ReceiptNoMarkupNote } from '../../shared/ui/CalculationReceipt';
import { PaperSurface } from '../../shared/ui/PaperSurface';
import { ReceiptAgreedPrice } from '../../shared/ui/ReceiptAgreedPrice';
import { usePaperTurn } from '../../shared/ui/PaperTurn/usePaperTurn';
import { PAPER_DEPTH_X, PAPER_DEPTH_Y, RECEIPT_STACK_INSET, TAB_RAIL_TOP, TAB_RAIL_HEIGHT, receiptTabLayout } from '../../shared/ui/PaperTurn/stackLayout';
import { addDraftItem, removeDraftItem, type CalculationDraft, type CalculatorFormDraft } from '../../shared/lib/calculationDraft';
import { calculateProjectResources } from '../../shared/lib/formulas';
import { formatCurrency } from '../../shared/lib/format';
import type { ProjectWorkspaceLine } from './ProjectWorkspaceControls';

type DraftUpdate = (change: CalculationDraft | ((draft: CalculationDraft) => CalculationDraft)) => void;
type TicketItem = { id: string; name: string; form?: Partial<CalculatorFormDraft> };
const PAPER = 'bg-[var(--cockpit-accent-color,#D2CCBB)] text-neutral-950';

export interface ActiveReceiptSlot { index: number; count: number; item?: TicketItem | null; line?: ProjectWorkspaceLine }
export interface ReceiptPaperTicketProps {
  item?: TicketItem | null; line?: ProjectWorkspaceLine; currencySymbol?: string;
  showActions?: boolean; actions?: React.ReactNode; headerSlot?: React.ReactNode;
  onOpen?: () => void; openAriaLabel?: string; orderNumber?: number; hasCardBehind?: boolean;
  onNameChange?: (name: string) => void; className?: string;
  onAgreedPriceChange?: (price: number | null) => void; priceEditorDisabled?: boolean;
  priceStale?: boolean; onConfirmPrice?: () => void; targetMargin?: number; onTargetMarginChange?: (value: number) => void;
}

function PaperRow({ label, value, currency }: { label: string; value: number; currency: string }) {
  return <div className="flex items-baseline justify-between text-xs font-mono gap-2"><span>{label}</span><span className="font-bold whitespace-nowrap tabular-nums">{formatCurrency(value, currency)}</span></div>;
}

/** Original production paper, displaying the central calculation engine's result. */
export function ReceiptPaperTicket({ item, line, currencySymbol = '₽', showActions = true, actions,
  headerSlot, onOpen, openAriaLabel, onNameChange, onAgreedPriceChange, priceEditorDisabled = false,
  priceStale, onConfirmPrice, targetMargin, onTargetMarginChange, className = '' }: ReceiptPaperTicketProps) {
  if (!item || !line) return null;
  const result = line.result;
  const quantity = String(line.quantity);
  const safeQuantity = Math.max(1, line.quantity);
  const selectedPrinter = line.inputs?.printer;
  const selectedFilament = line.inputs?.filament;
  const weightG = line.inputs?.weightG ?? 0;
  const totalPrintHours = calculateProjectResources([line]).printHours;
  const powerKwH = totalPrintHours * (selectedPrinter?.power_w ?? 0) / 1000;
  const currentDefect = line.inputs?.defectPercent ?? line.inputs?.settings?.default_defect_percent ?? 5;
  const calcIsOwnerLabor = result.isOwnerLabor;
  const currentLaborMinutes = result.effectiveLaborMinutes;
  const markupRatio = (1 + result.appliedMarkupPercent / 100).toFixed(1);
  const printMarkupAmount = Math.max(0, result.printFinalPrice - result.totalBaseCost);
  return <PaperSurface as="section" aria-label={`Смета · ${item.name}`} data-receipt-paper className={`${PAPER} min-w-0 p-5 select-none ${className}`}>
    {headerSlot}
              <div>
                {/* 1. Верхняя шапка чека */}
                <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] sm:text-[11px] text-neutral-700 tracking-wider font-medium">
                  <span className="font-bold text-neutral-900">KUMO CRM · PRODUCTION</span>
                  <span>№ KUMO-CALC-2026</span>
                </div>

                {/* Пунктирный разделитель */}
                <div className="border-b border-dashed border-neutral-600/30 my-2.5" />

                {/* 2. Заголовок чека */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    {onNameChange ? <input aria-label="Название активного расчёта" value={item.name} onChange={event => onNameChange(event.target.value)} placeholder="Название расчёта" className="min-w-0 w-full bg-transparent text-xl sm:text-2xl font-bold font-sans tracking-tight text-neutral-950 leading-tight outline-none border-b border-transparent focus:border-neutral-950/40" /> : <h3 className="min-w-0 flex-1 text-xl sm:text-2xl font-bold font-sans tracking-tight text-neutral-950 leading-tight truncate border-b border-transparent">{item.name}</h3>}
                    {parseInt(quantity) > 1 && (
                      <span className="text-xs font-mono font-bold text-neutral-800 whitespace-nowrap tabular-nums shrink-0">
                        ~{formatCurrency(result.totalFinalPrice / safeQuantity, currencySymbol)}/шт.
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-700 font-mono mt-0.5">
                    {selectedPrinter?.name || '3D Принтер'} · {selectedFilament?.name || 'Пластик'}
                  </p>
                </div>

                {/* 3. Группа 1: СЕБЕСТОИМОСТЬ (РАСХОДЫ) */}
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-600">
                      СЕБЕСТОИМОСТЬ
                    </span>
                    <span className="text-[10px] font-mono text-neutral-600">
                      прямые затраты
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs font-mono text-neutral-800">
                    <div className="flex items-baseline justify-between">
                      <span className="min-w-0">• Пластик ({weightG || 0} г)</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                      <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(result.materialCost, currencySymbol)}</span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <span className="min-w-0">• Амортизация ({totalPrintHours.toFixed(2)} ч)</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                      <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(result.depreciationCost, currencySymbol)}</span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <span className="min-w-0">• Электроэнергия ({powerKwH.toFixed(2)} кВт·ч)</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                      <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(result.electricityCost, currencySymbol)}</span>
                    </div>

                    {result.defectCost > 0 && (
                      <div className="flex items-baseline justify-between">
                        <span className="min-w-0">• Брак ({currentDefect}%)</span>
                        <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                        <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(result.defectCost, currencySymbol)}</span>
                      </div>
                    )}

                    {!calcIsOwnerLabor && result.laborCost > 0 && (
                      <div className="flex items-baseline justify-between">
                        <span className="min-w-0">• Ручной труд ({currentLaborMinutes} мин){result.laborMode === 'cost_no_markup' && <>{' '}<ReceiptNoMarkupNote /></>}</span>
                        <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                        <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(result.laborCost, currencySymbol)}</span>
                      </div>
                    )}

                    {/* Дополнительные расходы в себестоимость */}
                    {result.customCostsBreakdown.filter(item => item.target === 'cost').map((item) => (
                      <div key={item.id} className="flex items-baseline justify-between">
                        <span className={`min-w-0 [overflow-wrap:anywhere] ${item.mode === 'cost_no_markup' ? 'flex-1' : ''}`}>• {item.name}{item.mode === 'cost_no_markup' && <>{' '}<ReceiptNoMarkupNote /></>}</span>
                        <span className={`mx-2 border-b border-dotted border-neutral-600/40 ${item.mode === 'cost_no_markup' ? 'w-4 shrink-0' : 'flex-1'}`} />
                        <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(item.totalAmount, currencySymbol)}</span>
                      </div>
                    ))}

                    {/* Подитог себестоимости */}
                    <div className="flex justify-between pt-1.5 border-t border-neutral-600/30 text-xs font-mono font-bold text-neutral-950">
                      <span>Итого себестоимость:</span>
                      <span className="whitespace-nowrap tabular-nums">{formatCurrency(result.totalBaseCost, currencySymbol)}</span>
                    </div>
                  </div>
                </div>

                {/* The surface contour cuts both edges at this perforation. */}
                <div data-paper-perforation className="relative my-4 -mx-5 flex items-center">
                  <div className="border-b border-dashed border-neutral-600/40 w-full" />
                </div>

                {/* 5. Группа 2: НАЦЕНКА И ПРИБЫЛЬ */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-600">
                      НАЦЕНКА И ПРИБЫЛЬ
                    </span>
                    <span className="text-[10px] font-mono text-neutral-600">
                      доход мастерской
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs font-mono text-neutral-800">
                    <div className="flex items-baseline justify-between">
                      <span className="min-w-0">• Наценка ({markupRatio}x / +{result.appliedMarkupPercent}%)</span>
                      <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                      <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">+{formatCurrency(printMarkupAmount, currencySymbol)}</span>
                    </div>

                    {calcIsOwnerLabor && result.laborCost > 0 && (
                      <div className="flex items-baseline justify-between">
                        <span className="min-w-0">• Личный труд ({currentLaborMinutes} мин)</span>
                        <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                        <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">+{formatCurrency(result.laborCost, currencySymbol)}</span>
                      </div>
                    )}

                    {result.urgencyCost > 0 && (
                      <div className="flex items-baseline justify-between">
                        <span className="min-w-0">• Надбавка</span>
                        <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                        <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">+{formatCurrency(result.urgencyCost, currencySymbol)}</span>
                      </div>
                    )}

                    {result.isMinOrderApplied && <PaperRow label="Минимальная цена" value={result.computedFinalPrice} currency={currencySymbol} />}
                    {result.agreedPrice !== null && <>
                      <PaperRow label="Расчётная цена" value={result.computedFinalPrice} currency={currencySymbol} />
                      <PaperRow label="Корректировка цены" value={result.priceAdjustment} currency={currencySymbol} />
                      <PaperRow label="Согласованная цена" value={result.agreedPrice} currency={currencySymbol} />
                    </>}

                    {result.discountTotal > 0 && (
                      <div className="flex items-baseline justify-between text-emerald-900 font-bold">
                        <span className="min-w-0">• Скидка на расчёт</span>
                        <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                        <span className="whitespace-nowrap tabular-nums">-{formatCurrency(result.discountTotal, currencySymbol)}</span>
                      </div>
                    )}

                    {/* Дополнительные услуги в прибыль */}
                    {result.customCostsBreakdown.filter(item => item.target === 'profit').map((item) => (
                      <div key={item.id} className="flex items-baseline justify-between">
                        <span className="min-w-0">• {item.name}</span>
                        <span className="flex-1 mx-2 border-b border-dotted border-neutral-600/40" />
                        <span className="font-bold text-neutral-950 shrink-0 whitespace-nowrap tabular-nums">+{formatCurrency(item.totalAmount, currencySymbol)}</span>
                      </div>
                    ))}

                    {/* Подитог чистой прибыли */}
                    <div className="flex justify-between pt-1.5 border-t border-neutral-600/30 text-xs font-mono font-bold text-neutral-950">
                      <span>Чистая прибыль:</span>
                      <span className={`font-bold whitespace-nowrap tabular-nums ${result.profitTotal < 0 ? 'text-rose-950' : 'text-emerald-900'}`}>{result.profitTotal >= 0 ? '+' : ''}{formatCurrency(result.profitTotal, currencySymbol)} ({result.marginPercent}%)</span>
                    </div>

                    {parseInt(quantity) > 1 && (
                      <div className="flex justify-between text-neutral-700 text-[11px] pt-0.5">
                        <span>Цена за 1 шт.:</span>
                        <span className="whitespace-nowrap tabular-nums">{formatCurrency(result.totalFinalPrice / safeQuantity, currencySymbol)} / шт.</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 6. Итого к оплате (Крупный блок с ценой) */}
                <div className="pt-3 border-t border-neutral-500/40 mt-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-mono font-bold tracking-wider text-neutral-700 uppercase">
                      ИТОГО К ОПЛАТЕ
                    </span>
                    <CustomTooltip
                      title="Итоговая расчетная цена"
                      description="Окончательная расчетная стоимость для клиента с учетом себестоимости, наценки, труда, услуг и скидок."
                      formula="Итого = Себестоимость + Наценка и прибыль"
                      accentColor="neutral"
                      align="right"
                    >
                      <motion.span whileHover={{ color: '#0a0a0a' }} className="inline-flex w-3.5 h-3.5 text-neutral-600 cursor-help">
                        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      </motion.span>
                    </CustomTooltip>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-950 tracking-tight whitespace-nowrap tabular-nums">
                      {formatCurrency(result.totalFinalPrice, currencySymbol)}
                    </div>
                    <div className="text-[10.5px] font-mono text-neutral-700 block font-bold whitespace-nowrap tabular-nums">
                      {parseInt(quantity) > 1
                        ? `${formatCurrency(result.totalFinalPrice / safeQuantity, currencySymbol)} / шт. (за ${quantity} шт.)`
                        : 'за 1 шт.'}
                    </div>
                  </div>
                </div>

                {onAgreedPriceChange && <ReceiptAgreedPrice scope="item" agreedPrice={result.agreedPrice}
                  calculatedPrice={result.computedFinalPrice} currencySymbol={currencySymbol} onChange={onAgreedPriceChange} disabled={priceEditorDisabled}
                  stale={priceStale} onConfirmPrice={onConfirmPrice} costPrice={result.totalBaseCost}
                  minimumPrice={result.minOrderPrice}
                  targetMargin={targetMargin} onTargetMarginChange={onTargetMarginChange} />}
                {result.isBelowCost && <p role="status" className="mt-2 text-xs font-mono text-rose-950">Цена ниже себестоимости</p>}
                {/* 7. Подвал чека: Аутентификация и штрихкод */}
                <div className="border-b border-dashed border-neutral-600/35 my-3" />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-600 font-medium">
                    <span>AUTH · 0XKUMOCRM2026</span>
                    <span>CLIENT · ESTIMATE</span>
                  </div>

                  {/* Штрихкод */}
                  <div className="flex items-center justify-center gap-[2px] h-6 py-0.5">
                    {[2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2].map((w, i) => (
                      <div key={i} className="bg-neutral-950 h-full rounded-[0.5px]" style={{ width: `${w}px` }} />
                    ))}
                  </div>
                </div>
              </div>


    {onOpen && <CockpitButton onClick={onOpen} aria-label={openAriaLabel}>Открыть расчёт</CockpitButton>}
    {showActions && actions}
  </PaperSurface>;
}

export interface ReceiptStackProps {
  draft: CalculationDraft; lines: ProjectWorkspaceLine[]; onUpdate: DraftUpdate;
  renderActive: (slot: ActiveReceiptSlot) => React.ReactNode; currency?: string;
  hideToolbar?: boolean;
  actions?: React.ReactNode; header?: React.ReactNode;
  showTabs?: boolean;
}
/** Only the presented leaf contributes to layout; hidden leaves keep their natural size for capture. */
export function ReceiptStack({ draft, lines, onUpdate, renderActive, actions, header, hideToolbar = false, showTabs = true }: ReceiptStackProps) {
  const reduceMotion = useReducedMotion();
  const [scrollOffset, setScrollOffset] = useState(0);
  const drag = useRef({ y: 0, offset: 0, moved: false });
  const bookRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const wantedId = draft.activeItemId;
  const multiple = draft.items.length > 1;
  const showRail = multiple && showTabs;
  // A project with many positions must not rasterize every leaf into GPU textures.
  const animatePaper = multiple && !reduceMotion && draft.items.length <= 12;
  const bodyKeys = draft.items.map(item => JSON.stringify([item.name, lines.find(line => line.id === item.id)]));
  const turn = usePaperTurn(bookRef, footerRef, hostRef, wantedId, animatePaper,
    draft.items.map(item => item.id), bodyKeys, scrollOffset);
  const shownId = draft.items.some(item => item.id === turn.shownId) ? turn.shownId : wantedId;
  const { height: tabHeight, step: tabStep, maxScroll: railScroll } = receiptTabLayout(draft.items.length);
  const maxScroll = showRail ? railScroll : 0;
  const offset = Math.min(scrollOffset, maxScroll);
  useLayoutEffect(() => {
    const book = bookRef.current, footer = footerRef.current;
    if (!book || !footer) return;
    const update = () => book.style.setProperty('--receipt-footer-height', `${footer.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const book = bookRef.current;
    if (!book || !maxScroll) return;
    const onWheel = (event: WheelEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-receipt-tab]')) return;
      event.preventDefault();
      setScrollOffset(previous => Math.max(0, Math.min(maxScroll, previous + event.deltaY)));
    };
    book.addEventListener('wheel', onWheel, { passive: false });
    return () => book.removeEventListener('wheel', onWheel);
  }, [maxScroll]);
  return <section aria-label="Чеки расчётов" data-active-receipt={draft.activeItemId}
    data-receipt-motion={animatePaper ? 'paper' : 'simple'}
    data-preview-receipt={wantedId} data-presented-receipt={shownId}
    style={{ paddingLeft: multiple ? RECEIPT_STACK_INSET : 0 }}
    className={`space-y-3 min-w-0 ${showRail ? '[--receipt-tab-width:36px] sm:[--receipt-tab-width:40px]' : '[--receipt-tab-width:0px]'}`}>
    {header && <div className="pr-[var(--receipt-tab-width)]">{header}</div>}
    {!hideToolbar && <div className="flex flex-wrap gap-2">
      <CockpitButton icon={Plus} onClick={() => onUpdate(previous => addDraftItem(previous))}>Добавить расчёт</CockpitButton>
      <CockpitButton icon={Copy} onClick={() => onUpdate(previous => addDraftItem(previous, undefined, previous.activeItemId))}>Копировать</CockpitButton>
      <CockpitButton icon={Trash2} disabled={draft.items.length === 1} onClick={() => onUpdate(previous => removeDraftItem(previous, previous.activeItemId))}>Удалить</CockpitButton>
    </div>}
    <div ref={bookRef} className="relative isolate min-w-0 pr-[var(--receipt-tab-width)]"
      role={showRail ? 'navigation' : undefined} aria-label={showRail ? 'Корешки расчётов' : undefined}>
          <div className="grid min-w-0">
            {draft.items.map((item, index) => {
              const shown = item.id === shownId;
              const moving = turn.movingIds.includes(item.id);
              const rank = Math.max(0, turn.order.indexOf(item.id));
              const depth = Math.min(3, rank);
              const top = TAB_RAIL_TOP + index * tabStep - offset;
              const active = item.id === draft.activeItemId;
              return <div key={item.id} data-receipt-leaf={item.id} data-receipt-backing={!shown ? 'true' : undefined}
                className={`${shown ? 'relative' : 'absolute left-0 top-0 h-full overflow-hidden'} min-w-0 w-[calc(100%+var(--receipt-tab-width))]`}
                style={{ gridArea: '1 / 1', zIndex: 30 - rank, pointerEvents: 'none',
                  opacity: moving ? 0 : 1,
                  transform: `translate(${-depth * PAPER_DEPTH_X}px, ${depth * PAPER_DEPTH_Y}px)`,
                  filter: `brightness(${1 - depth * 0.065}) drop-shadow(0 3px 4px rgba(0,0,0,0.2))` }}>
                <div id={`receipt-sheet-${item.id}`} data-receipt-sheet={item.id} aria-hidden={!shown} inert={!shown || moving}
                  className="relative min-w-0 w-[calc(100%-var(--receipt-tab-width))]"
                  style={{ pointerEvents: shown && !moving ? 'auto' : 'none' }}>
                  {renderActive({ index, count: draft.items.length, item,
                    line: lines.find(line => line.id === item.id) })}
                </div>
                <div data-receipt-paper-extension aria-hidden="true"
                  className={`${PAPER} absolute left-0 top-full w-[calc(100%-var(--receipt-tab-width))] h-[var(--receipt-footer-height,0px)]`} />
                {showRail && <motion.button type="button" aria-label={`Открыть расчёт ${index + 1}: ${item.name}`}
            aria-current={active ? 'true' : undefined} aria-controls={`receipt-sheet-${item.id}`} title={item.name}
            data-receipt-tab={item.id}
            onFocus={() => {
              const row = index * tabStep;
              setScrollOffset(Math.max(0, Math.min(maxScroll, Math.max(row + tabHeight + depth * PAPER_DEPTH_Y - TAB_RAIL_HEIGHT, Math.min(offset, row)))));
            }}
            onPointerDown={event => {
              drag.current = { y: event.clientY, offset, moved: false };
              if (maxScroll && (event.pointerType === 'touch' || event.pointerType === 'pen')) event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              if (!maxScroll || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const delta = drag.current.y - event.clientY;
              if (Math.abs(delta) > 6) drag.current.moved = true;
              setScrollOffset(Math.max(0, Math.min(maxScroll, drag.current.offset + delta)));
            }}
            onClick={() => {
              if (drag.current.moved) { drag.current.moved = false; return; }
              onUpdate(previous => previous.activeItemId === item.id ? previous : { ...previous, activeItemId: item.id });
            }}
            initial={false} animate="rest" whileHover="highlight" whileFocus="highlight" whileTap="pressed"
            variants={{ rest: {}, highlight: {}, pressed: {} }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
            style={{ top, height: tabHeight, left: 'calc(100% - var(--receipt-tab-width) - 1px)', width: 'var(--receipt-tab-width)', pointerEvents: 'auto',
              touchAction: maxScroll ? 'none' : 'auto',
              clipPath: `inset(${Math.max(0, TAB_RAIL_TOP - top)}px -8px ${Math.max(0, top + tabHeight - TAB_RAIL_TOP - TAB_RAIL_HEIGHT)}px 0)` }}
            className={`${PAPER} absolute min-w-0 rounded-r-[3px] font-mono text-[9px] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-neutral-950/70`}>
            <motion.span data-receipt-tab-surface aria-hidden="true" className="absolute inset-0 rounded-r-[3px]"
              style={{ transformOrigin: 'left center', backgroundImage: `linear-gradient(90deg, var(--cockpit-accent-color, #D2CCBB), ${active ? 'color-mix(in srgb, var(--cockpit-accent-color, #D2CCBB) 88%, black)' : 'var(--cockpit-accent-color, #D2CCBB)'} 12px)` }}
              variants={{ rest: { scaleX: 1 }, highlight: { scaleX: reduceMotion ? 1 : 1.15 }, pressed: { scaleX: reduceMotion ? 1 : 1.07 } }}>
              <motion.span className="absolute inset-0 rounded-r-[3px]" style={{ backgroundImage: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.14) 12px)' }}
                variants={{ rest: { opacity: 0 }, highlight: { opacity: 1 }, pressed: { opacity: 0 } }} />
            </motion.span>
            <motion.span className="absolute inset-0 pointer-events-none" variants={{ rest: { x: 0 }, highlight: { x: reduceMotion ? 0 : 3 }, pressed: { x: reduceMotion ? 0 : 1.5 } }}>
            <span data-receipt-tab-number className="absolute inset-x-0 top-2 text-center text-[10px] font-bold text-neutral-700 tabular-nums">{String(index + 1).padStart(2, '0')}</span>
            <span data-receipt-tab-name className="absolute left-1/2 top-[calc(50%+8px)] block truncate text-center leading-tight"
              style={{ width: tabHeight - 28, transform: 'translate(-50%, -50%) rotate(90deg)' }}>
              <motion.span className="block truncate" variants={{ rest: { scale: 1, color: '#404040' }, highlight: { scale: reduceMotion ? 1 : 1.06, color: '#0a0a0a' }, pressed: { scale: 1, color: '#0a0a0a' } }}
                transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}>{item.name || 'Без названия'}</motion.span>
            </span>
            </motion.span>
          </motion.button>}
              </div>;
            })}
          </div>
      <div ref={footerRef} data-receipt-footer className={`${PAPER} relative z-[90] shadow-[0_24px_42px_rgba(0,0,0,0.3)]`}>{actions}</div>
      <div ref={hostRef} data-paper-turn-host aria-hidden="true" className="absolute pointer-events-none z-[80]" style={{ visibility: 'hidden' }} />
    </div>
  </section>;
}

