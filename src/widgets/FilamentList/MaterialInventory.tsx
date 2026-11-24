'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Boxes, CircleAlert, PackagePlus, Pencil, Plus, RotateCw, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { useData } from '../../entities/model/DataProvider';
import { useInventory } from '../../entities/model/InventoryProvider';
import { formatCurrency, formatDate } from '../../shared/lib/format';
import { detectMaterialDifficulty } from '../../shared/lib/materialDifficulty';
import type { InventoryCommand } from '../../shared/lib/inventoryEngine';
import type { FilamentVariant, FoundationState } from '../../shared/types/foundation';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { CockpitModal } from '../../shared/ui/CockpitModal';
import { NumberInput } from '../../shared/ui/NumberInput';
import { StatCard, StatCardAction } from '../../shared/ui/StatCard';
import { InventoryCockpitShell } from '../InventoryCockpit/InventoryCockpitShell';
import { FilamentModal, type FilamentModalSaveParams } from './FilamentModal';
import { FilamentLineCard } from '../../shared/ui/FilamentLineCard';
import { GraphiteSpoolPreview, GraphiteSpoolPreviews } from '../../shared/ui/GraphiteSpoolPreview';
import { buildFilamentCatalog } from './filamentCatalog';
import { FilamentLineOverview } from './FilamentLineOverview';
import { defaultFilamentLineView, type FilamentLineView } from './filamentLineModel';

const grams = (value: number) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} г`;
const unitPrice = (value: number, currency: string) =>
  `${value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 5 })} ${currency}/г`;

export function MaterialInventory() {
  const { state, isLoading, pendingCount, error, mode, execute, reload } = useInventory();
  const { settings } = useData();
  const currency = settings?.currency ?? '₽';

  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [catalogLineId, setCatalogLineId] = useState<string | null>(null);
  const [lineView, setLineView] = useState<FilamentLineView>(defaultFilamentLineView);
  const modalContent = useRef<HTMLDivElement>(null);
  const browseTrigger = useRef<HTMLElement | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  // Filament creation / edit modal
  const [isFilamentModalOpen, setIsFilamentModalOpen] = useState(false);
  const [editingVariant, setEditingVariant] = useState<FilamentVariant | null>(null);
  const saveAttempt = useRef<{
    ownerId: string;
    paramsKey: string;
    variantId: string;
    commands: InventoryCommand[];
    next: number;
    state: FoundationState;
  } | null>(null);
  const purchaseAttempt = useRef<InventoryCommand | null>(null);

  // Purchase modal
  const [purchaseModalVariantId, setPurchaseModalVariantId] = useState<string | null>(null);
  const [weightG, setWeightG] = useState<number | null>(1000);
  const [totalPrice, setTotalPrice] = useState<number | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const manufacturers = state?.manufacturers ?? [];
  const types = state?.materialTypes ?? [];
  const lines = state?.materialLines ?? [];
  const variants = state?.variants ?? [];
  const manufacturerById = new Map(manufacturers.map((item) => [item.id, item]));
  const typeById = new Map(types.map((item) => [item.id, item]));
  const lineById = new Map(lines.map((item) => [item.id, item]));

  const visible = variants.filter((variant) => {
    const line = variant.material_line_id ? lineById.get(variant.material_line_id) : null;
    const maker = line?.manufacturer_id ? manufacturerById.get(line.manufacturer_id) : null;
    const type = line?.material_type_id ? typeById.get(line.material_type_id) : null;
    return [variant.name, line?.name, maker?.name, type?.name].join(' ').toLocaleLowerCase('ru-RU')
      .includes(query.trim().toLocaleLowerCase('ru-RU'));
  });

  const catalog = buildFilamentCatalog(variants, lines, manufacturers, types);
  const visibleCatalog = buildFilamentCatalog(visible, lines, manufacturers, types);
  const catalogLine = catalog.find(item => item.id === catalogLineId) ?? null;
  const selected = variants.find((item) => item.id === selectedId) ?? null;
  const detailGroup = catalog.find(item => item.materials.some(material => material.id === selectedId));
  useEffect(() => {
    if ((selectedId || catalogLineId) && !isFilamentModalOpen && !purchaseModalVariantId) modalContent.current?.focus({ preventScroll: true });
  }, [selectedId, catalogLineId, isFilamentModalOpen, purchaseModalVariantId]);
  const selectedLine = selected?.material_line_id ? lineById.get(selected.material_line_id) : null;
  const selectedMaker = selectedLine?.manufacturer_id ? manufacturerById.get(selectedLine.manufacturer_id) : null;
  const selectedType = selectedLine?.material_type_id ? typeById.get(selectedLine.material_type_id) : null;

  const movements = (state?.filamentMovements ?? []).filter((item) => item.variant_id === selected?.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const deficits = (state?.deficits ?? []).filter((item) => item.variant_id === selected?.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const purchasesByEvent = new Map((state?.purchases ?? []).map((item) => [item.event_key, item]));

  const stock = variants.reduce((sum, item) => sum + item.stock_g, 0);
  const stockValue = variants.reduce((sum, item) => sum + item.stock_g * item.average_cost_per_g, 0);
  const deficitG = (state?.deficits ?? []).reduce((sum, item) => sum + item.grams, 0);

  const rememberBrowseTrigger = () => {
    browseTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };

  const closeBrowser = () => {
    setSelectedId(null);
    setCatalogLineId(null);
    // Editing/purchasing temporarily closes this modal; keep the original catalog trigger.
    window.requestAnimationFrame(() => {
      (browseTrigger.current?.isConnected ? browseTrigger.current : searchInput.current)?.focus();
    });
  };

  const openNewFilamentModal = () => {
    rememberBrowseTrigger();
    saveAttempt.current = null;
    setEditingVariant(null);
    setIsFilamentModalOpen(true);
  };

  const openEditFilamentModal = (variantToEdit: FilamentVariant) => {
    saveAttempt.current = null;
    setEditingVariant(variantToEdit);
    setIsFilamentModalOpen(true);
  };

  const openPurchaseModal = (variantId: string) => {
    purchaseAttempt.current = null;
    setPurchaseModalVariantId(variantId);
    setWeightG(1000);
    setTotalPrice(null);
    setPurchaseError(null);
  };

  const handleSaveFilament = async (params: FilamentModalSaveParams) => {
    if (!state) throw new Error('Дождитесь загрузки склада.');
    const { variantId, name, color, manufacturerName, materialTypeName, initialWeightG, initialPrice } = params;
    const paramsKey = JSON.stringify(params);
    let attempt = saveAttempt.current;
    if (attempt?.ownerId !== state.user_id) attempt = null;

    // Preserve the exact payload of an unacknowledged operation before accepting edits.
    // A lost response can mean the repository already applied it.
    if (attempt && attempt.paramsKey !== paramsKey && attempt.next < attempt.commands.length) {
      const view = await execute(attempt.commands[attempt.next]);
      attempt.state = view.state;
      attempt.next += 1;
    }

    if (!attempt || attempt.paramsKey !== paramsKey) {
      const snapshot = attempt?.state ?? state;
      const commands: InventoryCommand[] = [];
      const operation = () => ({ id: crypto.randomUUID(), occurredAt: new Date().toISOString() });

      // 1. Обеспечить наличие производителя
      const maker = snapshot.manufacturers.find(
        (m) => m.name.toLowerCase().trim() === manufacturerName.toLowerCase().trim()
      );
      let makerId = maker?.id;
      if (!makerId) {
        makerId = crypto.randomUUID();
        commands.push({
          ...operation(),
          kind: 'saveManufacturer',
          entityId: makerId,
          name: manufacturerName.trim(),
        });
      }

      // 2. Обеспечить наличие типа материала
      const matType = snapshot.materialTypes.find(
        (t) => t.name.toLowerCase().trim() === materialTypeName.toLowerCase().trim()
      );
      let matTypeId = matType?.id;
      if (!matTypeId) {
        const diff = detectMaterialDifficulty(materialTypeName);
        matTypeId = crypto.randomUUID();
        commands.push({
          ...operation(),
          kind: 'saveMaterialType',
          entityId: matTypeId,
          name: materialTypeName.trim(),
          difficultyId: diff?.id ?? null,
        });
      }

      // 3. Обеспечить наличие связующей линейки материала
      const line = snapshot.materialLines.find(
        (l) => l.manufacturer_id === makerId && l.material_type_id === matTypeId
      );
      let lineId = line?.id;
      if (!lineId) {
        lineId = crypto.randomUUID();
        const lineName = `${manufacturerName.trim()} ${materialTypeName.trim()}`;
        commands.push({
          ...operation(),
          kind: 'saveMaterialLine',
          entityId: lineId,
          name: lineName,
          manufacturerId: makerId,
          materialTypeId: matTypeId,
        });
      }

      // 4. Сохранить вариант катушки
      const targetVariantId = variantId ?? attempt?.variantId ?? crypto.randomUUID();
      commands.push({
        ...operation(),
        kind: 'saveVariant',
        entityId: targetVariantId,
        name: name.trim(),
        color,
        materialLineId: lineId,
      });

      // 5. Опциональная начальная закупка при создании новой катушки
      if (
        !variantId && !snapshot.purchases.some(purchase => purchase.variant_id === targetVariantId) &&
        initialWeightG &&
        initialWeightG > 0 &&
        initialPrice !== null &&
        initialPrice !== undefined &&
        initialPrice >= 0
      ) {
        commands.push({
          ...operation(),
          kind: 'purchase',
          variantId: targetVariantId,
          weightG: initialWeightG,
          totalPrice: initialPrice,
        });
      }
      attempt = { ownerId: state.user_id, paramsKey, variantId: targetVariantId, commands, next: 0, state: snapshot };
      saveAttempt.current = attempt;
    }

    // Resume at the failed operation, using its original ID and payload. Already
    // acknowledged directory/variant writes and purchases are never recreated.
    while (attempt.next < attempt.commands.length) {
      const view = await execute(attempt.commands[attempt.next]);
      attempt.state = view.state;
      attempt.next += 1;
    }
    setSelectedId(attempt.variantId);
  };

  const handlePurchaseSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!purchaseModalVariantId || busy) return;

    if (
      weightG === null ||
      !Number.isFinite(weightG) ||
      weightG <= 0 ||
      totalPrice === null ||
      !Number.isFinite(totalPrice) ||
      totalPrice < 0
    ) {
      setPurchaseError('Укажите вес больше нуля и стоимость от нуля.');
      return;
    }

    setBusy(true);
    setPurchaseError(null);

    try {
      const previous = purchaseAttempt.current;
      const command: InventoryCommand = previous?.kind === 'purchase' &&
        previous.variantId === purchaseModalVariantId && previous.weightG === weightG && previous.totalPrice === totalPrice
        ? previous : {
        id: crypto.randomUUID(), occurredAt: new Date().toISOString(),
        kind: 'purchase',
        variantId: purchaseModalVariantId,
        weightG,
        totalPrice,
      };
      purchaseAttempt.current = command;
      await execute(command);
      purchaseAttempt.current = null;
      setSelectedId(purchaseModalVariantId);
      setPurchaseModalVariantId(null);
    } catch (cause) {
      setPurchaseError(cause instanceof Error ? cause.message : 'Не удалось сохранить закупку.');
    } finally {
      setBusy(false);
    }
  };

  const editingLine = editingVariant?.material_line_id ? lineById.get(editingVariant.material_line_id) : null;
  const editingMaker = editingLine?.manufacturer_id ? manufacturerById.get(editingLine.manufacturer_id) : null;
  const editingType = editingLine?.material_type_id ? typeById.get(editingLine.material_type_id) : null;

  return (
    <GraphiteSpoolPreviews colors={variants.map(variant => variant.color)}><InventoryCockpitShell
      appearance="calculator"
      section="ФИЛАМЕНТЫ"
      sectionLabel="Склад материалов"
      icon={<Boxes className="h-5 w-5" />}
      isExpanded={expanded}
      onExpandedChange={setExpanded}
      isOnline={mode === 'cloud'}
      recordCount={variants.length}
      filteredCount={visible.length}
      actions={
        <>
          <span aria-live="polite" className="font-mono text-[10px] text-neutral-500">
            {pendingCount ? `Синхронизация: ${pendingCount}` : mode === 'cloud' ? 'Облако' : 'Локальный режим'}
          </span>
          <CockpitButton
            icon={RotateCw}
            onClick={() => { void reload(); }}
            disabled={isLoading}
            aria-label="Обновить склад"
          >
            Обновить
          </CockpitButton>
          <CockpitButton icon={Plus} onClick={openNewFilamentModal} disabled={isLoading}>
            Новый филамент
          </CockpitButton>
        </>
      }
    >
      <div className="space-y-5 p-4 sm:p-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-white/10 bg-rose-950/20 px-3.5 py-3 font-mono text-xs text-rose-300"
          >
            {error}
          </div>
        )}

        <div role="group" aria-label="Сводка склада" className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Варианты" footer="Филаменты на складе">
            <div className="text-xl font-bold tabular-nums text-white sm:text-2xl">{variants.length}</div>
          </StatCard>
          <StatCard label="Остаток" footer="Общий вес филамента">
            <div className="break-words text-xl font-bold tabular-nums text-white sm:text-2xl">{grams(stock)}</div>
          </StatCard>
          <StatCard label="Стоимость" footer="По средней себестоимости">
            <div className="break-words text-xl font-bold tabular-nums text-white sm:text-2xl">{formatCurrency(stockValue, currency)}</div>
          </StatCard>
          <StatCard label="Недостача" footer="Не хватает для выпуска">
            <div className={`break-words text-xl font-bold tabular-nums sm:text-2xl ${deficitG > 0 ? 'text-amber-300' : 'text-white'}`}>{grams(deficitG)}</div>
          </StatCard>
        </div>

        <section aria-label="Линейки филаментов" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-mono text-xs uppercase tracking-wider text-neutral-400">Линейки · {visibleCatalog.length}</h2>
              <p className="mt-1 font-mono text-[10px] text-neutral-500">Карточка открывает линейку · Катушка открывает информацию и операции.</p>
            </div>
            <motion.label whileHover={{ borderColor: 'rgba(255,255,255,0.2)' }} transition={{ duration: 0.18 }}
              className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-neutral-500 focus-within:border-white/30 sm:w-80">
              <Search className="h-4 w-4 shrink-0" />
              <input ref={searchInput} value={query} onChange={event => setQuery(event.target.value)} placeholder="Название, тип, производитель…"
                aria-label="Поиск материала" className="h-11 min-w-0 w-full bg-transparent font-mono text-xs text-white outline-none placeholder:text-neutral-600" />
            </motion.label>
          </div>
          {visibleCatalog.length ? <div className="grid grid-cols-1 items-stretch gap-3 min-[900px]:grid-cols-2">
            {visibleCatalog.map(line => <FilamentLineCard key={line.id} line={line} selected={catalogLineId === line.id}
              onSelect={() => { rememberBrowseTrigger(); setLineView(defaultFilamentLineView); setSelectedId(null); setCatalogLineId(line.id); }} onFilamentSelect={id => { rememberBrowseTrigger(); setLineView(defaultFilamentLineView); setSelectedId(id); setCatalogLineId(null); }} />)}
          </div> : <div className="flex min-h-44 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] px-4 py-8 text-center font-mono text-xs text-neutral-500">
            {isLoading ? 'Загружаем материалы…' : variants.length ? 'По запросу ничего не найдено.' : 'Создайте первую катушку филамента.'}
          </div>}
        </section>
      </div>

      <CockpitModal isOpen={!!(selected || catalogLine) && !isFilamentModalOpen && purchaseModalVariantId === null}
        onClose={closeBrowser}
        title={selected?.name ?? catalogLine?.name ?? 'Филаменты'}
        subtitle={selected ? [selectedMaker?.name, selectedType?.name].filter(Boolean).join(' · ') : 'Филаменты линейки'} maxWidth={selected ? 'xl' : '2xl'}
        footer={selected && detailGroup ? <StatCardAction onClick={() => { if (catalogLineId !== detailGroup.id) setLineView(defaultFilamentLineView); setCatalogLineId(detailGroup.id); setSelectedId(null); }}>← Все филаменты {detailGroup.name}</StatCardAction> : undefined}>
        <div ref={modalContent} tabIndex={-1} className="min-w-0 outline-none">
          {selected ? (
          <section aria-label="Детали материала" className="min-w-0 space-y-3">
                <StatCard label="Выбранный филамент" footer={<div className="flex flex-wrap gap-1.5">
                    <CockpitButton icon={Pencil} onClick={() => openEditFilamentModal(selected)}>
                      Изменить
                    </CockpitButton>
                    <CockpitButton icon={PackagePlus} onClick={() => openPurchaseModal(selected.id)}>
                      Закупка
                    </CockpitButton>
                  </div>}>
                  <div className="flex min-w-0 items-center gap-3">
                    <GraphiteSpoolPreview color={selected.color} className="h-20 w-20 shrink-0" />
                    <div className="min-w-0">
                      <h2 className="break-words font-sans text-xl font-semibold text-white">
                        {selected.name}
                      </h2>
                      <p className="mt-1 font-mono text-[10px] text-neutral-500">
                        {[selectedMaker?.name, selectedType?.name].filter(Boolean).join(' · ') ||
                          selectedLine?.name ||
                          'Без привязки к линейке'}
                      </p>
                    </div>
                  </div>
                </StatCard>

                <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                  <StatCard label="Остаток" footer="Вес выбранного филамента">
                    <div className="break-words text-xl font-bold tabular-nums text-white sm:text-2xl">{grams(selected.stock_g)}</div>
                  </StatCard>
                  <StatCard label="Средняя себестоимость" footer="За один грамм">
                    <div className="break-words text-xl font-bold tabular-nums text-white sm:text-2xl">{unitPrice(selected.average_cost_per_g, currency)}</div>
                  </StatCard>
                </div>

                {deficits.length > 0 && (
                  <div
                    role="status"
                    className="rounded-xl border border-white/10 bg-amber-950/15 px-3.5 py-3 font-mono text-[11px] leading-relaxed text-amber-300"
                  >
                    <CircleAlert className="mr-1.5 inline h-3.5 w-3.5" />
                    Недостача для выпуска: {grams(deficits.reduce((sum, item) => sum + item.grams, 0))}. Записей: {deficits.length}.
                  </div>
                )}

                <div className="space-y-3 pt-2">
                  <h3 className="border-b border-white/10 pb-2 font-mono text-xs uppercase tracking-wider text-neutral-400">
                    Движение филамента
                  </h3>
                  <p className="font-mono text-[10px] text-neutral-500">
                    Остаток после операции и фактически списанные граммы.
                  </p>
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {movements.length === 0 ? (
                      <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-6 text-center font-mono text-xs text-neutral-500">
                        Движений пока нет.
                      </p>
                    ) : (
                      movements.map((item) => {
                        const purchased = purchasesByEvent.get(item.event_key);
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 font-mono text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-neutral-200">
                                {item.source === 'purchase'
                                  ? 'Закупка'
                                  : item.source === 'opening_balance'
                                  ? 'Начальный остаток'
                                  : item.source === 'production'
                                  ? 'Производство'
                                  : item.source === 'order'
                                  ? 'Заказ'
                                  : 'Корректировка'}
                              </div>
                              <div className="mt-1 text-[10px] text-neutral-500">
                                {formatDate(item.created_at)}
                                {purchased ? ` · ${formatCurrency(purchased.total_price, currency)}` : ''}
                              </div>
                            </div>
                            <div className="text-right tabular-nums">
                              <div className={item.delta_g < 0 ? 'text-amber-300' : 'text-emerald-300'}>
                                {item.delta_g > 0 ? '+' : ''}
                                {grams(item.delta_g)}
                              </div>
                              <div className="text-neutral-500">После: {grams(item.balance_after_g)}</div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {deficits.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h3 className="border-b border-white/10 pb-2 font-mono text-xs uppercase tracking-wider text-neutral-400">
                      Журнал недостач
                    </h3>
                    <div className="max-h-40 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      {deficits.map((item) => (
                        <div key={item.id} className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-neutral-400">
                          <span>{formatDate(item.created_at)}</span>
                          <span className="tabular-nums text-amber-300">{grams(item.grams)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
          </section>
          ) : catalogLine && state ? <FilamentLineOverview line={catalogLine} state={state} currency={currency}
            view={lineView} onViewChange={setLineView} onFilamentSelect={setSelectedId} /> : null}
        </div>
      </CockpitModal>

      {/* Модальное окно добавления / редактирования филамента */}
      <FilamentModal
        isOpen={isFilamentModalOpen}
        onClose={() => setIsFilamentModalOpen(false)}
        initialVariant={editingVariant}
        initialMaker={editingMaker}
        initialType={editingType}
        manufacturers={manufacturers}
        materialTypes={types}
        currency={currency}
        onSave={handleSaveFilament}
      />

      {/* Модальное окно закупки филамента */}
      <CockpitModal
        isOpen={purchaseModalVariantId !== null}
        onClose={() => {
          if (!busy) setPurchaseModalVariantId(null);
        }}
        title="Закупка филамента"
        subtitle={
          variants.find((item) => item.id === purchaseModalVariantId)?.name || 'Пополнение запаса'
        }
        maxWidth="md"
        footer={
          <>
            <span className="text-neutral-500 font-mono text-[11px]">
              Закупка пересчитает среднюю себестоимость сырья.
            </span>
            <CockpitButton
              type="submit"
              form="purchase-inventory-form"
              disabled={busy}
              icon={PackagePlus}
            >
              {busy ? 'Сохраняем…' : 'Внести закупку'}
            </CockpitButton>
          </>
        }
      >
        <form id="purchase-inventory-form" onSubmit={handlePurchaseSubmit} className="space-y-4">
          {purchaseError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300 font-mono"
            >
              <CircleAlert className="h-4 w-4 shrink-0" />
              <span>{purchaseError}</span>
            </div>
          )}
          <NumberInput
            variant="stat"
            label="Вес закупки, г"
            unit="г"
            value={weightG}
            onChange={setWeightG}
            min={0.001}
            allowEmpty
            required
            hint="Положительное количество в граммах"
            autoFocus
          />
          <NumberInput
            variant="stat"
            label={`Общая стоимость, ${currency}`}
            unit={currency}
            value={totalPrice}
            onChange={setTotalPrice}
            min={0}
            allowEmpty
            required
            hint="Средняя цена за грамм обновится по остатку и этой закупке"
          />
          {weightG !== null && weightG > 0 && totalPrice !== null && totalPrice >= 0 && (
            <StatCard label="Цена закупки за грамм" footer={
                <span className="tabular-nums">
                  {totalPrice.toLocaleString('ru-RU')} {currency} / {weightG.toLocaleString('ru-RU')} г
                </span>}>
                <div className="break-words text-xl font-bold text-white tabular-nums sm:text-2xl">
                  {unitPrice(totalPrice / weightG, currency)}
                </div>
            </StatCard>
          )}
        </form>
      </CockpitModal>
    </InventoryCockpitShell></GraphiteSpoolPreviews>
  );
}
