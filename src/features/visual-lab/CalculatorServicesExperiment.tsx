'use client';

import React, { useMemo, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { Check, RotateCcw } from 'lucide-react';
import { NumberInput } from '../../shared/ui/NumberInput';
import { StatCardAction } from '../../shared/ui/StatCard';
import { usePersistentState } from '../../shared/lib/usePersistentState';
import { formatCurrency } from '../../shared/lib/format';
import { calculateServiceLab, createServiceLabState, serviceModeNames, type ServiceVariantId } from './calculatorServicesDemo';
import { BoardServices, BundleServices, CommandServices, NativeServices, PaperServices, PillServices } from './CalculatorServiceVariants';
import { VisualLabShell } from './VisualLabShell';

const variants: { id: ServiceVariantId; name: string; description: string; behavior: string; background: string; foreground: string }[] = [
  { id: 'native', name: 'Параметры внутри кнопки', description: 'Основной вариант · текстовые бейджи', behavior: 'Нажмите услугу: внутри появятся цена и бейджи «За деталь / За партию» и режима учёта. Размер плашки остаётся прежним. Крестик выключает услугу и сохраняет параметры; «Своя услуга» добавляет новую строку с редактируемым названием.',
    background: 'var(--color-neutral-950)', foreground: 'var(--color-neutral-200)' },
  { id: 'paper', name: 'Сервисный лист', description: 'Бумага · прямой ввод в строке', behavior: 'Впишите цену прямо в строку — услуга включится автоматически. Галочка включает или выключает строку; параметры учёта остаются внутри неё.',
    background: '#e9e2d2', foreground: '#39362e' },
  { id: 'pills', name: 'Мягкие плашки', description: 'Шалфей · сначала настроить', behavior: 'Плашка раскрывается для настройки. В чек услуга попадёт только после подтверждения; отмена сохранит прежние значения.',
    background: '#e3eee6', foreground: '#173b2f' },
  { id: 'board', name: 'План работ', description: 'Синий · услуги по этапам', behavior: 'Добавьте услугу из списка: она займёт место на своём этапе. Стоимость и учёт меняются внутри её карточки.',
    background: '#152744', foreground: '#dbe9ff' },
  { id: 'command', name: 'Каталог команд', description: 'Тёплый терминал · поиск и Enter', behavior: 'Найдите услугу и нажмите Enter или строку. Редактируется одна строка за раз; добавленные услуги остаются видны при поиске.',
    background: '#211e18', foreground: '#e9d6ae' },
  { id: 'bundles', name: 'Сценарии заказа', description: 'Слива · готовые наборы', behavior: 'Выберите сценарий, чтобы добавить несколько услуг сразу. Выбранная карточка раскроет свой состав; его можно изменить.',
    background: '#eee8f0', foreground: '#4c3152' },
];
const components = { native: NativeServices, paper: PaperServices, pills: PillServices, board: BoardServices, command: CommandServices, bundles: BundleServices };

function Sketch({ id, background, foreground }: { id: ServiceVariantId; background: string; foreground: string }) {
  return <div aria-hidden="true" className="mb-3 h-24 overflow-hidden rounded-lg p-3" style={{ background, color: foreground }}>
    {id === 'native' && <div className="grid grid-cols-3 gap-1.5">{[1, 2, 3, 4, 5, 6].map(value => <div key={value} className={`h-6 rounded border border-current/20 px-1 py-1 text-[8px] ${value === 2 ? 'bg-current/10' : ''}`}>
      {value === 2 ? '100 ₽ · шт. ×' : '＋ услуга'}</div>)}</div>}
    {id === 'paper' && <div className="font-mono text-[9px]">{['Упаковка', 'Покраска', 'Доставка'].map((name, index) => <div key={name} className="mb-2 flex justify-between border-b border-dashed border-current/30 pb-1"><span>{index === 0 ? '☑' : '□'} {name}</span><span>{index === 0 ? '100 ₽' : '—'}</span></div>)}</div>}
    {id === 'pills' && <div className="flex flex-wrap gap-2">{['Упаковка', '＋ Покраска', '＋ Доставка'].map((name, index) => <div key={name} className={`rounded-2xl bg-current/10 px-3 py-2 text-[9px] ${index === 0 ? 'w-28' : ''}`}>
      {name}{index === 0 && <div className="mt-1 flex justify-between"><strong>100 ₽</strong><span>В чек ✓</span></div>}</div>)}</div>}
    {id === 'board' && <div className="grid h-full grid-cols-3 gap-2">{['01', '02', '03'].map((name, index) => <div key={name} className="border-t border-current/40 bg-black/20 p-1.5 text-[9px]">{name}{index === 2 && <div className="mt-2 bg-current/15 p-1">Упаковка<br />100 ₽</div>}</div>)}</div>}
    {id === 'command' && <div className="font-mono text-[9px]"><div className="border-b border-current/30 pb-2">&gt; упак_</div><div className="mt-2 border-l-2 border-current pl-2">✓ Упаковка <span className="float-right">100 ₽</span></div><div className="mt-2 opacity-50">+ Работа руками</div></div>}
    {id === 'bundles' && <div className="space-y-2 text-[9px]"><div className="rounded-lg bg-current/10 px-2 py-1">01 Выдача в мастерской ↓</div><div className="rounded-lg bg-current/20 px-2 py-2">02 Готово к отправке<div className="mt-1 opacity-60">Упаковка + доставка</div></div></div>}
  </div>;
}

export function CalculatorServicesExperiment() {
  const [variant, setVariant] = useState<ServiceVariantId>('native');
  const [states, setStates] = useState(() => Object.fromEntries(variants.map(row => [row.id, createServiceLabState()])) as Record<ServiceVariantId, ReturnType<typeof createServiceLabState>>);
  const [chosen, setChosen] = usePersistentState<string>('3d_visual_lab_services_choice_v1', '');
  const [quantity, setQuantity] = useState(3);
  const [markup, setMarkup] = useState(100);
  const [resetVersion, setResetVersion] = useState(0);
  const selected = variants.find(row => row.id === variant)!;
  const state = states[variant];
  const Component = components[variant];
  const totals = useMemo(() => calculateServiceLab(state.items, quantity, markup), [state.items, quantity, markup]);
  const enabled = state.items.filter(row => row.isEnabled);
  const change: React.Dispatch<React.SetStateAction<typeof state>> = update => setStates(previous => ({
    ...previous, [variant]: typeof update === 'function' ? update(previous[variant]) : update,
  }));

  return <MotionConfig reducedMotion="user"><VisualLabShell title="ДОПОЛНИТЕЛЬНЫЕ УСЛУГИ" experiment>
    <div className="space-y-6">
      <div className="max-w-2xl"><h2 className="text-xl font-semibold">Одна задача. Шесть разных сценариев.</h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-400">Откройте вариант и попробуйте добавить услугу. Цена, тираж и учёт меняются внутри самой услуги. Каждый вариант хранит свой тестовый состав.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{variants.map((row, index) =>
        <motion.button type="button" key={row.id} aria-label={`Вариант ${index + 1}: ${row.name}`} aria-pressed={variant === row.id}
          onClick={() => setVariant(row.id)} whileHover={{ borderColor: 'rgba(255,255,255,0.35)' }}
          className={`min-w-0 cursor-pointer rounded-xl border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/50 ${variant === row.id ? 'border-white/35 bg-white/[0.06]' : 'border-white/10 bg-white/[0.02]'}`}>
          <Sketch {...row} /><div className="flex items-center justify-between gap-2 font-mono text-[10px] text-neutral-500">
            <span>ВАРИАНТ 0{index + 1}</span>{chosen === row.id && <span className="flex items-center gap-1 text-emerald-400"><Check className="h-3 w-3" />Выбран</span>}</div>
          <h3 className="mt-1.5 text-sm font-semibold">{row.name}</h3><p className="mt-1 text-xs text-neutral-400">{row.description}</p>
        </motion.button>)}</div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/10 py-3 font-mono">
        <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-400">
          <label className="flex items-center gap-2">Партия<NumberInput variant="inline" label="Тираж примера" aria-label="Тираж примера" className="!text-base max-w-16" value={quantity} min={1} integer unit="шт."
            onChange={value => setQuantity(Math.max(1, Math.trunc(value ?? 1)))} /></label>
          <label className="flex items-center gap-2">Наценка<NumberInput variant="inline" label="Наценка примера" aria-label="Наценка примера" className="!text-base max-w-20" value={markup} min={0} max={5000} unit="%"
            onChange={value => setMarkup(Math.max(0, value ?? 0))} /></label>
        </div>
        <div className="flex flex-wrap gap-2"><StatCardAction aria-label="Сбросить этот вариант" onClick={() => { change(createServiceLabState()); setResetVersion(value => value + 1); }}><RotateCcw className="h-3 w-3" />Сбросить</StatCardAction>
          <StatCardAction aria-label="Выбрать этот вариант" active={chosen === variant} aria-pressed={chosen === variant} onClick={() => setChosen(variant)}><Check className="h-3 w-3" />Выбрать этот вариант</StatCardAction></div>
      </div>
      <p role="status" className="font-mono text-[11px] text-neutral-500">{variants.some(row => row.id === chosen) ? `Выбран: ${variants.find(row => row.id === chosen)?.name}.` : 'Вариант пока не выбран.'} Выбор сохраняется в лаборатории.</p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_250px]">
        <div className="min-w-0 space-y-3">
          <div><h2 className="text-base font-semibold">{selected.name}</h2><p className="mt-1 text-xs leading-relaxed text-neutral-400">{selected.behavior}</p></div>
          <section aria-label="Вариант блока услуг" data-services-variant={variant} className="min-w-0">
            <Component key={`${variant}:${resetVersion}`} state={state} onChange={change} quantity={quantity} markup={markup} />
          </section>
        </div>
        <aside aria-label="Тестовый чек" className="min-w-0 rounded-xl border border-white/10 bg-white/[0.025] p-4 font-mono text-xs xl:sticky xl:top-4">
          <h3 className="text-[10px] uppercase tracking-wider text-neutral-500">Тестовый чек · {quantity} шт.</h3>
          <div className="mt-4 flex items-start justify-between gap-3 text-neutral-400"><span>Печать без услуг</span><span className="shrink-0">{formatCurrency(totals.base.totalFinalPrice)}</span></div>
          <ul className="mt-3 space-y-3">{enabled.map(item => <li key={item.id} className="border-t border-white/5 pt-2">
            <div className="flex flex-wrap justify-between gap-1"><span>{item.name}</span><span>{formatCurrency(calculateServiceLab([item], quantity, markup).extraPrice)}</span></div>
            <div className="mt-1 text-[9px] text-neutral-500">{item.isPerUnit ? `${quantity} × ${formatCurrency(item.amount)}` : 'За партию'} · {serviceModeNames[item.mode ?? 'cost_with_markup']}</div>
          </li>)}</ul>
          {enabled.length === 0 && <p className="my-5 text-[11px] text-neutral-500">Услуги ещё не добавлены</p>}
          <div className="mt-5 border-t border-dashed border-white/15 pt-4"><span className="block text-[10px] text-neutral-500">Услуги в цене</span>
            <output aria-label="Услуги в цене" className="mt-1 block text-xl font-semibold">+{formatCurrency(totals.extraPrice)}</output></div>
          <div className="mt-4 border-t border-white/10 pt-3"><span className="block text-[10px] text-neutral-500">Итого к оплате</span>
            <output aria-label="Итого к оплате" className="mt-1 block text-2xl font-semibold">{formatCurrency(totals.result.totalFinalPrice)}</output></div>
          <div className="mt-4 space-y-1 text-[10px] text-neutral-400">
            <div className="flex justify-between gap-2"><span>В себестоимость</span><output aria-label="Услуги в себестоимости">{formatCurrency(totals.result.customCostsExpenseTotal)}</output></div>
            <div className="flex justify-between gap-2"><span>Добавят прибыли</span><output aria-label="Прибыль услуг">{formatCurrency(totals.extraProfit)}</output></div>
          </div>
          {state.draft && <p role="status" className="mt-4 text-[10px] text-neutral-400">Параметры «{state.draft.name}» ещё не подтверждены.</p>}
        </aside>
      </div>
    </div>
  </VisualLabShell></MotionConfig>;
}
