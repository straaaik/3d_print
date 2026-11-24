'use client';

import React, { useId, useMemo, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { Check, RotateCcw } from 'lucide-react';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { CockpitDropdown } from '../../shared/ui/CockpitDropdown';
import { NumberInput, type NumberInputProps } from '../../shared/ui/NumberInput';
import { StatCard, StatCardAction } from '../../shared/ui/StatCard';
import { usePersistentState } from '../../shared/lib/usePersistentState';
import { formatCurrency } from '../../shared/lib/format';
import { resolveMaterialDifficulty } from '../../shared/lib/materialDifficulty';
import type { CalculatorFormDraft } from '../../shared/lib/calculationDraft';
import type { Settings } from '../../shared/types';
import { calculateControlsLab, controlLabMaterials, controlLabPrinters, controlLabSettings,
  createControlsLabState, type ControlsLabState } from './calculatorControlsDemo';
import { CalculatorOptionsPanel } from '../../widgets/Calculator/CalculatorOptionsPanel';
import { CalculatorAdjustmentsPanel, type CalculatorAdjustmentOption } from '../../widgets/Calculator/CalculatorAdjustmentsPanel';
import { VisualLabShell } from './VisualLabShell';

type PanelVariant = 'classic' | 'dense' | 'grouped';
const variants: { id: PanelVariant; title: string; description: string }[] = [
  { id: 'classic', title: 'Классическая сетка', description: 'Карточки как в калькуляторе. По две в ряд, с параметрами в нижней строке.' },
  { id: 'dense', title: 'Плотная сетка', description: 'Те же карточки в три колонки. Больше параметров помещается на одном экране.' },
  { id: 'grouped', title: 'Карточки по этапам', description: 'Печать, труд, услуги и корректировки собраны в отдельные группы одинаковых карточек.' },
];
const LabButton = motion.create(CockpitButton);
function Button(props: React.ComponentProps<typeof LabButton>) {
  return <LabButton {...props} whileHover={{ backgroundColor: 'rgba(255,255,255,0.1)' }}
    transition={{ duration: 0.18 }} className={`transition-none [&_*]:transition-none ${props.className ?? ''}`} />;
}

interface MetricCardProps extends Omit<NumberInputProps, 'variant' | 'hint' | 'action'> {
  footer?: React.ReactNode;
  action?: React.ReactNode;
  accent?: boolean;
}
function MetricCard({ label, footer, action, accent, ...input }: MetricCardProps) {
  const id = useId();
  return <StatCard label={label} htmlFor={id} footer={footer} action={action}
    className={accent ? '[&_input]:text-emerald-400' : ''}>
    <NumberInput {...input} id={id} label={label} variant="inline" />
  </StatCard>;
}

function ControlRow({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5">{children}</div>;
}

function VariantSketch({ dense }: { dense: boolean }) {
  return <div aria-hidden="true" className={`mb-3 grid h-20 gap-1.5 ${dense ? 'grid-cols-3' : 'grid-cols-2'}`}>
    {Array.from({ length: dense ? 6 : 4 }, (_, index) => <div key={index} className="rounded border border-white/10 bg-white/[0.03] p-2">
      <div className="h-1 w-6 bg-neutral-600" /><div className="mt-2 h-2 w-8 bg-neutral-400" />
    </div>)}
  </div>;
}

export function CalculatorControlsExperiment() {
  const [variant, setVariant] = useState<PanelVariant>('classic');
  const [chosen, setChosen] = usePersistentState<string>('3d_visual_lab_calculator_controls_choice_v2', '');
  const [state, setState] = useState(createControlsLabState);
  const [settings, setSettings] = useState<Settings>(() => structuredClone(controlLabSettings));
  const [width, setWidth] = useState(880);
  const [showSettings, setShowSettings] = useState(false);
  const [resetVersion, setResetVersion] = useState(0);
  const { inputs, result, totals, count } = useMemo(() => calculateControlsLab(state, settings), [state, settings]);
  const money = (amount: number) => formatCurrency(amount);
  const patchForm = (patch: Partial<CalculatorFormDraft>) => setState(previous => ({ ...previous, form: { ...previous.form, ...patch } }));
  const patchProject = (patch: Partial<ControlsLabState>) => setState(previous => ({ ...previous, ...patch }));
  const patchSettings = (patch: Partial<Settings>) => setSettings(previous => ({ ...previous, ...patch }));
  const setCustomLabor = (patch: Partial<CalculatorFormDraft> = {}) => setState(previous => ({ ...previous, laborMode: 'custom',
    form: { ...previous.form, laborMinutes: String(inputs.laborMinutes),
      isOwnerLabor: inputs.isOwnerLabor ?? false, isLaborPerUnit: inputs.isLaborPerUnit ?? false, ...patch } }));
  const category = inputs.filament ? resolveMaterialDifficulty(inputs.filament) : null;
  const markupSource = state.form.markup !== '' ? 'Для этого расчёта' : settings.enable_material_difficulty ? category?.shortLabel : 'Общая наценка';
  const gridStyle = { gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${variant === 'dense' ? 220 : 300}px), 1fr))` };
  const group = (title: string, children: React.ReactNode) => <div className="space-y-3">
    <h3 className="border-b border-white/10 pb-2 text-xs uppercase tracking-wider text-neutral-400">{title}</h3>
    <div className="grid gap-3" style={gridStyle}>{children}</div>
  </div>;

  const printing = <>
    <MetricCard label="Вес детали (грамм)" aria-label="Вес всей партии, г" value={Number(state.form.weight)} min={0} unit="г"
      onChange={value => patchForm({ weight: String(value ?? 0) })}
      footer={<div className="flex items-center gap-2"><CockpitDropdown ariaLabel="Материал" variant="card" value={state.form.filamentId}
        onChange={filamentId => patchForm({ filamentId })} options={controlLabMaterials.map(row => ({ value: row.id, label: row.name }))}
        className="min-w-0 flex-1" /><span className="shrink-0">{inputs.filament ? (inputs.filament.price / inputs.filament.weight_g).toFixed(1) : 0} ₽/г</span></div>} />
    <StatCard label="Время печати" footer={<div className="flex flex-wrap items-center justify-between gap-2"><span>Тираж партии:</span>
      <ControlRow><StatCardAction aria-label="Уменьшить тираж" disabled={inputs.quantity <= 1} onClick={() => patchForm({ quantity: String(Math.max(1, inputs.quantity - 1)) })}>−</StatCardAction>
        <NumberInput className="!text-xs max-w-16" variant="inline" label="Тираж партии" aria-label="Тираж партии" unit="шт."
          min={1} integer value={inputs.quantity} onChange={value => patchForm({ quantity: String(Math.max(1, Math.trunc(value ?? 1))) })} /><StatCardAction aria-label="Увеличить тираж" onClick={() => patchForm({ quantity: String(inputs.quantity + 1) })}>+</StatCardAction></ControlRow></div>}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">{(['days', 'hours', 'minutes'] as const).map((key, index) => <NumberInput key={key}
        label={['Дни печати', 'Часы печати', 'Минуты печати'][index]} aria-label={['Дни печати', 'Часы печати', 'Минуты печати'][index]}
        variant="inline" unit={['д', 'ч', 'мин'][index]} value={Number(state.form[key])} min={0} onChange={value => patchForm({ [key]: String(Math.trunc(value ?? 0)) })} />)}</div>
    </StatCard>
    <StatCard label="Электроэнергия + Износ" footer={<CockpitDropdown ariaLabel="Принтер" value={state.form.printerId} variant="ghost"
      onChange={printerId => patchForm({ printerId })} options={controlLabPrinters.map(row => ({ value: row.id, label: row.name }))} />}>
      <div className="text-xl font-bold text-white sm:text-2xl">{inputs.printer ? ((inputs.printer.power_w / 1000) * settings.electricity_rate + inputs.printer.price / inputs.printer.lifespan_hours).toFixed(0) : 0}
        <span className="ml-1 text-sm font-normal text-neutral-400">₽ / час</span></div>
    </StatCard>
    <MetricCard label="Наценка (%)" aria-label="Наценка, %" value={result.appliedMarkupPercent} min={0} max={5000} unit="%" accent
      onChange={value => patchForm({ markup: String(value ?? 0) })}
      footer={<div className="space-y-2"><ControlRow><span>Пресет:</span><div className="border-r border-white/15 pr-2 mr-1">
        <StatCardAction aria-label="Автоматическая наценка" aria-pressed={state.form.markup === ''} active={state.form.markup === ''}
          onClick={() => patchForm({ markup: state.form.markup === '' ? String(result.appliedMarkupPercent) : '' })}>Авто</StatCardAction></div>
        {[50, 100, 180, 250].map(value => <StatCardAction key={value} active={state.form.markup !== '' && result.appliedMarkupPercent === value}
          onClick={() => patchForm({ markup: String(value) })}>+{value}%</StatCardAction>)}</ControlRow><span>{markupSource}</span></div>} />
  </>;

  const labor = <>
    <MetricCard label="Ручной труд" aria-label="Ручной труд, мин" value={inputs.laborMinutes} min={0} unit="мин"
      action={<span className="text-[10px] text-neutral-500">{money(result.laborCost)}</span>}
      onChange={value => setCustomLabor({ laborMinutes: String(Math.trunc(value ?? 0)) })}
      footer={<ControlRow><span>Доход:</span>
        <StatCardAction aria-label="Труд за партию или за штуку" aria-pressed={inputs.isLaborPerUnit} active={inputs.isLaborPerUnit}
          onClick={() => setCustomLabor({ isLaborPerUnit: !inputs.isLaborPerUnit })}>{inputs.isLaborPerUnit ? 'За каждую деталь' : 'За партию'}</StatCardAction>
        <StatCardAction active={inputs.isOwnerLabor} aria-label="Личный труд в прибыль" aria-pressed={inputs.isOwnerLabor}
          onClick={() => setCustomLabor({ isOwnerLabor: !inputs.isOwnerLabor })}>{inputs.isOwnerLabor ? 'В прибыль' : 'В себестоимость'}</StatCardAction></ControlRow>} />
    <MetricCard label="Технологический брак" aria-label="Брак и тесты, %" value={state.form.defect === '' ? settings.default_defect_percent : Number(state.form.defect)} min={0} max={100} unit="%"
      onChange={value => patchForm({ defect: String(value ?? 0) })}
      footer={<ControlRow><span>Пресет:</span><div className="border-r border-white/15 pr-2 mr-1">
        <StatCardAction aria-label="Автоматический брак" active={state.form.defect === ''} aria-pressed={state.form.defect === ''}
          onClick={() => patchForm({ defect: state.form.defect === '' ? String(settings.default_defect_percent) : '' })}>Авто</StatCardAction></div>
        {[0, 5, 10, 15].map(value => <StatCardAction key={value} active={state.form.defect !== '' && Number(state.form.defect) === value}
          onClick={() => patchForm({ defect: String(value) })}>{value}%</StatCardAction>)}</ControlRow>} />
  </>;

  const adjustments: CalculatorAdjustmentOption[] = (['item', 'project'] as const).flatMap(scope =>
    (['discount', 'urgency'] as const).map(kind => {
      const item = scope === 'item', discount = kind === 'discount';
      const type = discount ? state.form.discountType : state.form.urgencyType;
      const raw = Number(discount ? state.form.discountValue : state.form.urgencyValue);
      return { id: `${scope}-${kind}`, scope, name: `${discount ? 'Скидка' : 'Надбавка'} ${item ? 'расчёта' : 'проекта'}`,
        description: item ? 'Только этот расчёт · на всю партию' : 'Ранее сохранённые условия проекта',
        mode: type, basis: discount ? result.priceWithUrgency : result.baseRetailPrice,
        isDiscount: discount,
        values: { percent: item ? type === 'percent' ? raw : 0 : discount ? state.projectDiscount : state.projectUrgency,
          amount: item ? (type === 'fixed' ? raw : 0) + Number((discount ? state.form.discountExtraAmount : state.form.urgencyExtraAmount) ?? 0)
            : discount ? state.projectDiscountAmount : state.projectUrgencyAmount },
        defaults: { percent: discount ? settings.default_discount_percent ?? 5 : settings.default_urgency_percent ?? 25, amount: 0 },
        onChange: (next, mode = type) => item ? patchForm(discount
          ? { discountType: mode, discountValue: String(mode === 'percent' ? next.percent : next.amount), discountExtraAmount: String(mode === 'percent' ? next.amount : 0) }
          : { urgencyType: mode, urgencyValue: String(mode === 'percent' ? next.percent : next.amount), urgencyExtraAmount: String(mode === 'percent' ? next.amount : 0) })
          : patchProject(discount ? { projectDiscount: next.percent, projectDiscountAmount: next.amount }
            : { projectUrgency: next.percent, projectUrgencyAmount: next.amount }) };
    }));

  const agreed = (project: boolean) => <MetricCard label={project ? 'Согласованная цена проекта' : 'Договорная цена расчёта'}
    aria-label={project ? 'Согласованная цена проекта, ₽' : 'Договорная цена расчёта, ₽'} unit="₽" min={0} allowEmpty placeholder="Авто"
    value={project ? state.projectAgreed : state.form.agreedPrice ? Number(state.form.agreedPrice) : null}
    onChange={value => project ? patchProject({ projectAgreed: value }) : patchForm({ agreedPrice: value === null ? '' : String(value) })}
    footer={<ControlRow><StatCardAction onClick={() => project ? patchProject({ projectAgreed: null }) : patchForm({ agreedPrice: '' })}>По расчёту</StatCardAction><span>0 — бесплатно</span></ControlRow>} />;

  return <MotionConfig reducedMotion="user"><VisualLabShell title="ПАНЕЛЬ КАЛЬКУЛЯТОРА" experiment>
    <div className="space-y-5">
      <div><h2 className="text-xl font-semibold text-white">Карточки как в калькуляторе</h2><p className="mt-2 text-sm text-neutral-400">Один стиль для всех параметров: крупные цифры, прозрачные поля и компактные переключатели внизу карточки.</p></div>
      <div className="grid gap-3 md:grid-cols-3">{variants.map((option, index) => <motion.button key={option.id} type="button"
        aria-label={`Вариант ${index + 1}: ${option.title}`} aria-pressed={variant === option.id} onClick={() => setVariant(option.id)}
        whileHover={{ borderColor: 'rgba(255,255,255,0.3)' }} className={`min-w-0 cursor-pointer rounded border p-4 text-left ${variant === option.id ? 'border-white/35 bg-white/[0.06]' : 'border-white/10 bg-white/[0.02]'}`}>
        <VariantSketch dense={option.id === 'dense'} /><span className="font-mono text-[10px] text-neutral-500">ВАРИАНТ 0{index + 1}{chosen === option.id ? ' · ВЫБРАН' : ''}</span>
        <p className="mt-1 text-sm font-semibold">{option.title}</p><p className="mt-2 text-xs leading-relaxed text-neutral-400">{option.description}</p>
      </motion.button>)}</div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-white/10 p-3">
        <ControlRow>{[640, 880].map(value => <Button key={value} isActive={width === value} onClick={() => setWidth(value)}>Ширина {value}</Button>)}</ControlRow>
        <ControlRow><Button icon={RotateCcw} onClick={() => { setState(createControlsLabState()); setSettings(structuredClone(controlLabSettings)); setResetVersion(value => value + 1); }}>Сбросить пример</Button>
          <Button icon={Check} isActive={chosen === variant} onClick={() => setChosen(variant)}>Выбрать этот вариант</Button></ControlRow>
      </div>
      <p role="status" className="text-xs text-neutral-500">{variants.some(row => row.id === chosen) ? `Сохранён выбор: ${variants.find(row => row.id === chosen)?.title}.` : 'Вариант пока не выбран.'} Выбор хранится только в лаборатории.</p>
      <div style={{ maxWidth: width }} className="mx-auto min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-neutral-500"><span>Демонстрационные настройки · данные аккаунта не меняются</span>
          <StatCardAction aria-label="Тестовые настройки" aria-pressed={showSettings} active={showSettings} onClick={() => setShowSettings(value => !value)}>Настройки примера</StatCardAction></div>
        {showSettings && <div className="grid gap-3" style={gridStyle}>
          <MetricCard label="Время труда в настройках" aria-label="Время труда в настройках, мин" value={settings.labor_time_minutes} min={0} unit="мин" onChange={value => patchSettings({ labor_time_minutes: Math.trunc(value ?? 0) })} />
          <MetricCard label="Ставка в настройках" aria-label="Ставка в настройках, ₽/ч" value={settings.labor_rate_per_hour} min={0} unit="₽/ч" onChange={value => patchSettings({ labor_rate_per_hour: value ?? 0 })} />
          <MetricCard label="Наценка PLA в настройках" aria-label="Наценка PLA в настройках, %" value={settings.material_multipliers?.pla_petg ?? 100} min={0} unit="%"
            onChange={value => patchSettings({ material_multipliers: { ...settings.material_multipliers, pla_petg: value ?? 0 } })}
            footer={<StatCardAction active={settings.enable_material_difficulty} aria-label="Наценка по типу материала" aria-pressed={settings.enable_material_difficulty}
              onClick={() => patchSettings({ enable_material_difficulty: !settings.enable_material_difficulty })}>По типу материала</StatCardAction>} />
          <MetricCard label="Скидка по умолчанию" aria-label="Скидка в настройках, %" value={settings.default_discount_percent ?? 5} min={0} max={100} unit="%" onChange={value => patchSettings({ default_discount_percent: value ?? 0 })} />
          <MetricCard label="Общая наценка в настройках" value={settings.default_markup_percent} min={0} unit="%" onChange={value => patchSettings({ default_markup_percent: value ?? 0 })} />
        </div>}
        <section aria-label="Тестовая панель калькулятора" data-controls-variant={variant} className="min-w-0 space-y-5 font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 py-2 text-[10px] text-neutral-500"><span>КОРПУС ПРИБОРА · ПАРТИЯ {inputs.quantity} ШТ.</span><span>{variant === 'dense' ? 'ПЛОТНАЯ СЕТКА' : variant === 'grouped' ? 'ПО ЭТАПАМ' : 'КЛАССИЧЕСКАЯ СЕТКА'}</span></div>
          {variant === 'grouped' ? <>{group('Печать и цена', printing)}{group('Труд и постобработка', labor)}</>
            : group('Параметры печати и постобработка', <>{printing}{labor}</>)}
          <CalculatorAdjustmentsPanel key={`adjustments:${resetVersion}`} adjustments={adjustments} />
          <section className="space-y-3"><h3 className="border-b border-white/10 pb-2 text-xs uppercase tracking-wider text-neutral-400">Дополнительные услуги и опции</h3>
            <CalculatorOptionsPanel key={resetVersion} services={state.form.customCosts} onServicesChange={customCosts => patchForm({ customCosts })} />
          </section>
          {agreed(true)}
          <StatCard label="Цена текущей партии" footer={<span>За штуку: {money(result.finalPricePerUnit)}</span>}><output aria-label="Цена текущей партии" className="text-xl font-bold text-white sm:text-2xl">{money(result.totalFinalPrice)}</output></StatCard>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-500"><span>Общие условия применяются к сумме всех расчётов</span><ControlRow>{[1, 3, 12].map(value => <StatCardAction key={value}
            aria-label={`Проект: ${value} расчётов`} active={count === value} aria-pressed={count === value} onClick={() => patchProject({ projectCount: value })}>{value} расч.</StatCardAction>)}</ControlRow></div>
          {group('Итоги проекта', <>
            <StatCard label="Весь проект" footer={<span>{count} расч. · до корректировок {money(totals.baseRetailPrice)}</span>}><output aria-label="Цена всего проекта" className="text-xl font-bold text-white sm:text-2xl">{money(totals.totalFinalPrice)}</output></StatCard></>)}
          {totals.isBelowCost && <p role="status" className="text-xs text-amber-400">Цена ниже себестоимости проекта: {money(totals.totalBaseCost)}</p>}
        </section>
      </div>
    </div>
  </VisualLabShell></MotionConfig>;
}
