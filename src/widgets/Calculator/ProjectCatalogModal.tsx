'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useData } from '../../entities/model/DataProvider';
import { useInventory } from '../../entities/model/InventoryProvider';
import { useToast } from '../../entities/model/ToastProvider';
import { CockpitModal } from '../../shared/ui/CockpitModal';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { StatTextInput } from '../../shared/ui/StatCard';
import { formatCurrency } from '../../shared/lib/format';
import { saveProjectCatalogPlan, type ProjectCatalogPlan, type ProjectCatalogProgress } from '../../shared/lib/projectCatalog';

const copy = {
  products: { title: 'Товары из проекта', description: 'Каждый расчёт станет отдельным товаром. Тираж и параметры печати сохранятся.', submit: 'Добавить в товары' },
  collection: { title: 'Новая коллекция из проекта', description: 'Создадим коллекцию и добавим в неё отдельный товар для каждого расчёта.', submit: 'Создать коллекцию' },
  assembly: { title: 'Новая сборка из проекта', description: 'Одна сборка содержит все детали проекта с указанным количеством каждой детали.', submit: 'Создать сборку' },
};

export function ProjectCatalogModal({ plan: initialPlan, isOpen, onClose, onComplete, currencySymbol = '₽' }: {
  plan: ProjectCatalogPlan; isOpen: boolean; onClose: (keepDraft: boolean) => void; onComplete: () => void; currencySymbol?: string;
}) {
  const data = useData();
  const inventory = useInventory();
  const { showSuccess } = useToast();
  const [plan, setPlan] = useState(initialPlan);
  const [isSaving, setIsSaving] = useState(false);
  const [started, setStarted] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const progress = useRef<ProjectCatalogProgress>({ products: [] });
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const close = () => { if (!lock.current) onClose(Boolean(progress.current.collection || progress.current.products.length)); };
  const text = copy[plan.kind];
  const targetCount = plan.kind === 'assembly' ? 1 : plan.products.length;
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (lock.current || !plan.name.trim() || plan.products.some(product => !product.name.trim())) return;
    lock.current = true; setIsSaving(true); setStarted(true); setError(null);
    try {
      await saveProjectCatalogPlan({ ...plan, name: plan.name.trim(), products: plan.products.map(product => ({ ...product, name: product.name.trim() })) }, {
        addProduct: product => { if (!mounted.current) throw new Error('Сохранение прервано.'); return data.addSavedCalculation(product); },
        addCollection: collection => { if (!mounted.current) throw new Error('Сохранение прервано.'); return data.addCollection(collection); },
      }, progress.current, () => setSavedCount(progress.current.products.length));
      const local = !data.isOnline || inventory.mode === 'local';
      if (!mounted.current) return;
      showSuccess(`${plan.kind === 'products' ? 'Товары добавлены в каталог' : plan.kind === 'collection' ? 'Коллекция создана' : 'Сборка создана'}${local ? ' локально. Синхронизация доступна при восстановлении связи.' : '.'}`);
      onComplete();
    } catch (cause) {
      setError(`${cause instanceof Error ? cause.message : 'Не удалось сохранить.'}${progress.current.products.length || progress.current.collection ? ' Уже созданные позиции сохранены. Повторите попытку — они не будут дублироваться.' : ''}`);
    } finally { lock.current = false; setIsSaving(false); }
  };
  return <CockpitModal isOpen={isOpen} onClose={close} title={text.title} maxWidth="lg">
    <form onSubmit={save} className="space-y-4">
      <p className="font-sans text-sm font-semibold text-white [overflow-wrap:anywhere]">{initialPlan.name}</p>
      <p className="text-xs leading-relaxed text-neutral-400">{text.description}</p>
      {plan.kind !== 'products' && <fieldset disabled={started} className="min-w-0"><StatTextInput label={plan.kind === 'collection' ? 'Название коллекции' : 'Название сборки'}
        ariaLabel={plan.kind === 'collection' ? 'Название коллекции' : 'Название сборки'} value={plan.name}
        onChange={name => setPlan(previous => ({ ...previous, name }))} /></fieldset>}
      <div role="region" aria-label="Состав проекта для каталога" tabIndex={0} className="max-h-[32dvh] space-y-2 overflow-y-auto overscroll-contain">
        {plan.products.map((product, index) => <div key={index} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          {plan.kind === 'products' ? <input required disabled={started} aria-label={`Название товара ${index + 1}`} value={product.name}
            onChange={event => setPlan(previous => ({ ...previous, products: previous.products.map((row, position) => position === index ? { ...row, name: event.target.value } : row) }))}
            className="w-full min-w-0 bg-transparent font-sans text-sm font-semibold text-white outline-none focus-visible:ring-1 focus-visible:ring-white/30" />
            : <p className="font-sans text-sm font-semibold text-white [overflow-wrap:anywhere]">{product.name}</p>}
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 font-mono text-[10px] text-neutral-400">
            <span>{product.quantity} шт. · {product.weight_g.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} г</span>
            <span className="tabular-nums text-neutral-200">{formatCurrency(product.final_price, currencySymbol)}</span>
          </div>
        </div>)}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-white/10 pt-3">
        <span className="text-xs text-neutral-400">Цена всего проекта</span><span className="font-mono text-xl font-semibold tabular-nums text-white">{formatCurrency(plan.assembly.final_price, currencySymbol)}</span>
      </div>
      <p className="text-[10px] leading-relaxed text-neutral-500">Цены включают общие корректировки проекта. Складские остатки не увеличиваются.</p>
      {started && <p role="status" className="text-xs text-neutral-400">Сохранено: {savedCount} из {targetCount}</p>}
      {error && <p role="alert" className="text-xs leading-relaxed text-red-400">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-3">
        <CockpitButton disabled={isSaving} onClick={close}>Закрыть</CockpitButton>
        <CockpitButton type="submit" disabled={isSaving || !plan.name.trim() || plan.products.some(product => !product.name.trim())}>{isSaving ? 'Сохранение...' : error ? 'Повторить сохранение' : text.submit}</CockpitButton>
      </div>
    </form>
  </CockpitModal>;
}
