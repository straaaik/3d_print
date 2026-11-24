'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowUpRight, Check, Layers3, Package, Search, X } from 'lucide-react';
import { CockpitModal } from '../../shared/ui/CockpitModal';
import { CockpitDropdown } from '../../shared/ui/CockpitDropdown';
import { StatCard, StatCardAction } from '../../shared/ui/StatCard';
import { LabLink, VisualLabShell } from './VisualLabShell';
import { showcaseLines as lines, type ShowcaseFilament } from './filamentShowcaseDemo';
import { FilamentLineCard } from './FilamentLineCard';
import { filamentCardVariants, type FilamentCardVariant } from './filamentCardVariants';
import { filamentSpoolStyles, type FilamentSpoolStyle } from './filamentSpoolStyles';
import { FilamentSpoolPreview, FilamentSpoolPreviews } from './FilamentSpoolPreview';
import styles from './FilamentShowcaseExperiment.module.css';

const categories = [
  { id: 'all', label: 'Все' },
  { id: 'basic', label: 'Базовые' },
  { id: 'technical', label: 'Технические' },
] as const;
type Category = typeof categories[number]['id'];

const curve = [0.16, 1, 0.3, 1] as const;
const stockLabel = (stock: number) => `${stock.toLocaleString('ru-RU')} г`;
const priceLabel = (price: number) => `${price.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽`;
const spoolColors = [...new Map(lines.flatMap(line => line.materials.map(material => [material.color, material.colorName] as const)))];

export function FilamentShowcaseExperiment() {
  const reduced = useReducedMotion();
  const [view, setView] = useState<'compare' | 'lines' | 'spools'>('lines');
  const [spoolStyle, setSpoolStyle] = useState<FilamentSpoolStyle>('graphite3d');
  const [spoolColor, setSpoolColor] = useState(spoolColors[0][0]);
  const [variantId, setVariantId] = useState<FilamentCardVariant>('calculator');
  const [variantGroup, setVariantGroup] = useState<'all' | 0 | 1 | 2>('all');
  const [comparisonName, setComparisonName] = useState(lines[0].name);
  const viewControls = useRef<HTMLDivElement>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<ShowcaseFilament | null>(null);
  const modalContent = useRef<HTMLDivElement>(null);
  const selected = lines.find(line => line.name === selectedName) ?? null;
  const comparisonLine = lines.find(line => line.name === comparisonName) ?? lines[0];
  const variant = filamentCardVariants.find(item => item.id === variantId) ?? filamentCardVariants[0];
  const selectedSpool = filamentSpoolStyles.find(item => item.id === spoolStyle) ?? filamentSpoolStyles[0];
  const comparisonVariants = filamentCardVariants.map((item, index) => ({ item, index }))
    .filter(({ index }) => variantGroup === 'all' || Math.floor(index / 10) === variantGroup);
  const demoCount = lines.reduce((sum, line) => sum + line.materials.length, 0);
  const materials = useMemo(() => (selected?.materials ?? []).filter(item =>
    (category === 'all' || item.family === category) &&
    `${item.name} ${item.material} ${item.colorName}`.toLocaleLowerCase('ru-RU').includes(query.trim().toLocaleLowerCase('ru-RU'))
  ), [selected, category, query]);

  useEffect(() => {
    // Moving between a line and its detail view must not leave focus on a removed button.
    if (selected || details) modalContent.current?.focus({ preventScroll: true });
  }, [selected, details]);

  const selectLine = (name: string) => {
    setSelectedName(name);
    setDetails(null);
    setQuery('');
    setCategory('all');
  };

  const openFilament = (filament: ShowcaseFilament) => {
    setSelectedName(null);
    setDetails(filament);
  };

  const closeModal = () => {
    setSelectedName(null);
    setDetails(null);
  };

  const showVariant = (id: FilamentCardVariant) => {
    setVariantId(id);
    setView('lines');
    viewControls.current?.focus();
  };

  return <MotionConfig reducedMotion="user"><FilamentSpoolPreviews style={spoolStyle}><VisualLabShell title="Филаменты · Линейки" experiment>
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] text-neutral-500">
        <span>Карточка открывает линейку · Катушка открывает информацию о филаменте</span>
        <LabLink href="/filaments" whileHover={{ opacity: 0.7 }} className="flex items-center gap-1.5 text-neutral-400">Основная страница<ArrowUpRight className="h-3 w-3" /></LabLink>
      </div>

      <div ref={viewControls} tabIndex={-1} className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 outline-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Режим просмотра" className="flex flex-wrap gap-1.5">
            <StatCardAction active={view === 'compare'} aria-pressed={view === 'compare'} onClick={() => setView('compare')}>Сравнить 30 вариантов</StatCardAction>
            <StatCardAction active={view === 'lines'} aria-pressed={view === 'lines'} onClick={() => setView('lines')}>Все линейки</StatCardAction>
            <StatCardAction active={view === 'spools'} aria-pressed={view === 'spools'} onClick={() => setView('spools')}>20 вариантов катушки</StatCardAction>
          </div>
          {view === 'compare' ? <CockpitDropdown ariaLabel="Линейка для сравнения" label="Линейка для сравнения" value={comparisonName}
            onChange={setComparisonName} options={lines.map(line => ({ value: line.name, label: `${line.name} · ${line.materials.length} катушек` }))} hideStatusDot searchable={false} className="w-full sm:w-60" />
            : view === 'lines' ? <CockpitDropdown ariaLabel="Дизайн карточек" label="Дизайн карточек" value={variantId}
              onChange={value => { const next = filamentCardVariants.find(item => item.id === value); if (next) setVariantId(next.id); }}
              options={filamentCardVariants.map((item, index) => ({ value: item.id, label: `${String(index + 1).padStart(2, '0')} · ${item.title}` }))}
              hideStatusDot searchable={false} className="w-full sm:w-56" />
            : <CockpitDropdown ariaLabel="Цвет для сравнения катушек" label="Цвет для сравнения" value={spoolColor} onChange={setSpoolColor}
              options={spoolColors.map(([color, name]) => ({ value: color, label: name, color }))} hideStatusDot searchable={false} className="w-full sm:w-60" />}
        </div>
        <p className="font-mono text-[11px] leading-relaxed text-neutral-400">
          {view === 'compare' ? `30 оформлений · ${demoCount} тестовых филаментов · 10–20 катушек в каждой линейке. Материалы внутри карточек можно прокручивать, а понравившийся дизайн — примерить на весь каталог.`
            : view === 'spools' ? '20 стилей одной катушки: объёмные модели, плоские иллюстрации и графические знаки. Выбор применяется ко всем карточкам и окнам материалов.' : variant.description}
        </p>
        <p className="font-mono text-[10px] text-neutral-500" role="status">Катушка в карточках: {selectedSpool.title}</p>
        {view === 'compare' && <div role="group" aria-label="Наборы вариантов" className="flex flex-wrap gap-1.5">
          <StatCardAction active={variantGroup === 'all'} aria-pressed={variantGroup === 'all'} onClick={() => setVariantGroup('all')}>Все 30</StatCardAction>
          {([0, 1, 2] as const).map(group => <StatCardAction key={group} active={variantGroup === group} aria-pressed={variantGroup === group}
            onClick={() => setVariantGroup(group)}>{String(group * 10 + 1).padStart(2, '0')}–{(group + 1) * 10}{group > 0 ? ' · Новые' : ''}</StatCardAction>)}
        </div>}
      </div>

      {view === 'spools' ? <section aria-label="Варианты катушек" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {filamentSpoolStyles.map((item, index) => <StatCard key={item.id} label={`${String(index + 1).padStart(2, '0')} · ${item.title}`}
          action={spoolStyle === item.id ? <Check className="h-3 w-3 text-neutral-300" /> : <span className="text-[9px] text-neutral-500">{item.kind === '3d' ? '3D' : '2D'}</span>}
          footer={<StatCardAction active={spoolStyle === item.id} aria-pressed={spoolStyle === item.id} aria-label={`Применить катушку: ${item.title}`} onClick={() => setSpoolStyle(item.id)}>
            {spoolStyle === item.id ? 'Выбрана' : 'Применить к карточкам'}
          </StatCardAction>}>
          <FilamentSpoolPreview color={spoolColor} style={item.id} className="my-2 h-32 w-full" />
          <p className="min-h-10 text-[10px] leading-relaxed text-neutral-500">{item.description}</p>
        </StatCard>)}
      </section> : view === 'compare' ? <section aria-label="Сравнение дизайнов карточек" className="grid grid-cols-1 items-start gap-x-4 gap-y-6 min-[900px]:grid-cols-2">
        {comparisonVariants.map(({ item, index }) => <section key={item.id} aria-label={`Вариант ${String(index + 1).padStart(2, '0')}: ${item.title}`} className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
            <h2 className="text-xs text-neutral-300"><span className="mr-2 text-neutral-500">{String(index + 1).padStart(2, '0')}</span>{item.title}</h2>
            <StatCardAction aria-label={`Все линейки в дизайне: ${item.title}`} onClick={() => showVariant(item.id)}>Все линейки<ArrowUpRight className="h-3 w-3" /></StatCardAction>
          </div>
          <FilamentLineCard line={comparisonLine} variant={item.id} selected={selected?.name === comparisonLine.name}
            onSelect={() => selectLine(comparisonLine.name)} onFilamentSelect={openFilament} />
          <p className="text-[11px] leading-relaxed text-neutral-500">{item.description}</p>
        </section>)}
      </section> : <section aria-label="Линейки филаментов" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 font-mono text-xs uppercase tracking-wider text-neutral-400">
          <h2>{variant.title} · Линейки</h2><span className="text-[10px] text-neutral-500">{lines.length}</span>
        </div>
        <motion.div key={variantId} initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16 }} className="grid grid-cols-1 gap-3 min-[900px]:grid-cols-2">
          {lines.map(line => <FilamentLineCard key={line.name} line={line} variant={variantId} selected={selected?.name === line.name}
            onSelect={() => selectLine(line.name)} onFilamentSelect={openFilament} />)}
        </motion.div>
      </section>}
    </div>

    <CockpitModal isOpen={!!selected || !!details} onClose={closeModal} title={details?.name ?? selected?.name ?? 'Филаменты'}
      subtitle={details ? `${details.brand} · ${details.material}` : 'Филаменты линейки'} maxWidth="xl"
      footer={details && selected ? <StatCardAction onClick={() => setDetails(null)}><ArrowLeft className="h-3 w-3" />Все филаменты {selected.name}</StatCardAction> : undefined}>
      <div ref={modalContent} tabIndex={-1} className="outline-none">
        {details ? <div className="space-y-4">
          <FilamentSpoolPreview color={details.color} className={styles.detailModel} />
          <p className="text-xs leading-relaxed text-neutral-400">{details.description}</p>
          <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            <StatCard label="Остаток"><div className="text-xl font-bold tabular-nums text-white">{stockLabel(details.stock)}</div></StatCard>
            <StatCard label="За грамм"><div className="text-xl font-bold tabular-nums text-white">{priceLabel(details.pricePerGram)}</div></StatCard>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 font-mono text-[11px] text-neutral-400"><span>{details.colorName}</span><span>{details.color}</span></div>
        </div> : selected ? <section aria-label={`Филаменты линейки: ${selected.name}`} className="min-w-0 space-y-3">
          <StatCard label="Линейка" action={<Layers3 className="h-3.5 w-3.5 text-neutral-500" />}
            footer={<div className="flex flex-wrap items-center justify-between gap-2"><span>Филаментов: {selected.materials.length}</span><span>Остаток: {stockLabel(selected.stock)}</span></div>}>
            <h2 className="font-sans text-2xl font-semibold text-white">{selected.name}</h2>
            <p className="mt-1 text-[10px] text-neutral-500">Доступные материалы и цвета</p>
          </StatCard>

          <div className="space-y-3 pt-2">
            <motion.label whileHover={{ borderColor: 'rgba(255,255,255,0.2)' }} transition={{ duration: 0.16 }}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-neutral-500 focus-within:border-white/30">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="sr-only">Найти филамент в линейке</span>
              <input aria-label="Найти филамент в линейке" placeholder="Название, материал или цвет" value={query} onChange={event => setQuery(event.target.value)}
                className="h-10 w-full min-w-0 bg-transparent font-mono text-xs text-white outline-none placeholder:text-neutral-600" />
              {query && <motion.button type="button" aria-label="Очистить поиск" onClick={() => setQuery('')} whileHover={{ opacity: 0.6 }} className="shrink-0 p-1"><X className="h-3 w-3" /></motion.button>}
            </motion.label>
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
              <div role="group" aria-label="Типы филаментов" className="flex flex-wrap items-center gap-1.5">
                {categories.map(item => <StatCardAction key={item.id} active={category === item.id} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.label}</StatCardAction>)}
              </div>
              <span className="text-neutral-500" role="status"><span className="sr-only">{selected.name}. </span>Найдено: {materials.length}</span>
            </div>
          </div>

          <motion.ul key={selected.name} aria-label={`Список филаментов: ${selected.name}`} className="relative space-y-3"
            initial={{ opacity: reduced ? 1 : 0, y: reduced ? 0 : 6 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.2, ease: curve }}>
            <AnimatePresence initial={false} mode="popLayout">
              {materials.map(material => <motion.li key={material.id} layout={reduced ? false : 'position'}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                transition={{ opacity: { duration: reduced ? 0 : 0.12 }, layout: { duration: reduced ? 0 : 0.2, ease: curve } }}>
                <motion.button type="button" aria-label={`Подробнее: ${material.name}, ${material.colorName}`} onClick={() => setDetails(material)}
                  whileHover={{ borderColor: 'rgba(255,255,255,0.2)' }} transition={{ duration: 0.16 }}
                  className="w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-left font-mono focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/40">
                  <div className="flex min-w-0 items-center gap-3">
                    <FilamentSpoolPreview color={material.color} className={styles.spoolPreview} />
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-sans text-sm font-semibold text-white">{material.name}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-[10px] text-neutral-500"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: material.color }} />{material.colorName}</p>
                    </div>
                    <span className="shrink-0 rounded border border-white/10 bg-white/5 px-1.5 py-1 text-[10px] text-neutral-300">{material.material}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/5 pt-3">
                    <div><span className="block text-[10px] text-neutral-500">Остаток</span><span className="mt-1 block text-xl font-bold tabular-nums text-white">{stockLabel(material.stock)}</span></div>
                    <div><span className="block text-[10px] text-neutral-500">За грамм</span><span className="mt-1 block text-xl font-bold tabular-nums text-white">{priceLabel(material.pricePerGram)}</span></div>
                  </div>
                </motion.button>
              </motion.li>)}
            </AnimatePresence>
          </motion.ul>

          {materials.length === 0 && <div className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-center font-mono">
            <Package className="h-5 w-5 text-neutral-600" />
            <p className="text-xs text-neutral-400">В этой линейке ничего не найдено</p>
            <StatCardAction onClick={() => { setQuery(''); setCategory('all'); }}>Сбросить фильтры</StatCardAction>
          </div>}
        </section> : null}
      </div>
    </CockpitModal>
  </VisualLabShell></FilamentSpoolPreviews></MotionConfig>;
}
