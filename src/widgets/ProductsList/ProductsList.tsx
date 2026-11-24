'use client';

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { usePageRouter as useRouter } from '../../shared/ui/page-transition/PageTransitionLink';
import { useData } from '../../entities/model/DataProvider';
import { useInventory } from '../../entities/model/InventoryProvider';
import { useAuth } from '../../entities/model/AuthProvider';
import { addProductToCalculationDraft, productToCalculatorForm, calculatorFormToProductUpdates } from '../../shared/lib/productCalculation';
import { readCalculationDraft, writeCalculationDraft } from '../../shared/lib/calculationDraft';
import { FinishedStockPanel } from './FinishedStockPanel';
import { useToast } from '../../entities/model/ToastProvider';
import {
  SavedCalculation,
  ProductCollection,
  AssemblyPrintedPart
} from '../../shared/types';
import {
  getStoredCategories,
  saveNewCategory,
  ProductCategory,
  getCategoryLucideIcon
} from '../../shared/lib/categories';
import { recalculateAllProducts } from '../../features/calculate-cost/model/calculate';
import { SelectOption } from '../../shared/ui/Select';
import { usePersistentState } from '../../shared/lib/usePersistentState';
import { getScopedStorageKey, getStorageScope } from '../../shared/lib/storageScope';
import { Package } from 'lucide-react';

import {
  CatalogTableRow,
  ProductFilter,
  StockFilter,
  SortField,
  SortOrder
} from './types';
import {
  getWarehouseMetrics,
  getSalesStats,
  prepareDraftOrderFromProduct,
  matchesSearchProduct,
  matchesSearchCollection,
  getSearchAutoExpandedIds,
} from './helpers';
import { ProductsV2View } from './components/v2/ProductsV2View';

// Modals
import { CollectionModal } from './components/modals/CollectionModal';
import { DeleteCollectionModal } from './components/modals/DeleteCollectionModal';
import { AddVariantModal } from './components/modals/AddVariantModal';
import { AssemblyModal } from './components/modals/AssemblyModal';
import { MoveProductModal } from './components/modals/MoveProductModal';
import { RecalculateModal } from './components/modals/RecalculateModal';
import { EditStlModal } from './components/modals/EditStlModal';
import { CategoryModal } from './components/modals/CategoryModal';
import { DeleteProductModal } from './components/modals/DeleteProductModal';
import { ClearCatalogModal } from './components/modals/ClearCatalogModal';
import { RoundDeleteModal } from '../../shared/ui/RoundDeleteModal';

export interface ProductsListProps {
  isExpanded?: boolean;
  onToggleExpand?: (expanded: boolean) => void;
}

export function ProductsList({
  isExpanded: externalIsExpanded,
  onToggleExpand: externalOnToggleExpand,
}: ProductsListProps = {}) {
  const router = useRouter();
  const { showWarning, showSuccess } = useToast();
  const inventory = useInventory();
  const { currentUser, isLoading: isAuthLoading } = useAuth();
  const stockWritePending = useRef(false);
  const {
    isOnline,
    savedCalculations,
    collections,
    addCollection: apiAddCollection,
    updateCollection: apiUpdateCollection,
    deleteCollection: apiDeleteCollection,
    addSavedCalculation: apiAddSavedCalculation,
    updateSavedCalculation: apiUpdateSavedCalculation,
    deleteSavedCalculation: apiDeleteSavedCalculation,
    restoreAllSavedCalculations: apiRestoreAllSavedCalculations,
    filaments,
    printers,
    settings,
    orders,
  } = useData();

  const currencySymbol = settings?.currency ?? '₽';
  const laborRate = settings?.labor_rate_per_hour ?? 600;

  // 1. Полноэкранный режим
  const [internalIsExpanded, setInternalIsExpanded] = usePersistentState<boolean>('3d_products_expanded_view', false);
  const isExpanded = externalIsExpanded !== undefined ? externalIsExpanded : internalIsExpanded;
  const setIsExpanded = externalOnToggleExpand || setInternalIsExpanded;

  // 2. Категории
  const [categoriesList, setCategoriesList] = useState<ProductCategory[]>([]);
  const [selectedCategories, setSelectedCategories] = usePersistentState<string[]>('3d_products_selected_categories', ['all']);
  const [searchQuery, setSearchQuery] = usePersistentState<string>('3d_products_search_query', '');

  useEffect(() => {
    const syncCategoriesFromStorage = () => setCategoriesList(getStoredCategories());
    syncCategoriesFromStorage();
  }, []);

  const handleCreateCategory = (name: string, icon = 'tag') => {
    const updated = saveNewCategory(name, icon);
    setCategoriesList(updated);
    showSuccess(`Категория «${name}» создана!`, 'Категория добавлена');
  };

  const categoryFilterOptions = useMemo<SelectOption[]>(() => {
    const allOpt: SelectOption = { value: 'all', label: 'Все категории', icon: Package };
    const catOpts: SelectOption[] = categoriesList.map((cat) => ({
      value: cat.id,
      label: cat.label,
      icon: getCategoryLucideIcon(cat.id),
      badgeStyle: cat.color || 'bg-neutral-800 text-neutral-300 border-neutral-700',
    }));
    return [allOpt, ...catOpts];
  }, [categoriesList]);

  // 3. Заказы и статистика продаж
  const { map: salesStatsMap } = useMemo(() => {
    return getSalesStats(orders, savedCalculations);
  }, [orders, savedCalculations]);

  // 4. Складские KPI метрики
  const warehouseMetrics = useMemo(() => {
    return getWarehouseMetrics(savedCalculations, inventory.state?.finishedBalances, inventory.state?.legacyProducts);
  }, [savedCalculations, inventory.state?.finishedBalances, inventory.state?.legacyProducts]);

  // 5. Фильтры и сортировка
  const [productFilter, setProductFilter] = usePersistentState<ProductFilter>('3d_products_product_filter', 'all');
  const [stockFilter, setStockFilter] = usePersistentState<StockFilter>('3d_products_stock_filter', 'all');
  const [onlyBestsellers, setOnlyBestsellers] = usePersistentState<boolean>('3d_products_only_bestsellers', false);
  const [sortField, setSortField] = usePersistentState<SortField>('3d_products_sort_field', 'name');
  const [sortOrder, setSortOrder] = usePersistentState<SortOrder>('3d_products_sort_order', 'asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // 6. Пагинация порциями (Infinite Scroll)
  const PRODUCTS_CHUNK_SIZE = 25;
  const paginationKey = JSON.stringify([
    searchQuery,
    productFilter,
    stockFilter,
    onlyBestsellers,
    selectedCategories,
  ]);
  const [pagination, setPagination] = useState(() => ({
    key: paginationKey,
    visibleCount: PRODUCTS_CHUNK_SIZE,
  }));
  let visibleCount = pagination.visibleCount;

  // React permits guarded state adjustment during render when one state value
  // must reset for a new identity. This keeps the first filtered render capped
  // without an extra effect-driven render.
  if (pagination.key !== paginationKey) {
    visibleCount = PRODUCTS_CHUNK_SIZE;
    setPagination({ key: paginationKey, visibleCount: PRODUCTS_CHUNK_SIZE });
  }

  // 7. Раскрытие коллекций и сборок
  const [expandedItemIds, setExpandedItemIds] = usePersistentState<Record<string, boolean>>('3d_products_expanded_ids', {});

  // History records only IDs changed by our own action. Other tabs are never part of Undo.
  type CatalogHistory = { calculations: SavedCalculation[]; collections: ProductCollection[];
    productRevisions: Record<string, number>; collectionIds: string[] };
  const [historySnapshot, setHistorySnapshot] = useState<{ owner: string | undefined; entries: CatalogHistory[] }>({ owner: currentUser?.id, entries: [] });
  const historyStack = historySnapshot.owner === currentUser?.id ? historySnapshot.entries : [];
  const setHistoryStack = useCallback((entries: CatalogHistory[]) => setHistorySnapshot({ owner: currentUser?.id, entries }), [currentUser?.id]);
  const historyRef = useRef<CatalogHistory[]>([]);
  const undoPending = useRef(false);
  useLayoutEffect(() => { historyRef.current = []; }, [currentUser?.id]);
  const pushHistory = () => {
    historyRef.current = [...historyRef.current.slice(-25), { calculations: structuredClone(savedCalculations),
      collections: structuredClone(collections), productRevisions: {}, collectionIds: [] }];
    setHistoryStack(historyRef.current);
  };
  const recordProduct = (entry: CatalogHistory | undefined, id: string, revision: number) => {
    if (!entry || !historyRef.current.includes(entry)) return;
    entry.productRevisions[id] = revision;
    setHistoryStack([...historyRef.current]);
  };
  const recordCollection = (entry: CatalogHistory | undefined, id: string) => {
    if (!entry || !historyRef.current.includes(entry)) return;
    if (!entry.collectionIds.includes(id)) entry.collectionIds.push(id);
    setHistoryStack([...historyRef.current]);
  };
  const addSavedCalculation: typeof apiAddSavedCalculation = async calculation => {
    const entry = historyRef.current.at(-1);
    const created = await apiAddSavedCalculation(calculation);
    recordProduct(entry, created.id, created.catalog_revision ?? 0); return created;
  };
  const updateSavedCalculation: typeof apiUpdateSavedCalculation = async calculation => {
    const entry = historyRef.current.at(-1);
    const updated = await apiUpdateSavedCalculation(calculation);
    recordProduct(entry, updated.id, updated.catalog_revision ?? 0); return updated;
  };
  const deleteSavedCalculation: typeof apiDeleteSavedCalculation = async id => {
    const entry = historyRef.current.at(-1);
    const revision = savedCalculations.find(row => row.id === id)?.catalog_revision ?? 0;
    await apiDeleteSavedCalculation(id); recordProduct(entry, id, revision + 1);
  };
  const restoreAllSavedCalculations: typeof apiRestoreAllSavedCalculations = async desired => {
    const entry = historyRef.current.at(-1);
    const current = new Map(savedCalculations.map(row => [row.id, row]));
    const proposed = new Map(desired.map(row => [row.id, row]));
    const ids = savedCalculations.filter(row => !proposed.has(row.id)
      || JSON.stringify(row) !== JSON.stringify(proposed.get(row.id))).map(row => row.id);
    if (!ids.length) return;
    const expectedRevisions = Object.fromEntries(ids.map(id => [id, current.get(id)?.catalog_revision ?? 0]));
    await apiRestoreAllSavedCalculations(desired.filter(row => ids.includes(row.id)), { productIds: ids, expectedRevisions });
    for (const id of ids) recordProduct(entry, id, expectedRevisions[id] + 1);
  };
  const clearAllSavedCalculations = () => restoreAllSavedCalculations([]);
  const addCollection: typeof apiAddCollection = async collection => {
    const entry = historyRef.current.at(-1); const created = await apiAddCollection(collection);
    recordCollection(entry, created.id); return created;
  };
  const updateCollection: typeof apiUpdateCollection = async collection => {
    const entry = historyRef.current.at(-1); const updated = await apiUpdateCollection(collection);
    recordCollection(entry, updated.id); return updated;
  };
  const deleteCollection: typeof apiDeleteCollection = async (id, deleteProducts) => {
    const entry = historyRef.current.at(-1);
    const affected = savedCalculations.filter(row => row.collection_id === id);
    await apiDeleteCollection(id, deleteProducts);
    recordCollection(entry, id);
    for (const row of affected) recordProduct(entry, row.id, (row.catalog_revision ?? 0) + 1);
  };
  const handleUndo = useCallback(async () => {
    if (undoPending.current) return;
    const previousState = historyRef.current.at(-1);
    if (!previousState) { showWarning('История изменений пуста', 'Отмена'); return; }
    undoPending.current = true;
    try {
      const productIds = Object.keys(previousState.productRevisions);
      if (productIds.length) await apiRestoreAllSavedCalculations(previousState.calculations.filter(row => productIds.includes(row.id)),
        { productIds, expectedRevisions: previousState.productRevisions });
      for (const id of previousState.collectionIds) {
        const previous = previousState.collections.find(row => row.id === id);
        if (previous) await apiUpdateCollection(previous);
        else await apiDeleteCollection(id);
      }
      const undoneIndex = historyRef.current.indexOf(previousState);
      if (undoneIndex >= 0) {
        for (const id of productIds) {
          const prior = historyRef.current.slice(0, undoneIndex).findLast(entry => Object.hasOwn(entry.productRevisions, id));
          if (prior) prior.productRevisions[id] = previousState.productRevisions[id] + 1;
        }
        historyRef.current = historyRef.current.filter(entry => entry !== previousState);
        setHistoryStack(historyRef.current);
      }
      showSuccess('Параметры каталога восстановлены. Физический склад и производство сохранены.', 'Отмена');
    } catch (error) { showWarning(error instanceof Error ? error.message : 'Не удалось отменить изменение.', 'Отмена'); }
    finally { undoPending.current = false; }
  }, [apiRestoreAllSavedCalculations, apiUpdateCollection, apiDeleteCollection, showWarning, showSuccess, setHistoryStack]);

  // Глобальный слушатель Ctrl+Z / Alt+Z
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.altKey && e.code === 'KeyZ') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey)) {
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea') return;
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo]);

  // 9. Черновик сборки (Staged assembly)
  const [stagedAssemblyParts, setStagedAssemblyParts] = usePersistentState<AssemblyPrintedPart[]>('3d_products_staged_assembly', []);

  const handleStageForAssembly = (item: SavedCalculation) => {
    const foundFilament = filaments.find((f) => f.name === item.filament_name);
    const batchQuantity = Math.max(1, item.quantity || 1);
    const unitMinutes = ((item.hours || 0) * 60 + (item.minutes || 0)) / batchQuantity;
    const newPart: AssemblyPrintedPart = {
      id: `part-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      filament_id: foundFilament?.id,
      filament_name: item.filament_name || 'PLA',
      filament_color: item.filament_color || '#3b82f6',
      printer_name: item.printer_name,
      weight_g: (item.weight_g || 0) / batchQuantity,
      hours: Math.floor(unitMinutes / 60),
      minutes: unitMinutes % 60,
      quantity: 1,
      base_cost: item.base_cost / batchQuantity,
      final_price: item.final_price / batchQuantity,
      stl_url: item.stl_url,
      stl_file_name: item.stl_file_name,
      stl_file_data: item.stl_file_data,
      product_id: item.id,
    };

    setStagedAssemblyParts((prev) => [...prev, newPart]);
    showSuccess(`«${item.name}» добавлен в черновик сборки!`, 'В сборку');
  };

  // 10. Быстрое переименование
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState<string>('');
  const [isInlineNameShaking, setIsInlineNameShaking] = useState(false);

  const handleStartRename = (itemOrCol: SavedCalculation | ProductCollection) => {
    setEditingNameId(itemOrCol.id);
    setEditingNameValue(itemOrCol.name);
  };

  const handleSaveRename = async () => {
    if (!editingNameId) return;
    const trimmed = editingNameValue.trim();
    if (!trimmed) {
      setIsInlineNameShaking(true);
      setTimeout(() => setIsInlineNameShaking(false), 500);
      return;
    }

    pushHistory();
    const isCol = collections.some((c) => c.id === editingNameId);
    if (isCol) {
      const col = collections.find((c) => c.id === editingNameId)!;
      await updateCollection({ ...col, name: trimmed });
      showSuccess(`Коллекция переименована в «${trimmed}»`, 'Переименование');
    } else {
      const item = savedCalculations.find((c) => c.id === editingNameId);
      if (item) {
        await updateSavedCalculation({ ...item, name: trimmed });
        showSuccess(`Товар переименован в «${trimmed}»`, 'Переименование');
      }
    }
    setEditingNameId(null);
  };

  const handleCancelRename = () => {
    setEditingNameId(null);
  };

  // 11. Быстрое изменение остатка
  const handleSetStock = async (item: SavedCalculation, newStock: number) => {
    if (!inventory.state || stockWritePending.current) return;
    stockWritePending.current = true;
    try {
      const balance = inventory.state.finishedBalances.find(value => value.source_product_id === item.id);
      await inventory.execute({ kind: 'adjustFinished', id: crypto.randomUUID(), occurredAt: new Date().toISOString(),
        productId: item.id, quantity: Math.max(0, Math.round(newStock)),
        unitCost: balance?.average_unit_cost ?? item.base_cost / (item.quantity || 1) });
      showSuccess('Готовый остаток скорректирован. Филамент не списан.', 'Склад');
    } catch (error) { showWarning(error instanceof Error ? error.message : 'Не удалось изменить остаток.', 'Склад'); }
    finally { stockWritePending.current = false; }
  };

  // 12. Создание заказа
  const handleCreateOrder = (item: SavedCalculation) => {
    if (!currentUser || getStorageScope() !== currentUser.id) return;
    try {
      const draftOrder = prepareDraftOrderFromProduct(item);
      localStorage.setItem(getScopedStorageKey('draft_order_from_product'), JSON.stringify(draftOrder));
      router.push('/orders');
    } catch {
      showWarning('Не удалось сохранить черновик заказа.', 'Заказы');
    }
  };

  // 13. Загрузка в Калькулятор
  const handleLoadIntoCalculator = (item: SavedCalculation) => {
    if (item.type === 'assembly') {
      setEditingAssembly(item); setIsAssemblyModalOpen(true); return;
    }
    if (isAuthLoading) { showWarning('Дождитесь загрузки профиля.', 'Калькулятор'); return; }
    try {
      const ownerId = currentUser?.id ?? 'anonymous';
      const source = readCalculationDraft(localStorage, ownerId);
      const draft = addProductToCalculationDraft(source, ownerId, item, filaments, printers);
      if (!savedCalculations.some(row => row.id === item.id)) {
        const imported = draft.items.find(row => row.id === draft.activeItemId)!;
        imported.productId = null; delete imported.productRevision; delete imported.productEditBaseline;
      }
      writeCalculationDraft(localStorage, draft);
      showSuccess(`Товар «${item.name}» открыт для редактирования в калькуляторе.`, 'Калькулятор');
      router.push('/calculator');
    } catch (failure) {
      showWarning(failure instanceof Error ? failure.message : 'Не удалось сохранить черновик товара.', 'Калькулятор');
    }
  };

  // 14. Состояния модалок
  const [isCollectionModalOpen, setIsCollectionModalOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<ProductCollection | null>(null);
  const [deletingCollection, setDeletingCollection] = useState<ProductCollection | null>(null);
  const [activeAddVariantCollection, setActiveAddVariantCollection] = useState<ProductCollection | null>(null);

  const [isAssemblyModalOpen, setIsAssemblyModalOpen] = useState(false);
  const [editingAssembly, setEditingAssembly] = useState<SavedCalculation | null>(null);

  const [movingProduct, setMovingProduct] = useState<SavedCalculation | null>(null);
  const [isBatchMoveOpen, setIsBatchMoveOpen] = useState(false);

  const [isRecalcModalOpen, setIsRecalcModalOpen] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);

  const [editingStlItem, setEditingStlItem] = useState<SavedCalculation | null>(null);
  const [editingCategoryItem, setEditingCategoryItem] = useState<SavedCalculation | null>(null);
  const [deletingProductItem, setDeletingProductItem] = useState<{ id: string; name: string; type?: string } | null>(null);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBatchDeleteModalOpen, setIsBatchDeleteModalOpen] = useState(false);


  // 15. Множественный выбор строк (Multi-selection)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (ids: string[]) => {
    setSelectedIds(ids);
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  const handleBatchRecalculateSelected = () => {
    setIsRecalcModalOpen(true);
  };

  const handleBatchMoveSelected = () => {
    setIsBatchMoveOpen(true);
  };

  const handleBatchDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    setIsBatchDeleteModalOpen(true);
  };

  const handleConfirmBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    pushHistory();
    const remaining = savedCalculations.filter((c) => !selectedIds.includes(c.id));
    await restoreAllSavedCalculations(remaining);
    setSelectedIds([]);
    setIsBatchDeleteModalOpen(false);
    showSuccess(`Удалено ${count} товаров`, 'Удаление');
  };

  // Инлайн-обновление товара и коллекции
  const handleInlineUpdateProduct = async (productId: string, updates: Partial<SavedCalculation>) => {
    const existing = savedCalculations.find((p) => p.id === productId);
    if (!existing) throw new Error('Товар больше не найден в каталоге.');
    pushHistory();
    const updated = { ...existing, ...updates };
    await updateSavedCalculation(updated);
  };

  const handleInlineUpdateCollection = async (collectionId: string, updates: Partial<ProductCollection>) => {
    const existing = collections.find((c) => c.id === collectionId);
    if (!existing) return;
    pushHistory();
    const updated = { ...existing, ...updates };
    await updateCollection(updated);
  };

  // Контекстное меню
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; row: CatalogTableRow } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  // Закрытие контекстного меню
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleClose = () => setContextMenu(null);

    window.addEventListener('click', handleClickOutside);
    window.addEventListener('scroll', handleClose);
    return () => {
      window.removeEventListener('click', handleClickOutside);
      window.removeEventListener('scroll', handleClose);
    };
  }, []);

  // 15. Обработчики для модалок
  const handleSaveCollection = async (data: {
    name: string;
    category: string;
    tags: string[];
    description?: string;
    color?: string;
    productIds: string[];
  }) => {
    pushHistory();
    let colId = editingCollection?.id;

    if (editingCollection) {
      await updateCollection({
        ...editingCollection,
        name: data.name,
        category: data.category,
        tags: data.tags,
        description: data.description,
        color: data.color,
      });
      showSuccess(`Коллекция «${data.name}» обновлена!`, 'Успешно');
    } else {
      const created = await addCollection({
        name: data.name,
        category: data.category,
        tags: data.tags,
        description: data.description,
        color: data.color,
      });
      colId = created.id;
      showSuccess(`Коллекция «${data.name}» создана!`, 'Готово');
    }

    if (colId) {
      for (const item of savedCalculations) {
        const shouldBeIn = data.productIds.includes(item.id);
        const isCurrentlyIn = item.collection_id === colId;

        if (shouldBeIn) {
          if (!isCurrentlyIn || item.collection_name !== data.name) {
            await updateSavedCalculation({
              ...item,
              collection_id: colId,
              collection_name: data.name,
            });
          }
        } else if (isCurrentlyIn) {
          await updateSavedCalculation({
            ...item,
            collection_id: undefined,
            collection_name: undefined,
          });
        }
      }
    }
  };

  const handleConfirmDeleteCollection = async (colId: string, deleteWithProducts: boolean) => {
    pushHistory();
    await deleteCollection(colId, deleteWithProducts);
    showSuccess(
      deleteWithProducts ? 'Коллекция и входящие в неё товары удалены' : 'Коллекция расформирована',
      'Удалено'
    );
  };

  const handleSaveAssembly = async (assemblyData: Partial<SavedCalculation>) => {
    pushHistory();
    if (editingAssembly) {
      await updateSavedCalculation({
        ...editingAssembly,
        ...assemblyData,
      } as SavedCalculation);
      showSuccess(`Сборка «${assemblyData.name}» обновлена!`, 'Сохранено');
    } else {
      await addSavedCalculation({
        ...assemblyData,
        created_at: new Date().toISOString(),
      } as SavedCalculation);
      showSuccess(`Сборка «${assemblyData.name}» создана!`, 'Готово');
      setStagedAssemblyParts([]);
    }
  };

  const handleSaveAddVariant = async (data: {
    name: string;
    filamentId: string;
    weightG: number;
    sourceCalculation?: SavedCalculation;
  }) => {
    if (!activeAddVariantCollection) return;
    pushHistory();

    const chosenFilament = filaments.find((f) => f.id === data.filamentId) || filaments[0];
    const source = data.sourceCalculation;

    if (source?.type === 'assembly') {
      showWarning('Материал сборки изменяется в редакторе спецификации.', 'Вариант сборки'); return;
    }
    const printer = printers.find(row => row.id === settings?.default_printer_id) ?? printers[0];
    const template: SavedCalculation = source ?? { id: 'new-variant', name: data.name, type: 'single',
      filament_name: chosenFilament?.name ?? 'PLA', printer_name: printer?.name ?? '', printer_id: printer?.id,
      weight_g: data.weightG, hours: 2, minutes: 0, quantity: 1, base_cost: 0, final_price: 0 };
    const variantForm = productToCalculatorForm(template, filaments, printers);
    variantForm.name = data.name; variantForm.weight = String(data.weightG);
    variantForm.filamentId = chosenFilament?.id ?? ''; variantForm.filamentName = chosenFilament?.name ?? template.filament_name;
    variantForm.filamentColor = chosenFilament?.color;
    const updates = calculatorFormToProductUpdates(variantForm, { filaments, printers, settings, product: template });
    await addSavedCalculation({ ...template, ...updates, name: data.name, stock_quantity: 0,
      collection_id: activeAddVariantCollection.id, collection_name: activeAddVariantCollection.name });

    showSuccess(`Вариант «${data.name}» добавлен в коллекцию!`, 'Товар добавлен');
  };

  const handleSaveProductMoveSingle = async (prod: SavedCalculation, targetColId: string) => {
    pushHistory();
    if (targetColId === 'none') {
      await updateSavedCalculation({
        ...prod,
        collection_id: undefined,
        collection_name: undefined,
      });
      showSuccess(`Товар «${prod.name}» извлечен из коллекции`, 'Каталог');
    } else {
      const dest = collections.find((c) => c.id === targetColId);
      await updateSavedCalculation({
        ...prod,
        collection_id: targetColId,
        collection_name: dest?.name,
      });
      showSuccess(`Товар «${prod.name}» перемещен в «${dest?.name}»`, 'Коллекция');
    }
  };

  const handleSaveProductMoveBatch = async (ids: string[], targetColId: string) => {
    pushHistory();
    const dest = collections.find((c) => c.id === targetColId);
    const selectedItems = savedCalculations.filter((c) => ids.includes(c.id));

    for (const item of selectedItems) {
      if (targetColId === 'none') {
        await updateSavedCalculation({
          ...item,
          collection_id: undefined,
          collection_name: undefined,
        });
      } else {
        await updateSavedCalculation({
          ...item,
          collection_id: targetColId,
          collection_name: dest?.name,
        });
      }
    }

    setSelectedIds([]);
    showSuccess(
      targetColId === 'none'
        ? `${ids.length} товаров извлечено из коллекций`
        : `${ids.length} товаров перемещено в «${dest?.name}»`,
      'Перемещение'
    );
  };

  const handleConfirmRecalculate = async (scope: 'selected' | 'all') => {
    setIsRecalculating(true);
    try {
      pushHistory();
      const targetIds = scope === 'selected' && selectedIds.length > 0 ? selectedIds : undefined;
      const fullyUpdated = recalculateAllProducts(savedCalculations, filaments, printers, settings, targetIds);
      await restoreAllSavedCalculations(fullyUpdated);
      showSuccess(
        `Пересчитано ${targetIds ? targetIds.length : fullyUpdated.length} позиций каталога!`,
        'Цены обновлены'
      );
      setIsRecalcModalOpen(false);
    } catch (err) {
      console.error('Ошибка пересчета:', err);
    } finally {
      setIsRecalculating(false);
    }
  };

  const handleSaveStl = async (
    item: SavedCalculation,
    stlUrl?: string,
    stlFileName?: string,
    stlFileData?: string
  ) => {
    pushHistory();
    await updateSavedCalculation({
      ...item,
      stl_url: stlUrl,
      stl_file_name: stlFileName,
      stl_file_data: stlFileData,
    });
    showSuccess('Данные 3D-модели сохранены!', '3D-Модель');
  };

  const handleSaveCategory = async (item: SavedCalculation, category: string, tags: string[]) => {
    pushHistory();
    await updateSavedCalculation({
      ...item,
      category,
      tags,
    });
    showSuccess(`Категория товара «${item.name}» обновлена!`, 'Успешно');
  };

  const handleConfirmDeleteProduct = async (id: string) => {
    pushHistory();
    await deleteSavedCalculation(id);
    showSuccess('Позиция удалена. Нажмите Ctrl+Z для отмены.', 'Удалено');
  };

  const handleConfirmBulkDelete = async () => {
    pushHistory();
    await clearAllSavedCalculations();
    showSuccess('Каталог товаров очищен. Нажмите Ctrl+Z для отмены.', 'Каталог очищен');
  };


  // 16. Преобразование данных в строки таблицы (CatalogTableRow)
  const tableData = useMemo<CatalogTableRow[]>(() => {
    const rowsList: CatalogTableRow[] = [];
    const query = searchQuery.toLowerCase().trim();

    // 1. Коллекции
    if (productFilter === 'all' || productFilter === 'collections') {
      collections.forEach((col) => {
        let childs = savedCalculations.filter(
          (c) => c.collection_id === col.id || (Boolean(col.name) && Boolean(c.collection_name) && c.collection_name === col.name)
        );

        if (onlyBestsellers) {
          childs = childs.filter((c) => {
            const st = salesStatsMap.get(c.id);
            return Boolean(st?.isBestseller);
          });
        }

        // Фильтр по остаткам
        if (stockFilter === 'in_stock') childs = childs.filter((c) => (c.stock_quantity || 0) > 0);
        if (stockFilter === 'low_stock') childs = childs.filter((c) => (c.stock_quantity || 0) <= 2 && (c.stock_quantity || 0) > 0);
        if (stockFilter === 'out_of_stock') childs = childs.filter((c) => (c.stock_quantity || 0) === 0);

        // Фильтр по категории
        if (selectedCategories && selectedCategories.length > 0 && !selectedCategories.includes('all')) {
          const colCat = col.category || 'Разное';
          const matchCol = selectedCategories.includes(colCat);
          const hasMatchingChild = childs.some((c) => selectedCategories.includes(c.category || 'Разное'));
          if (!matchCol && !hasMatchingChild) return;
          if (!matchCol && hasMatchingChild) {
            childs = childs.filter((c) => selectedCategories.includes(c.category || 'Разное'));
          }
        }

        // Поиск
        if (query) {
          const searchResult = matchesSearchCollection(col, childs, query);
          if (!searchResult.matches) return;
          childs = searchResult.matchedChilds;
        }

        if ((onlyBestsellers || stockFilter !== 'all') && childs.length === 0) {
          return;
        }

        const prices = childs.map((c) => c.final_price ?? 0);
        const costs = childs.map((c) => c.base_cost || 0);
        const weights = childs.map((c) => c.weight_g || 0);
        const minutesTotal = childs.map((c) => (c.hours || 0) * 60 + (c.minutes || 0));

        const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
        const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
        const minCost = costs.length > 0 ? Math.min(...costs) : 0;
        const maxCost = costs.length > 0 ? Math.max(...costs) : 0;

        const minWeight = weights.length > 0 ? Math.min(...weights) : 0;
        const maxWeight = weights.length > 0 ? Math.max(...weights) : 0;

        const minTimeMins = minutesTotal.length > 0 ? Math.min(...minutesTotal) : 0;
        const maxTimeMins = minutesTotal.length > 0 ? Math.max(...minutesTotal) : 0;

        const totalStock = childs.reduce((sum, c) => sum + (c.stock_quantity || 0), 0);
        const totalProfit = childs.reduce(
          (sum, c) => sum + ((c.final_price ?? 0) - (c.base_cost ?? 0)) / Math.max(1, c.quantity ?? 1) * (c.stock_quantity ?? 0),
          0
        );

        const matNames = Array.from(new Set(childs.map((c) => c.filament_name).filter(Boolean)));
        const matColors = Array.from(
          new Set(childs.map((c) => c.filament_color).filter(Boolean))
        ) as string[];
        const stlCount = childs.filter((c) => c.stl_url || c.stl_file_data).length;

        const colRow: CatalogTableRow = {
          rowKind: 'collection',
          id: col.id,
          collection: col,
          childItems: childs,
          name: col.name,
          color: col.color,
          category: col.category || 'Разное',
          tags: col.tags || [],
          itemsCount: childs.length,
          singleCount: childs.filter((c) => c.type !== 'assembly').length,
          assemblyCount: childs.filter((c) => c.type === 'assembly').length,
          totalStock,
          minPrice,
          maxPrice,
          minCost,
          maxCost,
          totalProfit,
          materialsList: matNames,
          materialsColors: matColors,
          minWeight,
          maxWeight,
          minHours: Math.floor(minTimeMins / 60),
          maxHours: Math.floor(maxTimeMins / 60),
          minMins: minTimeMins % 60,
          maxMins: maxTimeMins % 60,
          stlCount,
          final_price: minPrice,
          base_cost: minCost,
          stock_quantity: totalStock,
          weight_g: minWeight,
          hours: Math.floor(minTimeMins / 60),
          minutes: minTimeMins % 60,
          created_at: col.created_at,
        };

        rowsList.push(colRow);
      });
    }

    // 2. Одиночные товары и сборки
    if (productFilter !== 'collections') {
      const sourceProducts = productFilter === 'all'
        ? savedCalculations.filter((c) => {
            const hasColId = Boolean(c.collection_id && collections.some((col) => col.id === c.collection_id));
            const hasColName = Boolean(c.collection_name && collections.some((col) => col.name === c.collection_name));
            return !hasColId && !hasColName;
          })
        : savedCalculations;

      const filtered = sourceProducts.filter((calc) => {
        if (productFilter === 'single' && calc.type === 'assembly') return false;
        if (productFilter === 'assembly' && calc.type !== 'assembly') return false;
        if (onlyBestsellers) {
          const st = salesStatsMap.get(calc.id);
          if (!st || !st.isBestseller) return false;
        }

        // Фильтр остатков
        if (stockFilter === 'in_stock' && (calc.stock_quantity || 0) <= 0) return false;
        if (stockFilter === 'low_stock' && ((calc.stock_quantity || 0) > 2 || (calc.stock_quantity || 0) === 0)) return false;
        if (stockFilter === 'out_of_stock' && (calc.stock_quantity || 0) > 0) return false;

        // Категория
        if (selectedCategories && selectedCategories.length > 0 && !selectedCategories.includes('all')) {
          const calcCat = calc.category || 'Разное';
          if (!selectedCategories.includes(calcCat)) return false;
        }

        // Поиск
        if (query) {
          if (!matchesSearchProduct(calc, query)) return false;
        }

        return true;
      });

      filtered.forEach((item) => {
        const parentCol = collections.find(
          (col) => col.id === item.collection_id || (Boolean(col.name) && Boolean(item.collection_name) && col.name === item.collection_name)
        );

        rowsList.push({
          rowKind: 'product',
          id: item.id,
          item,
          parentCollectionId: parentCol?.id,
          parentCollectionName: parentCol?.name,
          parentCollectionColor: parentCol?.color,
          name: item.name,
          category: item.category || 'Разное',
          final_price: item.final_price,
          base_cost: item.base_cost,
          stock_quantity: item.stock_quantity || 0,
          weight_g: item.weight_g,
          hours: item.hours,
          minutes: item.minutes,
          created_at: item.created_at,
        });
      });
    }

    return rowsList;
  }, [
    collections,
    savedCalculations,
    productFilter,
    stockFilter,
    onlyBestsellers,
    selectedCategories,
    searchQuery,
    salesStatsMap,
  ]);

  // Сортировка
  const sortedRows = useMemo(() => {
    return [...tableData].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name, 'ru');
      } else if (sortField === 'date') {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        cmp = timeA - timeB;
      } else if (sortField === 'id') {
        cmp = a.id.localeCompare(b.id);
      } else if (sortField === 'price') {
        cmp = (a.final_price || 0) - (b.final_price || 0);
      } else if (sortField === 'cost') {
        cmp = (a.base_cost || 0) - (b.base_cost || 0);
      } else if (sortField === 'stock') {
        cmp = (a.stock_quantity || 0) - (b.stock_quantity || 0);
      } else if (sortField === 'params') {
        cmp = (a.weight_g || 0) - (b.weight_g || 0);
      } else if (sortField === 'profit') {
        const pA = (a.final_price || 0) - (a.base_cost || 0);
        const pB = (b.final_price || 0) - (b.base_cost || 0);
        cmp = pA - pB;
      } else if (sortField === 'sales') {
        const sA = a.rowKind === 'product' ? (salesStatsMap.get(a.id)?.soldQty || 0) : 0;
        const sB = b.rowKind === 'product' ? (salesStatsMap.get(b.id)?.soldQty || 0) : 0;
        cmp = sA - sB;
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [tableData, sortField, sortOrder, salesStatsMap]);

  const visibleRows = useMemo(() => {
    return sortedRows.slice(0, visibleCount);
  }, [sortedRows, visibleCount]);

  // Автоматическое раскрытие строк с совпадениями при активном поиске
  const effectiveExpandedIds = useMemo(() => {
    return getSearchAutoExpandedIds(sortedRows, searchQuery, expandedItemIds);
  }, [sortedRows, searchQuery, expandedItemIds]);

  const handleToggleExpandRow = (id: string) => {
    const isCurrentlyExpanded = Boolean(effectiveExpandedIds[id]);
    setExpandedItemIds((prev) => ({ ...prev, [id]: !isCurrentlyExpanded }));
  };

  // Счетчики для табов
  const counts = useMemo(() => {
    return {
      all: savedCalculations.length,
      single: savedCalculations.filter((c) => c.type !== 'assembly').length,
      assembly: savedCalculations.filter((c) => c.type === 'assembly').length,
      collections: collections.length,
      inStock: savedCalculations.filter((c) => (c.stock_quantity || 0) > 0).length,
      lowStock: savedCalculations.filter((c) => (c.stock_quantity || 0) <= 2 && (c.stock_quantity || 0) > 0).length,
      outOfStock: savedCalculations.filter((c) => (c.stock_quantity || 0) === 0).length,
      bestsellers: savedCalculations.filter((c) => Boolean(salesStatsMap.get(c.id)?.isBestseller)).length,
    };
  }, [savedCalculations, collections, salesStatsMap]);

  const isFilterActive = useMemo(() => {
    return Boolean(
      searchQuery.trim() ||
      productFilter !== 'all' ||
      stockFilter !== 'all' ||
      onlyBestsellers ||
      (selectedCategories && selectedCategories.length > 0 && !selectedCategories.includes('all'))
    );
  }, [searchQuery, productFilter, stockFilter, onlyBestsellers, selectedCategories]);

  const displayedProductsCount = useMemo(() => {
    return tableData.reduce((sum, row) => {
      if (row.rowKind === 'collection') {
        return sum + row.childItems.length;
      }
      return sum + 1;
    }, 0);
  }, [tableData]);

  return (
    <div className="space-y-4">
      {/* ГЛАВНАЯ КОНСОЛЬ ТОВАРОВ V2 */}
      <ProductsV2View
        headerActions={<FinishedStockPanel />}
        rows={tableData}
        sortedRows={sortedRows}
        visibleRows={visibleRows}
        visibleCount={visibleCount}
        totalRowsCount={sortedRows.length}
        displayedProductsCount={displayedProductsCount}
        isFilterActive={isFilterActive}
        onLoadMore={() => setPagination((prev) => ({
          key: paginationKey,
          visibleCount: Math.min(
            (prev.key === paginationKey ? prev.visibleCount : PRODUCTS_CHUNK_SIZE) + PRODUCTS_CHUNK_SIZE,
            sortedRows.length
          ),
        }))}
        onShowAll={() => setPagination({ key: paginationKey, visibleCount: sortedRows.length })}
        warehouseMetrics={warehouseMetrics}
        singleCount={counts.single}
        assemblyCount={counts.assembly}
        collectionCount={counts.collections}
        inStockCount={warehouseMetrics.inStockPositionsCount}
        lowStockCount={counts.lowStock}
        outOfStockCount={savedCalculations.filter((c) => (c.stock_quantity || 0) === 0).length}
        stlCount={savedCalculations.filter((c) => c.stl_url || c.stl_file_data).length}
        bestsellerCount={counts.bestsellers}
        totalProductsCount={savedCalculations.length}
        currencySymbol={currencySymbol}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        productFilter={productFilter}
        setProductFilter={setProductFilter}
        stockFilter={stockFilter}
        setStockFilter={setStockFilter}
        onlyBestsellers={onlyBestsellers}
        setOnlyBestsellers={setOnlyBestsellers}
        selectedCategories={selectedCategories}
        setSelectedCategories={setSelectedCategories}
        categoriesList={categoriesList}
        counts={counts}
        sortField={sortField}
        sortOrder={sortOrder}
        onSort={handleSort}
        expandedItemIds={effectiveExpandedIds}
        onToggleExpandRow={handleToggleExpandRow}
        editingNameId={editingNameId}
        editingNameValue={editingNameValue}
        setEditingNameValue={setEditingNameValue}
        onSaveRename={handleSaveRename}
        onCancelRename={handleCancelRename}
        isInlineNameShaking={isInlineNameShaking}
        onStartRename={handleStartRename}
        onUndo={handleUndo}
        canUndo={historyStack.length > 0}
        onInlineUpdateProduct={handleInlineUpdateProduct}
        onInlineUpdateCollection={handleInlineUpdateCollection}
        onSetStock={handleSetStock}
        onOpenCategoryModal={(item) => setEditingCategoryItem(item)}
        onOpenEditAssembly={(item) => {
          setEditingAssembly(item);
          setIsAssemblyModalOpen(true);
        }}
        onCreateOrder={handleCreateOrder}
        onLoadIntoCalculator={handleLoadIntoCalculator}
        onStageForAssembly={handleStageForAssembly}
        stagedAssemblyParts={stagedAssemblyParts}
        onOpenMoveProduct={(item) => setMovingProduct(item)}
        onOpenStlModal={(item) => setEditingStlItem(item)}
        onDelete={(id, name, type) => setDeletingProductItem({ id, name, type })}
        onOpenEditCollection={(col) => {
          setEditingCollection(col);
          setIsCollectionModalOpen(true);
        }}
        onOpenAddVariantModal={(col) => {
          setActiveAddVariantCollection(col);
        }}
        onOpenDeleteCollection={(col) => {
          setDeletingCollection(col);
        }}
        onOpenCreateCollection={() => {
          setEditingCollection(null);
          setIsCollectionModalOpen(true);
        }}
        onOpenNewAssemblyModal={() => {
          setEditingAssembly(null);
          setIsAssemblyModalOpen(true);
        }}
        onOpenRecalcModal={() => setIsRecalcModalOpen(true)}
        onOpenBulkDelete={() => setIsBulkDeleteOpen(true)}
        isRecalculating={isRecalculating}
        salesStatsMap={salesStatsMap}
        filaments={filaments}
        printers={printers}
        settings={settings}
        isOnline={isOnline}
        isExpanded={isExpanded}
        onToggleExpand={setIsExpanded}
        contextMenu={contextMenu}
        setContextMenu={setContextMenu}
        contextMenuRef={contextMenuRef}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onSelectAll={handleSelectAll}
        onClearSelection={handleClearSelection}
        onBatchRecalculateSelected={handleBatchRecalculateSelected}
        onBatchMoveSelected={handleBatchMoveSelected}
        onBatchDeleteSelected={handleBatchDeleteSelected}
      />

      {/* Модальные окна */}
      {isCollectionModalOpen && (
        <CollectionModal
          isOpen={isCollectionModalOpen}
          onClose={() => {
            setIsCollectionModalOpen(false);
            setEditingCollection(null);
          }}
          editingCollection={editingCollection}
          categoryOptions={categoryFilterOptions}
          savedCalculations={savedCalculations}
          currencySymbol={currencySymbol}
          onSave={handleSaveCollection}
        />
      )}

      {deletingCollection && (
        <DeleteCollectionModal
          collection={deletingCollection}
          onClose={() => setDeletingCollection(null)}
          onConfirm={handleConfirmDeleteCollection}
        />
      )}

      {activeAddVariantCollection && (
        <AddVariantModal
          collection={activeAddVariantCollection}
          onClose={() => setActiveAddVariantCollection(null)}
          savedCalculations={savedCalculations}
          filaments={filaments}
          printers={printers}
          onConfirm={handleSaveAddVariant}
          onNavigateToCalculator={() => router.push('/calculator')}
        />
      )}

      {isAssemblyModalOpen && (
        <AssemblyModal
          isOpen={isAssemblyModalOpen}
          onClose={() => {
            setIsAssemblyModalOpen(false);
            setEditingAssembly(null);
          }}
          editingAssembly={editingAssembly}
          stagedParts={editingAssembly ? [] : stagedAssemblyParts}
          savedCalculations={savedCalculations}
          filaments={filaments}
          printers={printers}
          laborRate={laborRate}
          currencySymbol={currencySymbol}
          onSave={handleSaveAssembly}
        />
      )}

      {(movingProduct || isBatchMoveOpen) && (
        <MoveProductModal
          movingProduct={movingProduct}
          selectedIds={selectedIds}
          isBatchMoveOpen={isBatchMoveOpen}
          collections={collections}
          savedCalculations={savedCalculations}
          onClose={() => {
            setMovingProduct(null);
            setIsBatchMoveOpen(false);
          }}
          onSaveSingle={handleSaveProductMoveSingle}
          onSaveBatch={handleSaveProductMoveBatch}
        />
      )}

      {isRecalcModalOpen && (
        <RecalculateModal
          isOpen={isRecalcModalOpen}
          onClose={() => setIsRecalcModalOpen(false)}
          selectedCount={selectedIds.length > 0 ? selectedIds.length : savedCalculations.length}
          totalCount={savedCalculations.length}
          isRecalculating={isRecalculating}
          onConfirm={handleConfirmRecalculate}
        />
      )}

      {editingStlItem && (
        <EditStlModal
          item={editingStlItem}
          onClose={() => setEditingStlItem(null)}
          onSave={handleSaveStl}
        />
      )}

      {editingCategoryItem && (
        <CategoryModal
          item={editingCategoryItem}
          categoryOptions={categoryFilterOptions}
          onClose={() => setEditingCategoryItem(null)}
          onSave={handleSaveCategory}
          onCreateCategory={handleCreateCategory}
        />
      )}



      {deletingProductItem && (
        <DeleteProductModal
          item={deletingProductItem}
          onClose={() => setDeletingProductItem(null)}
          onConfirm={handleConfirmDeleteProduct}
        />
      )}

      {isBulkDeleteOpen && (
        <ClearCatalogModal
          isOpen={isBulkDeleteOpen}
          onClose={() => setIsBulkDeleteOpen(false)}
          onConfirm={handleConfirmBulkDelete}
        />
      )}

      {isBatchDeleteModalOpen && (
        <RoundDeleteModal
          isOpen={isBatchDeleteModalOpen}
          onClose={() => setIsBatchDeleteModalOpen(false)}
          onConfirm={handleConfirmBatchDelete}
          title="Пакетное удаление"
          itemName={`${selectedIds.length} позиций`}
          itemDetails="Выбранные товары каталога"
          description="Вы уверены, что хотите удалить выбранные позиции из каталога? Действие необратимо."
        />
      )}

    </div>
  );
}
