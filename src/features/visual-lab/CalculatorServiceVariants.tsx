'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowRight, Check, ChevronDown, Package, Plus, Search, Sparkles, X } from 'lucide-react';
import type { CustomCostItem } from '../../shared/types';
import { DEFAULT_COST_CATEGORIES } from '../../shared/lib/costCategories';
import { NumberInput } from '../../shared/ui/NumberInput';
import { ServiceOptionBadge } from '../../shared/ui/ServiceOptionBadge';
import { StatCardAction } from '../../shared/ui/StatCard';
import { formatCurrency } from '../../shared/lib/format';
import { applyServiceBundle, commitPreparedService, nextServiceMode, prepareService, serviceBundles,
  serviceModeNames, toggleService, updateService, type ServiceLabState, type ServiceStage } from './calculatorServicesDemo';

export interface ServiceVariantProps {
  state: ServiceLabState;
  onChange: React.Dispatch<React.SetStateAction<ServiceLabState>>;
  quantity: number;
  markup: number;
}
function Action({ children, onClick, label, pressed, className = '' }: {
  children: React.ReactNode; onClick: () => void; label?: string; pressed?: boolean; className?: string;
}) {
  return <motion.button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick}
    whileHover={{ opacity: 0.72 }} transition={{ duration: 0.15 }}
    className={`inline-flex min-w-0 items-center justify-center gap-1 rounded border border-current/20 px-2 py-1 text-[11px] leading-tight cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}>{children}</motion.button>;
}
function Expand({ open, children }: { open: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  return <AnimatePresence initial={false}>{open && <motion.div initial={{ height: 0, opacity: 0 }}
    animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
    transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }} className="min-w-0 overflow-hidden">
    {children}
  </motion.div>}</AnimatePresence>;
}
function Icon({ id, className = 'h-4 w-4' }: { id: string; className?: string }) {
  const Component = DEFAULT_COST_CATEGORIES.find(row => row.id === id)?.icon ?? Package;
  return <Component className={className} />;
}
function Editor({ item, change, quantity, markup, light = false, compact = false, hidePrice = false }: {
  item: CustomCostItem; change: (patch: Partial<CustomCostItem>) => void; quantity: number; markup: number; light?: boolean; compact?: boolean; hidePrice?: boolean;
}) {
  const mode = item.mode ?? 'cost_with_markup';
  const batch = item.amount * (item.isPerUnit ? quantity : 1);
  const retail = batch * (mode === 'cost_with_markup' ? 1 + markup / 100 : 1);
  return <div data-service-editor={item.id} className={`space-y-2 pt-3 min-w-0 ${light ? '[&_input]:!text-current [&_span]:!text-current' : ''}`}>
    {!hidePrice && <div className="flex flex-wrap items-baseline justify-between gap-2">
      <NumberInput variant="inline" label={`Цена: ${item.name}`} aria-label={`Цена: ${item.name}`} value={item.amount}
        min={0} unit="₽" className={compact ? '!text-lg' : '!text-2xl'} onChange={value => change({ amount: value ?? 0 })} />
      <span className="text-[10px] opacity-60">{item.isPerUnit ? 'за 1 шт.' : 'за всю партию'}</span>
    </div>}
    <div className="flex flex-wrap gap-1.5">
      <Action label={`Тираж услуги: ${item.name}`} pressed={Boolean(item.isPerUnit)} onClick={() => change({ isPerUnit: !item.isPerUnit })}>
        {item.isPerUnit ? 'За штуку' : 'За партию'}<ArrowRight className="h-3 w-3" />
      </Action>
      <Action label={`Учёт: ${item.name}`} onClick={() => change({ mode: nextServiceMode(mode) })}>
        {serviceModeNames[mode]}<ArrowRight className="h-3 w-3" />
      </Action>
    </div>
    <p className="text-[10px] leading-relaxed opacity-60">{mode === 'profit_only' ? 'Сумма услуги идёт в прибыль' :
      mode === 'cost_no_markup' ? 'В себестоимость и цену без наценки' : `В себестоимость · наценка ${markup}%`}
      <span className="block">В чеке за {quantity} шт.: {formatCurrency(retail)}</span></p>
  </div>;
}
const patcher = (onChange: ServiceVariantProps['onChange'], id: string) => (patch: Partial<CustomCostItem>) =>
  onChange(previous => updateService(previous, id, patch));

/** The original console badge changes its contents without changing its dimensions. */
export function NativeServices(props: ServiceVariantProps) {
  const { state, onChange } = props;
  const [newServiceId, setNewServiceId] = useState<string | null>(null);
  return <div className="@container space-y-4 font-mono">
    <div className="text-[11px] uppercase tracking-wider text-neutral-400">Дополнительные услуги и опции</div>
    <div className="grid grid-cols-1 gap-2 @min-[760px]:grid-cols-2">{state.items.map(item =>
      <ServiceOptionBadge key={item.id} item={item}
        onToggle={() => onChange(previous => toggleService(previous, item.id))}
        onChange={patcher(onChange, item.id)} startEditingName={newServiceId === item.id}
        onRemove={DEFAULT_COST_CATEGORIES.some(row => row.id === item.id) ? undefined :
          () => onChange(previous => ({ ...previous, items: previous.items.filter(row => row.id !== item.id) }))} />)}
      <StatCardAction className="h-9 justify-start" aria-label="Добавить свою услугу" onClick={() => {
        const id = crypto.randomUUID();
        onChange(previous => ({ ...previous, items: [...previous.items, { id, name: 'Своя услуга', amount: 0,
          isEnabled: true, isPerUnit: false, mode: 'cost_no_markup' }] }));
        setNewServiceId(id);
      }}><Plus className="h-3 w-3" />Своя услуга</StatCardAction>
    </div>
  </div>;
}

/** Entering a price activates a paper line; checking it can also enable or remove it. */
export function PaperServices(props: ServiceVariantProps) {
  const { state, onChange } = props;
  return <div className="bg-[#e9e2d2] p-4 text-[#39362e] sm:p-7">
    <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-current pb-4">
      <h3 className="font-serif text-3xl">Сервисный лист</h3><span className="font-mono text-[10px]">ПАРТИЯ / {props.quantity} ШТ.</span>
    </div>
    <ol className="mt-2 font-mono">{state.items.map((item, index) => <li key={item.id} data-service-cell={item.id}
      className="border-b border-dashed border-current/25 py-3">
      <div className="flex min-w-0 items-center gap-3"><motion.button type="button" aria-label={`Услуга: ${item.name}`} aria-pressed={item.isEnabled}
        whileHover={{ opacity: 0.6 }} onClick={() => onChange(previous => toggleService(previous, item.id))}
        className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs cursor-pointer focus-visible:outline focus-visible:outline-2">
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center border border-current ${item.isEnabled ? 'bg-[#39362e] text-[#e9e2d2]' : ''}`}>
          {item.isEnabled && <Check className="h-3 w-3" />}</span>
        <span className="text-[9px] opacity-50">{String(index + 1).padStart(2, '0')}</span>
        <span className="min-w-0 flex-1">{item.name}</span>
      </motion.button>
      <div className={`shrink-0 [&_input]:!text-current [&_span]:!text-current ${item.isEnabled ? '' : 'opacity-40'}`}>
        <NumberInput variant="inline" label={`Цена: ${item.name}`} aria-label={`Цена: ${item.name}`} className="!text-base max-w-20"
          value={item.amount} min={0} unit="₽" onChange={value => onChange(previous => updateService(previous, item.id, { amount: value ?? 0, isEnabled: true }))} />
      </div></div>
      <Expand open={item.isEnabled}><div className="pl-7"><Editor {...props} item={item} change={patcher(onChange, item.id)} light hidePrice /></div></Expand>
    </li>)}</ol>
    <div className="mt-5 flex flex-wrap justify-between gap-2 font-mono text-[10px] uppercase"><span>Вписать цену · включить строку</span><span>КУМО</span></div>
  </div>;
}

/** A pill first holds a draft, then confirms it into the quote. */
export function PillServices(props: ServiceVariantProps) {
  const { state, onChange } = props;
  return <div className="rounded-[28px] bg-[#e3eee6] p-4 text-[#173b2f] sm:p-7">
    <div className="mb-5 flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#2d8060]" /><h3 className="text-xl font-semibold tracking-tight">Добавим немного заботы</h3></div>
    <div className="flex flex-wrap items-start gap-2">{state.items.map(item => {
      const editing = state.draft?.id === item.id;
      return <div key={item.id} data-service-cell={item.id}
        className={`min-w-0 max-w-full rounded-[22px] border p-3 ${editing ? 'w-full border-[#173b2f]/25 bg-[#f8fbf9] sm:w-[280px]' : item.isEnabled ? 'border-transparent bg-[#c4dfce]' : 'border-[#173b2f]/15 bg-white/30'}`}>
        <motion.button type="button" aria-label={`Услуга: ${item.name}`} aria-pressed={item.isEnabled}
          onClick={() => onChange(previous => prepareService(previous, item.id))} whileHover={{ opacity: 0.65 }}
          className="flex w-full items-center gap-2 text-left text-xs font-medium cursor-pointer focus-visible:outline focus-visible:outline-2">
          <Icon id={item.id} /><span className="min-w-0">{item.name}</span>
          {item.isEnabled ? <Check className="ml-auto h-3 w-3" /> : <Plus className="ml-auto h-3 w-3" />}
        </motion.button>
        <Expand open={editing}>{state.draft && editing && <>
          <Editor {...props} item={state.draft} light change={patch => onChange(previous => ({ ...previous,
            draft: previous.draft ? { ...previous.draft, ...patch } : null }))} />
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Action label={`Подтвердить: ${item.name}`} className="bg-[#173b2f] text-[#eff9f2] !rounded-full" onClick={() => onChange(commitPreparedService)}><Check className="h-3 w-3" />{item.isEnabled ? 'Сохранить' : 'В чек'}</Action>
            <Action label="Отменить параметры" className="!rounded-full" onClick={() => onChange(previous => ({ ...previous, draft: null, openId: null }))}>Отмена</Action>
            {item.isEnabled && <Action label={`Убрать: ${item.name}`} className="!rounded-full" onClick={() => onChange(previous => ({ ...updateService(previous, item.id, { isEnabled: false }), draft: null }))}>Убрать</Action>}
          </div>
        </>}</Expand>
      </div>;
    })}</div>
    <p className="mt-6 text-xs text-[#496859]">Цена попадёт в чек после нажатия «В чек».</p>
  </div>;
}

const stages: { id: ServiceStage; name: string; code: string }[] = [
  { id: 'before', name: 'Подготовка', code: '01' }, { id: 'finish', name: 'После печати', code: '02' }, { id: 'dispatch', name: 'Передача', code: '03' },
];
const defaultStage = (id: string): ServiceStage => ['modeling', 'scanning'].includes(id) ? 'before' : ['package', 'delivery', 'tax'].includes(id) ? 'dispatch' : 'finish';
/** Adding a service places it on its work stage; parameters stay in that tile. */
export function BoardServices(props: ServiceVariantProps) {
  const { state, onChange } = props;
  return <div className="space-y-5 bg-[#152744] p-4 text-[#dbe9ff] sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-xl font-bold">План работ</h3><span className="font-mono text-[10px] text-[#9db6da]">УСЛУГИ ПО ЭТАПАМ</span></div>
    <div className="flex flex-wrap gap-2">{state.items.filter(row => !row.isEnabled).map(item => <Action key={item.id}
      label={`Услуга: ${item.name}`} className="!rounded-none bg-[#253e62]" onClick={() => onChange(previous => toggleService(previous, item.id))}>
      <Plus className="h-3 w-3" />{item.name}
    </Action>)}</div>
    <div className="grid items-start gap-3 md:grid-cols-3">{stages.map(stage => {
      const rows = state.items.filter(row => row.isEnabled && (state.stages[row.id] ?? defaultStage(row.id)) === stage.id);
      return <section key={stage.id} aria-label={stage.name} className="min-w-0 border-t-2 border-[#789dc6]/40 bg-[#0d1c32] p-3">
        <div className="mb-4 flex justify-between text-[11px] font-semibold"><span><span className="mr-2 text-[#789dc6]">{stage.code}</span>{stage.name}</span><span className="text-[#789dc6]">{rows.length}</span></div>
        <div className="space-y-3">{rows.map(item => <motion.div layout="position" key={item.id} data-service-cell={item.id}
          className="min-w-0 bg-[#2c466d] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold"><Icon id={item.id} /><span className="min-w-0 flex-1">{item.name}</span>
            <Action label={`Убрать: ${item.name}`} className="!border-0 !p-0" onClick={() => onChange(previous => toggleService(previous, item.id))}><X className="h-3 w-3" /></Action></div>
          <Editor {...props} item={item} compact change={patcher(onChange, item.id)} />
          <div className="mt-3"><Action label={`Этап: ${item.name}`} className="!rounded-none"
            onClick={() => onChange(previous => ({ ...previous, stages: { ...previous.stages, [item.id]: stages[(stages.findIndex(row => row.id === stage.id) + 1) % stages.length].id } }))}>
            Следующий этап<ArrowRight className="h-3 w-3" /></Action></div>
        </motion.div>)}</div>
        {rows.length === 0 && <p className="py-5 text-[11px] text-[#789dc6]">Выберите услугу сверху</p>}
      </section>;
    })}</div>
  </div>;
}

/** Search or Enter adds an option. A selected line expands in place for immediate editing. */
export function CommandServices(props: ServiceVariantProps) {
  const { state, onChange } = props;
  const [query, setQuery] = useState('');
  const rows = state.items.filter(row => row.isEnabled || row.name.toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru')));
  const add = (id: string) => onChange(previous => ({ ...updateService(previous, id, { isEnabled: true }), openId: id }));
  return <div className="border border-[#d4b06c]/25 bg-[#211e18] p-4 font-mono text-[#e9d6ae] sm:p-6">
    <div className="mb-5 flex justify-between gap-3 text-[11px] uppercase tracking-[0.15em]"><span>Каталог команд</span><span className="text-[#a89068]">SERVICES / ADD</span></div>
    <div className="flex items-center gap-2 border-b border-[#d4b06c]/40 pb-3"><Search className="h-4 w-4 shrink-0" />
      <input aria-label="Поиск услуг" value={query} placeholder="Найти услугу…" onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') { const first = rows.find(row => !row.isEnabled); if (first) add(first.id); } }}
        className="min-w-0 w-full bg-transparent text-sm outline-none placeholder-[#a89068]" />
      <span className="shrink-0 text-[9px] text-[#a89068]">ENTER ↵</span></div>
    <div className="mt-2">{rows.map(item => <div key={item.id} data-service-cell={item.id} className={`border-b border-current/10 px-2 ${item.isEnabled ? 'border-l-2 border-l-[#d4b06c] bg-[#d4b06c]/[0.05]' : ''}`}>
      <motion.button type="button" aria-label={`Услуга: ${item.name}`} aria-pressed={item.isEnabled}
        whileHover={{ backgroundColor: 'rgba(212,176,108,0.08)' }}
        onClick={() => item.isEnabled ? onChange(previous => ({ ...previous, openId: previous.openId === item.id ? null : item.id })) : add(item.id)}
        className="flex w-full items-center gap-3 py-3 text-xs text-left cursor-pointer focus-visible:outline focus-visible:outline-1">
        <span className="text-[#a89068]">{item.isEnabled ? '✓' : '+'}</span><span className="min-w-0 flex-1">{item.name}</span>
        {item.isEnabled && <span className="shrink-0 text-[10px]">{formatCurrency(item.amount)}</span>}<ChevronDown className="h-3 w-3 shrink-0" />
      </motion.button>
      <Expand open={item.isEnabled && state.openId === item.id}><div className="pb-3">
        <Editor {...props} item={item} change={patcher(onChange, item.id)} />
        <div className="mt-3"><Action label={`Убрать: ${item.name}`} onClick={() => onChange(previous => toggleService(previous, item.id))}>Убрать из чека</Action></div>
      </div></Expand>
    </div>)}</div>
    {rows.length === 0 && <p role="status" className="py-6 text-xs opacity-60">Услуга не найдена. Попробуйте «упаковка» или «доставка».</p>}
  </div>;
}

/** Choose a scenario to add several services; the chosen scenario expands into its own contents. */
export function BundleServices(props: ServiceVariantProps) {
  const { state, onChange } = props;
  return <div className="space-y-4 rounded-[26px] bg-[#eee8f0] p-4 text-[#4c3152] sm:p-6">
    <div className="flex items-center gap-2"><Sparkles className="h-4 w-4" /><h3 className="font-serif text-2xl">Как подготовим заказ?</h3></div>
    <div className="space-y-3">{serviceBundles.map((bundle, index) => {
      const selected = state.bundleId === bundle.id;
      return <div key={bundle.id} data-service-bundle={bundle.id} className={`min-w-0 overflow-hidden rounded-[18px] border ${selected ? 'border-[#72537a]/30 bg-[#ddd0e1]' : 'border-[#72537a]/10 bg-white/40'}`}>
        <motion.button type="button" aria-label={`Набор: ${bundle.name}`} aria-pressed={selected} whileHover={{ opacity: 0.7 }}
          onClick={() => onChange(previous => applyServiceBundle(previous, bundle.id))}
          className="flex w-full items-center gap-3 p-4 text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px]">
          <span className="font-serif text-3xl opacity-30">{index + 1}</span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{bundle.name}</span><span className="mt-1 block text-xs opacity-60">{bundle.detail}</span></span>
          {selected ? <X className="h-4 w-4 shrink-0" /> : <ArrowDown className="h-4 w-4 shrink-0" />}
        </motion.button>
        <Expand open={selected}><div className="space-y-3 px-4 pb-4">
          {state.items.filter(row => row.isEnabled).map(item => <div key={item.id} data-service-cell={item.id} className="rounded-xl bg-white/40 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold"><Icon id={item.id} /><span className="min-w-0 flex-1">{item.name}</span>
              <Action label={`Убрать: ${item.name}`} className="!border-0 !p-0" onClick={() => onChange(previous => updateService(previous, item.id, { isEnabled: false }))}><X className="h-3 w-3" /></Action></div>
            <Editor {...props} item={item} light compact change={patcher(onChange, item.id)} />
          </div>)}
          <div className="flex flex-wrap gap-1.5">{state.items.filter(row => !row.isEnabled).map(item => <Action key={item.id}
            label={`Услуга: ${item.name}`} className="!rounded-full bg-white/30" onClick={() => onChange(previous => updateService(previous, item.id, { isEnabled: true }))}><Plus className="h-3 w-3" />{item.name}</Action>)}</div>
        </div></Expand>
      </div>;
    })}</div>
    <p className="text-xs leading-relaxed opacity-60">Набор заменяет состав услуг. Цены можно изменить внутри; остальные услуги добавляются маленькими плашками.</p>
  </div>;
}
