'use client';

import React, { useCallback, useRef, useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import { animate, motion, useReducedMotion, type AnimationPlaybackControls } from 'motion/react';
import { useData } from '../../entities/model/DataProvider';
import { useToast } from '../../entities/model/ToastProvider';
import { calculateCost } from '../../features/calculate-cost/model/calculate';
import { parseCalculatorNumber, resolveCalculatorPrinterRates, resolveCalculatorSelection } from '../../features/calculate-cost/model/calculatorState';
import { formatCurrency } from '../../shared/lib/format';
import { Tooltip, CustomTooltip } from '../../shared/ui/Tooltip';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { CockpitModal } from '../../shared/ui/CockpitModal';
import { usePixelCurtain } from '../../shared/ui/PixelCurtain';
import { CockpitContentTransition } from '../../shared/ui/CockpitContentTransition';
import {
  getStoredCategories,
  INITIAL_PRODUCT_CATEGORIES,
  ProductCategory
} from '../../shared/lib/categories';
import { CalculatorOptionsPanel } from './CalculatorOptionsPanel';
import { CalculatorAdjustmentsPanel, type CalculatorAdjustmentOption } from './CalculatorAdjustmentsPanel';
import type { AdjustmentControlState } from '../../shared/lib/calculatorOptions';
import {
  Package,
  Copy,
  Check,
  RotateCcw,
  Zap,
  HelpCircle,
  Share2,
  Scale
} from 'lucide-react';
import { usePersistentState } from '../../shared/lib/usePersistentState';
import { CockpitDropdown } from '../../shared/ui/CockpitDropdown';
import { ClientReceiptModal } from './ClientReceiptModal';
import { useAuth } from '../../entities/model/AuthProvider';
import { useInventory } from '../../entities/model/InventoryProvider';
import { useOrderModal } from '../../entities/model/OrderModalContext';
import { useCalculationProjectDraft } from './useCalculationProjectDraft';
import { ReceiptStack, ReceiptPaperTicket } from './ReceiptStack';
import { RECEIPT_STACK_INSET } from '../../shared/ui/PaperTurn/stackLayout';
import { ComparisonModal } from './ComparisonStage';
import { ProjectSummaryReceipt } from './ProjectSummaryReceipt';
import { ProjectCatalogModal } from './ProjectCatalogModal';
import { createProjectCatalogPlan, type ProjectCatalogKind, type ProjectCatalogPlan } from '../../shared/lib/projectCatalog';
import { NumberInput } from '../../shared/ui/NumberInput';
import { ModeToggle } from '../../shared/ui/StatCard';
import { AccountingModeToggle } from '../../shared/ui/AccountingModeToggle';
import { resolveLaborAccountingMode } from '../../shared/lib/costAccounting';
import styles from './Calculator.module.css';
import { CalculatorReceiptPair } from './CalculatorReceiptPair';
import { ReceiptItemActions } from './ReceiptItemActions';
import { CalculatorProfiles } from './CalculatorProfiles';
import { applyCalculatorProfile, calculationPriceBasis, calculatorSpoolOffer, moveDraftItem, projectPriceBasis } from '../../shared/lib/calculatorWorkspace';
import {
  addDraftItem,
  calculatorFormSignature,
  resetCalculationDraft,
  setDraftComparison,
  draftItemInputs,
  removeDraftItem,
  updateDraftForm,
  type CalculatorFormDraft
} from '../../shared/lib/calculationDraft';
import { calculateProjectTotals } from '../../shared/lib/formulas';
import { createProjectOrderDraft, getCalculationProjectItems } from '../../shared/lib/calculationProjects';
import { calculatorFormToProductUpdates, productToCalculatorForm, type ProductCalculatorForm } from '../../shared/lib/productCalculation';
import type { CalculationItem } from '../../shared/types/foundation';
import type { CustomCostItem } from '../../shared/types';

const PRODUCT_CATEGORIES_STORAGE_KEY = 'custom_product_categories';
const SERVER_PRODUCT_CATEGORIES_SNAPSHOT = JSON.stringify(INITIAL_PRODUCT_CATEGORIES);

function subscribeToProductCategories(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => undefined;

  const handleStorage = (event: StorageEvent) => {
    if (
      event.storageArea === window.localStorage
      && (event.key === PRODUCT_CATEGORIES_STORAGE_KEY || event.key === null)
    ) {
      onStoreChange();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => window.removeEventListener('storage', handleStorage);
}

function getProductCategoriesSnapshot() {
  return JSON.stringify(getStoredCategories());
}

function getServerProductCategoriesSnapshot() {
  return SERVER_PRODUCT_CATEGORIES_SNAPSHOT;
}

export function Calculator() {
  const { navigate: curtainNavigate } = usePixelCurtain();
  const { showWarning, showSuccess } = useToast();
  const data = useData();
  const { isOnline, filaments, printers, settings, addSavedCalculation } = data;
  const { currentUser, isLoading: isAuthLoading } = useAuth();
  const inventory = useInventory();
  const { openProjectOrder } = useOrderModal();
  const ownerId = currentUser?.id ?? 'anonymous';

  const initialForm = useMemo<CalculatorFormDraft>(() => ({
    weight: data.calcWeight, days: data.calcDays, hours: data.calcHours, minutes: data.calcMinutes,
    quantity: data.calcQuantity, filamentId: data.calcFilamentId, printerId: data.calcPrinterId,
    laborMinutes: data.calcLaborMinutesOverride, laborRate: data.calcLaborRate, markup: data.calcMarkup,
    defect: data.calcDefect, isOwnerLabor: data.calcIsOwnerLabor, isLaborPerUnit: data.calcIsLaborPerUnit,
    discountType: data.calcDiscountType, discountValue: data.calcDiscountValue,
    urgencyType: data.calcUrgencyType, urgencyValue: data.calcUrgencyValue, customCosts: data.calcCustomCostItems,
  }), [data.calcWeight, data.calcDays, data.calcHours, data.calcMinutes, data.calcQuantity, data.calcFilamentId,
    data.calcPrinterId, data.calcLaborMinutesOverride, data.calcLaborRate, data.calcMarkup, data.calcDefect,
    data.calcIsOwnerLabor, data.calcIsLaborPerUnit, data.calcDiscountType, data.calcDiscountValue,
    data.calcUrgencyType, data.calcUrgencyValue, data.calcCustomCostItems]);

  const { draft, update: updateDraft, error: draftError, undo, undoLastChange, dismissUndo } = useCalculationProjectDraft(
    ownerId,
    !isAuthLoading && !data.isLoading,
    initialForm
  );

  const reducedMotion = useReducedMotion();
  const scrollAnimation = useRef<AnimationPlaybackControls | null>(null);
  useEffect(() => () => scrollAnimation.current?.stop(), []);
  const revealParameters = () => {
    if (window.innerWidth >= 1280) return;
    const parameters = document.querySelector<HTMLElement>('[data-calculator-parameters]');
    if (!parameters) return;
    const target = parameters.getBoundingClientRect().top + window.scrollY - 16;
    scrollAnimation.current?.stop();
    if (reducedMotion) window.scrollTo(0, target);
    else scrollAnimation.current = animate(window.scrollY, target, { duration: 0.32, ease: [0.16, 1, 0.3, 1], onUpdate: value => window.scrollTo(0, value) });
  };
  const selectItem = (id: string) => { updateDraft(previous => ({ ...previous, activeItemId: id })); revealParameters(); };
  const addItem = (copyId?: string) => { updateDraft(previous => addDraftItem(previous, undefined, copyId)); revealParameters(); };
  const deleteItem = (id: string) => updateDraft(previous => removeDraftItem(previous, id), { kind: 'delete', label: 'Расчёт удалён' });
  const activeItem = draft?.items.find(item => item.id === draft.activeItemId);
  const form = activeItem?.form ?? initialForm;
  const editingProduct = activeItem?.productId ? data.savedCalculations.find(row => row.id === activeItem.productId) : undefined;
  const productDirty = Boolean(activeItem?.productEditBaseline && (
    activeItem.name !== activeItem.productEditBaseline.name
    || calculatorFormSignature(form) !== calculatorFormSignature(activeItem.productEditBaseline.form)));
  const anyProductDirty = Boolean(draft?.items.some(item => item.productEditBaseline && (
    item.name !== item.productEditBaseline.name || calculatorFormSignature(item.form) !== calculatorFormSignature(item.productEditBaseline.form))));

  const updateWorkspace = updateDraft;

  useEffect(() => {
    if (!anyProductDirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const navigate = (event: MouseEvent) => {
      const link = (event.target as HTMLElement)?.closest('a[href]');
      if (link && !window.confirm('Параметры товара не сохранены в каталог. Покинуть редактор? Черновик останется в проекте.')) {
        event.preventDefault(); event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', navigate, true);
    return () => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('click', navigate, true); };
  }, [anyProductDirty]);

  const {
    weight: weightG, days, hours, minutes, quantity, filamentId, printerId,
    laborMinutes: calcLaborMinutes, laborRate: calcLaborRate, markup: calcMarkup, defect: calcDefect,
    isOwnerLabor: calcIsOwnerLabor, isLaborPerUnit: calcIsLaborPerUnit, discountType: calcDiscountType,
    discountValue: calcDiscountValue, urgencyType: calcUrgencyType, urgencyValue: calcUrgencyValue,
    customCosts: calcCustomCostItems,
  } = form;

  const patchForm = useCallback((patch: Partial<CalculatorFormDraft>) => {
    updateDraft(previous => updateDraftForm(previous, previous.activeItemId, patch));
  }, [updateDraft]);

  const setWeightG = useCallback((value: string) => patchForm({ weight: value }), [patchForm]);
  const setDays = useCallback((value: string) => patchForm({ days: value }), [patchForm]);
  const setHours = useCallback((value: string) => patchForm({ hours: value }), [patchForm]);
  const setMinutes = useCallback((value: string) => patchForm({ minutes: value }), [patchForm]);
  const setQuantity = useCallback((value: string) => patchForm({ quantity: value }), [patchForm]);
  const setFilamentId = useCallback((value: string) => patchForm({ filamentId: value }), [patchForm]);
  const setPrinterId = useCallback((value: string) => patchForm({ printerId: value }), [patchForm]);
  const setCalcLaborMinutes = (value: string) => patchForm({ laborMinutes: value });
  const setCalcMarkup = (value: string) => patchForm({ markup: value });
  const setCalcDefect = (value: string) => patchForm({ defect: value });
  const setCalcCustomCostItems = (change: CustomCostItem[] | ((items: CustomCostItem[]) => CustomCostItem[])) => {
    updateDraft(previous => {
      const item = previous.items.find(row => row.id === previous.activeItemId)!;
      return updateDraftForm(previous, item.id, { customCosts: typeof change === 'function' ? change(item.form.customCosts) : change });
    });
  };

  const adjustmentOptions: CalculatorAdjustmentOption[] = (['item', 'project'] as const).flatMap(scope =>
    (['discount', 'urgency'] as const).map(kind => {
      const project = scope === 'project';
      const discount = kind === 'discount';
      const type = discount ? calcDiscountType : calcUrgencyType;
      const raw = parseCalculatorNumber(discount ? calcDiscountValue : calcUrgencyValue);
      const values = project ? {
        percent: draft?.project[discount ? 'discount_percent' : 'urgency_percent'] ?? 0,
        amount: draft?.project[discount ? 'discount_amount' : 'urgency_amount'] ?? 0,
      } : { percent: type === 'percent' ? raw : 0,
        amount: (type === 'fixed' ? raw : 0) + parseCalculatorNumber(discount ? form.discountExtraAmount ?? '0' : form.urgencyExtraAmount ?? '0') };
      return { id: `${scope}-${kind}`, scope, name: `${discount ? 'Скидка' : 'Надбавка'} ${project ? 'проекта' : 'расчёта'}`,
        description: project ? 'Ранее сохранённые условия проекта' : 'Только этот расчёт · на всю партию', mode: type,
        control: project ? undefined : discount ? form.discountControl : form.urgencyControl,
        values, defaults: { percent: discount ? settings?.default_discount_percent ?? 5 : settings?.default_urgency_percent ?? 25, amount: 0 },
        isDiscount: discount, onChange: (next: { percent: number; amount: number }, mode = type, control?: AdjustmentControlState) => {
          if (project) updateWorkspace(previous => ({ ...previous, project: { ...previous.project,
            [discount ? 'discount_percent' : 'urgency_percent']: next.percent,
            [discount ? 'discount_amount' : 'urgency_amount']: next.amount } }));
          else patchForm(discount ? { discountType: mode, discountValue: String(mode === 'percent' ? next.percent : next.amount),
            ...(control ? { discountControl: control } : {}),
            discountExtraAmount: String(mode === 'percent' ? next.amount : 0) }
            : { urgencyType: mode, urgencyValue: String(mode === 'percent' ? next.percent : next.amount),
              ...(control ? { urgencyControl: control } : {}),
              urgencyExtraAmount: String(mode === 'percent' ? next.amount : 0) });
        } };
    }));

  const resetCalculator = () => {
    data.resetCalculator();
    updateDraft(previous => resetCalculationDraft(previous.user_id), { kind: 'reset', label: 'Калькулятор сброшен' });
    setIsClientReceiptOpen(false);
    setIsComparisonOpen(false);
    setIsSaveModalOpen(false);
    setMarkupMode('percent');
    setIsMarkupFocused(false);
    setIsRatioFocused(false);
    setRatioInputStr('');
    setCopied(false);
    setIsProjectCatalogOpen(false);
    setCatalogSession(null);
  };
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [catalogSession, setCatalogSession] = useState<{ id: string; ownerId: string; plan: ProjectCatalogPlan } | null>(null);
  const [isProjectCatalogOpen, setIsProjectCatalogOpen] = useState(false);
  const projectSaveLock = useRef(false);

  // Состояние модалки сохранения в каталог
  const categoriesSnapshot = useSyncExternalStore(
    subscribeToProductCategories,
    getProductCategoriesSnapshot,
    getServerProductCategoriesSnapshot,
  );
  const categoriesList = useMemo(
    () => JSON.parse(categoriesSnapshot) as ProductCategory[],
    [categoriesSnapshot],
  );
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const metadataKey = activeItem?.id ?? 'unselected';
  const [calculationName, setCalculationName] = usePersistentState(`3d_calc_save_name:${metadataKey}`, '');
  const [calculationCategory, setCalculationCategory] = usePersistentState<string>(`3d_calc_save_cat:${metadataKey}`, 'Разное');
  const [calculationTags, setCalculationTags] = usePersistentState(`3d_calc_save_tags:${metadataKey}`, '');

  // Режим ввода наценки: процент (%) или коэффициент (x)
  const [markupMode, setMarkupMode] = usePersistentState<'percent' | 'ratio'>('3d_calc_markup_mode', 'percent');
  const [isMarkupFocused, setIsMarkupFocused] = useState(false);
  const [ratioInputStr, setRatioInputStr] = useState('');
  const [isRatioFocused, setIsRatioFocused] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stlUrl, setStlUrl] = usePersistentState(`3d_calc_stl_url:${metadataKey}`, '');
  const [stlFileName, setStlFileName] = usePersistentState(`3d_calc_stl_file_name:${metadataKey}`, '');
  const [stlFileData, setStlFileData] = usePersistentState(`3d_calc_stl_file_data:${metadataKey}`, '');
  const [copied, setCopied] = useState(false);
  const [isClientReceiptOpen, setIsClientReceiptOpen] = useState(false);
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const selectedFilament = form.preserveResourceSelection ? filaments.find(row => row.id === filamentId) ?? null
    : resolveCalculatorSelection(filaments, filamentId);
  const selectedPrinter = form.preserveResourceSelection ? printers.find(row => row.id === printerId) ?? null
    : resolveCalculatorSelection(printers, printerId, settings?.default_printer_id);

  useEffect(() => {
    if (!draft || form.preserveResourceSelection) return;
    if (selectedFilament && filamentId !== selectedFilament.id) setFilamentId(selectedFilament.id);
  }, [selectedFilament, filamentId, setFilamentId, draft, form.preserveResourceSelection]);

  useEffect(() => {
    if (!draft || form.preserveResourceSelection) return;
    if (selectedPrinter && printerId !== selectedPrinter.id) setPrinterId(selectedPrinter.id);
  }, [selectedPrinter, printerId, setPrinterId, draft, form.preserveResourceSelection]);

  const currencySymbol = settings?.currency ?? '₽';
  const [storedTargetMargin, setTargetMargin] = usePersistentState('3d_calc_target_margin', 30);
  const targetMargin = Number.isFinite(storedTargetMargin) ? Math.max(0, Math.min(95, storedTargetMargin)) : 30;
  const defaultDefectValue = settings?.default_defect_percent ?? 5;
  const defaultLaborRateValue = settings?.labor_rate_per_hour ?? 0;
  const defaultLaborMinutesValue = settings?.labor_time_minutes ?? 15;

  const currentLaborMinutes = calcLaborMinutes !== '' ? calcLaborMinutes : defaultLaborMinutesValue.toString();
  const safeQuantity = Math.max(1, parseCalculatorNumber(quantity, true));

  const projectItems = useMemo<CalculationItem[]>(() => draft ? draft.items.map((item, index) => {
    const inputs = draftItemInputs(item.form, filaments, printers, settings);
    const calculated = calculateCost(inputs);
    const variant = inventory.state?.variants.find(row => row.id === inputs.filament?.id
      || row.legacy_filament_id === inputs.filament?.id);
    const saved = inventory.state?.calculationItems.find(row => row.id === item.id);
    const product = item.productId ? data.savedCalculations.find(row => row.id === item.productId) : undefined;
    return { id: item.id, user_id: draft.user_id, project_id: draft.project.id,
      created_at: saved?.created_at ?? draft.project.created_at, name: item.name, sort_order: index,
      quantity: inputs.quantity ?? 1, product_id: item.productId, inputs, result: calculated,
      recipe: { version: 1, materials: variant && inputs.weightG > 0
        ? [{ variant_id: variant.id, grams_per_unit: inputs.weightG / (inputs.quantity ?? 1) }] : [],
        non_material_unit_cost: (calculated.totalBaseCost - calculated.materialCost) / (inputs.quantity ?? 1),
        product_snapshot: product ? { ...structuredClone(product), catalog_revision: item.productRevision ?? product.catalog_revision ?? 0 } : null } };
  }) : [], [draft, filaments, printers, settings, inventory.state, data.savedCalculations]);

  const result = projectItems.find(item => item.id === activeItem?.id)?.result
    ?? calculateCost(draftItemInputs(form, filaments, printers, settings));
  const projectTotals = useMemo(() => calculateProjectTotals({ lines: projectItems,
    discountPercent: draft?.project.discount_percent, discountAmount: draft?.project.discount_amount,
    urgencyPercent: draft?.project.urgency_percent, urgencyAmount: draft?.project.urgency_amount,
    agreedPrice: draft?.project.agreed_price, payment: 0 }), [projectItems, draft?.project]);

  const itemPriceBases = new Map(draft?.items.map(item => {
    const line = projectItems.find(row => row.id === item.id);
    return [item.id, line ? calculationPriceBasis(item.form, line.result) : ''];
  }));
  const projectBasis = draft ? projectPriceBasis(draft, projectItems) : '';
  const setItemPrice = (id: string, value: number | null) => updateDraft(previous => {
    const item = previous.items.find(row => row.id === id);
    if (!item) return previous;
    const basis = calculationPriceBasis(item.form, calculateCost(draftItemInputs(item.form, filaments, printers, settings)));
    return updateDraftForm(previous, id, { agreedPrice: value === null ? '' : String(value), agreedPriceBasis: value === null ? undefined : basis });
  });
  const setProjectPrice = (value: number | null) => updateDraft(previous => ({ ...previous,
    project: { ...previous.project, agreed_price: value },
    projectAgreedPriceBasis: value === null ? undefined : projectPriceBasis(previous, previous.items.map(item => ({ id: item.id,
      result: calculateCost(draftItemInputs(item.form, filaments, printers, settings)) }))) }));

  const persistProject = async () => {
    if (!draft || !inventory.state || projectSaveLock.current) return null;
    if (projectItems.some(item => !item.name.trim())) throw new Error('Укажите названия всех расчётов.');
    if (projectItems.some(item => item.inputs.weightG > 0 && item.recipe.materials.length === 0)) {
      throw new Error('Выберите складской филамент для каждого расчёта с весом.');
    }
    projectSaveLock.current = true;
    setIsSavingProject(true);
    try {
      const view = await inventory.execute({ kind: 'saveProject', id: crypto.randomUUID(),
        occurredAt: new Date().toISOString(), project: draft.project, items: projectItems });
      const savedProject = view.state.projects.find(project => project.id === draft.project.id)!;
      updateDraft(previous => previous.project.id === savedProject.id
        ? { ...previous, project: { ...previous.project, revision: savedProject.revision } } : previous);
      return { project: savedProject, items: getCalculationProjectItems(view.state, savedProject.id),
        pendingCount: view.pendingCount };
    } finally { projectSaveLock.current = false; setIsSavingProject(false); }
  };

  const currentMarkup = calcMarkup !== '' ? calcMarkup : result.appliedMarkupPercent.toString();
  const currentDefect = calcDefect !== '' ? calcDefect : defaultDefectValue.toString();

  const pricePerGram = selectedFilament && selectedFilament.weight_g > 0
    ? (selectedFilament.price / selectedFilament.weight_g)
    : 0;

  const { electricityRate, hourlyCost: electricityAndDeprecPerHour } = resolveCalculatorPrinterRates(selectedPrinter, settings);

  const handleCopyClientMessage = () => {
    const printHoursVal = (parseCalculatorNumber(days, true)) * 24 + (parseCalculatorNumber(hours, true)) + (parseCalculatorNumber(minutes, true)) / 60;
    const printDays = Math.floor(printHoursVal / 24);
    const leadTimeDays = Math.max(1, printDays + 2);

    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + leadTimeDays);
    const formattedTargetDate = targetDate.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    const finalPriceText = formatCurrency(result.totalFinalPrice, currencySymbol);

    const enabledCustomNames = (calcCustomCostItems || [])
      .filter(i => i.isEnabled)
      .map(i => i.name.replace(/^[\p{Emoji}\s]+/u, '').trim());

    let servicesText = 'В стоимость входит: 3D-печать, подготовка модели';
    if (enabledCustomNames.length > 0) {
      servicesText += `, ${enabledCustomNames.join(', ').toLowerCase()}`;
    }
    servicesText += '.';

    const message = `Стоимость 3D-печати вашего заказа — ${finalPriceText}.\n\n${servicesText}\nСрок изготовления — до ${formattedTargetDate}.\n\nЕсли всё устраивает, запускаем в работу 👍`;

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(message).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const handleOpenSaveModal = () => {
    if (!editingProduct && !calculationName.trim()) setCalculationName(activeItem?.name ?? 'Деталь');
    if (editingProduct) {
      setCalculationName(activeItem?.name ?? editingProduct.name);
      setCalculationCategory(editingProduct.category ?? 'Разное');
      setCalculationTags(editingProduct.tags?.join(', ') ?? '');
      setStlUrl(editingProduct.stl_url ?? ''); setStlFileName(editingProduct.stl_file_name ?? '');
      setStlFileData(editingProduct.stl_file_data ?? '');
    }
    setIsSaveModalOpen(true);
  };

  const openProjectCatalog = (kind: ProjectCatalogKind) => {
    if (!draft) return;
    if (catalogSession?.ownerId === ownerId && catalogSession.plan.kind === kind) { setIsProjectCatalogOpen(true); return; }
    try {
      const plan = createProjectCatalogPlan(kind, draft.project.name, projectItems, projectTotals);
      setCatalogSession({ id: crypto.randomUUID(), ownerId, plan });
      setIsProjectCatalogOpen(true);
    } catch (error) { showWarning(error instanceof Error ? error.message : 'Не удалось подготовить проект.'); }
  };

  const productForm = (): ProductCalculatorForm => ({
    ...(editingProduct ? productToCalculatorForm(editingProduct, filaments, printers) : {
      name: '', filamentName: 'Не выбран', printerName: 'Не выбран',
      agreedPrice: '', discountExtraAmount: '0', urgencyExtraAmount: '0',
    }), ...form, name: activeItem?.name ?? '', agreedPrice: form.agreedPrice ?? '',
    discountExtraAmount: form.discountExtraAmount ?? '0', urgencyExtraAmount: form.urgencyExtraAmount ?? '0',
  });

  const handleUpdateProduct = async () => {
    if (!editingProduct || !activeItem || isSubmitting) return;
    const itemId = activeItem.id;
    const submitted = structuredClone({ name: activeItem.name, form });
    setIsSubmitting(true);
    try {
      const patch = calculatorFormToProductUpdates(productForm(), { filaments, printers, settings, product: editingProduct });
      const updated = await data.updateSavedCalculation({ ...editingProduct, ...patch,
        catalog_revision: activeItem.productRevision ?? editingProduct.catalog_revision ?? 0 });
      updateDraft(previous => ({ ...previous, items: previous.items.map(item => item.id === itemId ? {
        ...item, productRevision: updated.catalog_revision ?? 0, productEditBaseline: submitted,
      } : item) }));
      showSuccess('Параметры товара обновлены.');
    } catch (error) { showWarning(error instanceof Error ? error.message : 'Не удалось обновить товар.'); }
    finally { setIsSubmitting(false); }
  };

  const handleCreateOrderDirectly = async () => {
    try {
      const saved = await persistProject();
      if (saved) openProjectOrder(createProjectOrderDraft(saved.project, saved.items));
    } catch (error) { showWarning(error instanceof Error ? error.message : 'Не удалось подготовить заказ проекта.'); }
  };

  const handleSaveCalculation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calculationName.trim() || isSubmitting) return;

    const parsedTags = calculationTags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const calculation = calculatorFormToProductUpdates({ ...productForm(), name: calculationName.trim() },
        { filaments, printers, settings });
      await addSavedCalculation({
        name: calculationName.trim(), filament_name: '', printer_name: '',
        weight_g: 0, hours: 0, minutes: 0, quantity: 1, base_cost: 0, final_price: 0,
        ...calculation, category: calculationCategory, tags: parsedTags,
        stock_quantity: 0,
        stl_url: stlUrl.trim() || undefined, stl_file_name: stlFileName || undefined,
        stl_file_data: stlFileData || undefined,
      });
      showSuccess(`Товар «${calculationName.trim()}» успешно сохранен в каталог!`, 'Товар создан');
      setIsSaveModalOpen(false);
      setCalculationName('');
      setCalculationCategory('Разное');
      setCalculationTags('');
      setStlUrl('');
      setStlFileName('');
      setStlFileData('');
    } catch (err) {
      showWarning(err instanceof Error ? err.message : 'Не удалось сохранить расчёт.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isOnline) {
      showWarning(
        'Загрузка локальных файлов STL доступна только при активном подключении к сети. Используйте ссылку на 3D-модель или проверьте соединение.',
        'Требуется подключение'
      );
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    setStlFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setStlFileData(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const ratioValue = 1 + result.appliedMarkupPercent / 100;
  const markupRatio = Number.isInteger(Math.round(ratioValue * 10))
    ? ratioValue.toFixed(1)
    : ratioValue.toFixed(2);
  const hasMultipleReceipts = (draft?.items.length ?? 0) > 1;

  return (
    <div className="w-full max-w-[1500px] mx-auto select-none font-sans">

      {/* 1. ГЛАВНОЕ ОКНО КОНСОЛИ (MERIDIAN COCKPIT CONTAINER) */}
      <div className="relative mx-auto rounded-2xl border border-white/15 bg-neutral-950/90 shadow-[0_20px_80px_-15px_rgba(0,0,0,0.9)] backdrop-blur-2xl overflow-hidden">

        {/* 1. Верхняя панель (Topbar) */}
        <div className="flex flex-wrap items-center justify-between px-4 sm:px-5 py-3 border-b border-white/10 bg-neutral-900/60 font-mono text-xs select-none gap-3">
          {/* Левая часть: Терминальные точки + Заголовок */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Tooltip content="Закрыть калькулятор и перейти на главную">
                <button
                  type="button"
                  onClick={() => { if (!anyProductDirty || window.confirm('Покинуть редактор товара? Черновик сохранён в проекте.')) curtainNavigate('/'); }}
                  className="w-3 h-3 rounded-full bg-red-500/80 border border-red-400/40 hover:bg-red-500 cursor-pointer outline-none shadow-sm shadow-red-500/30"
                />
              </Tooltip>
              <span className="w-3 h-3 rounded-full bg-yellow-500/80 border border-yellow-400/40 inline-block" />
              <span className="w-3 h-3 rounded-full bg-emerald-500/80 border border-emerald-400/40 inline-block" />
            </div>

            <div className="flex items-center gap-2 pl-3 border-l border-white/10 font-mono text-xs text-neutral-300">
              <span className="text-white font-bold">KUMO-CRM</span>
              <span className="text-neutral-600">{'//'}</span>
              <span className="text-neutral-400 hidden sm:inline">КАЛЬКУЛЯТОР</span>

            </div>
          </div>

          {/* Правая часть: Сравнение + Тариф + Кнопка сброса */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 text-xs font-mono">
            <CalculatorProfiles key={ownerId} form={form} disabled={!draft || isSavingProject || isSubmitting}
              onApply={profile => updateWorkspace(previous => { const item = previous.items.find(row => row.id === previous.activeItemId)!;
                return updateDraftForm(previous, item.id, applyCalculatorProfile(item.form, profile)); })} />
            {draft && <CockpitButton icon={Scale} onClick={() => {
              updateWorkspace(previous => setDraftComparison(previous, []));
              setIsComparisonOpen(true);
            }} title="Сравнить два чека проекта">
              Сравнить
            </CockpitButton>}

            <div className="flex items-center gap-1.5 bg-white/[0.03] border border-white/10 px-2.5 py-1 rounded-lg">
              <Zap className="w-3.5 h-3.5 text-neutral-400" />
              <span className="text-neutral-400">Тариф:</span>
              <span className="text-white font-bold">{electricityRate} {currencySymbol}/кВт·ч</span>
              <CustomTooltip
                title="Тариф электроэнергии"
                description="Стоимость 1 кВт·ч для вашей мастерской. Задается в Настройках."
                formula="Ток(₽) = Время(ч) × (Мощность(Вт) / 1000) × Тариф"
                accentColor="neutral"
                align="right"
              >
                <HelpCircle className="w-3 h-3 text-neutral-500 hover:text-white ml-0.5 shrink-0 cursor-help" />
              </CustomTooltip>
            </div>

            <CockpitButton
              icon={RotateCcw}
              onClick={resetCalculator}
              title="Сбросить проект и все параметры печати"
            >
              Сбросить
            </CockpitButton>
          </div>
        </div>


        {/* Предупреждение о редактировании товара */}
        {activeItem?.productId && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-2.5 bg-neutral-900/40 font-mono text-xs">
            <div className="flex items-center gap-2">
              <Package className="w-3.5 h-3.5 text-neutral-400" />
              <span className="text-neutral-300">Товар каталога: <strong className="text-white">{editingProduct?.name ?? activeItem.name}</strong></span>
              {productDirty && <span className="text-amber-400 text-[10px] bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded">изменён</span>}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-44"><NumberInput variant="stat" label="Договорная цена товара" aria-label="Договорная цена товара"
                value={form.agreedPrice === undefined || form.agreedPrice === '' ? null : parseCalculatorNumber(form.agreedPrice)}
                onChange={value => patchForm({ agreedPrice: value === null ? '' : String(value) })} min={0} allowEmpty placeholder="По расчёту" /></div>
              <CockpitButton size="sm" onClick={handleUpdateProduct} disabled={!editingProduct || isSubmitting}>
                Обновить товар
              </CockpitButton>
              <CockpitButton size="sm" onClick={handleOpenSaveModal} disabled={isSubmitting}>
                Как новый товар
              </CockpitButton>
            </div>
          </div>
        )}

        {(draftError || inventory.error) && (
          <p role="alert" className="px-5 py-3 font-mono text-xs text-amber-400">
            {draftError || inventory.error}
          </p>
        )}

        {draft && inventory.error?.includes('BUSINESS_PROJECT_REVISION_CONFLICT') && (
          <div className="px-5 pb-3">
            <CockpitButton disabled={isSavingProject} onClick={async () => {
              setIsSavingProject(true);
              try {
                let view = await inventory.resolveProjectConflict(draft.project.id);
                const current = view.state.projects.find(row => row.id === draft.project.id);
                if (!view.syncError && view.resolvedProjectId !== draft.project.id && current) {
                  view = await inventory.execute({ kind: 'saveProject', id: crypto.randomUUID(), occurredAt: new Date().toISOString(),
                    project: { ...draft.project, revision: current.revision }, items: projectItems });
                }
                const project = view.state.projects.find(row => row.id === draft.project.id);
                if (project) updateDraft(previous => ({ ...previous, project: { ...previous.project, revision: project.revision } }));
                if (view.syncError) showWarning(view.syncError);
                else showSuccess('Ваша версия проекта сохранена.');
              } catch (error) { showWarning(error instanceof Error ? error.message : 'Не удалось разрешить конфликт.'); }
              finally { setIsSavingProject(false); }
            }}>Сохранить мою версию поверх серверной</CockpitButton>
          </div>
        )}

        {!draft && (
          <p role="status" className="px-5 py-3 font-mono text-xs text-neutral-400">
            {isAuthLoading || data.isLoading ? 'Загрузка проекта…' : 'Черновик проекта недоступен.'}
          </p>
        )}

        <fieldset disabled={!draft} className="min-w-0 border-0 p-0 m-0">
          {/* 2. ТЕЛО КАЛЬКУЛЯТОРА С АНИМАЦИЕЙ ПЕРЕХОДА */}
          <CockpitContentTransition>
            <div className="p-5 sm:p-6 bg-gradient-to-b from-neutral-950 to-neutral-900/90">
              <div className={`${styles.workspace} ${draft ? styles.workspaceWithProject : ''}`}
                style={{ '--receipt-column': `${360 + (hasMultipleReceipts ? RECEIPT_STACK_INSET : 0)}px`,
                  '--receipt-inset': hasMultipleReceipts ? `${RECEIPT_STACK_INSET}px` : '0px' } as React.CSSProperties}>

                {/* Calculation parameters sit between the project and item receipts. */}
                <div data-calculator-parameters className={`min-w-0 space-y-3.5 w-full ${styles.parameters}`}>

                  {/* Шапка параметров печати детали */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <span className="font-mono text-xs text-neutral-400 uppercase tracking-wider">
                      ПАРАМЕТРЫ ПЕЧАТИ ДЕТАЛИ
                    </span>

                    <CockpitDropdown
                      value={selectedPrinter?.id ?? ''}
                      onChange={(val) => setPrinterId(val)}
                      footerText={`${printers.length} ПРИНТЕРОВ В КАТАЛОГЕ`} wrapOptionLabels ariaLabel="Принтер расчёта"
                      options={printers.map((p) => ({
                        value: p.id,
                        label: p.name,
                        badge: `${formatCurrency(resolveCalculatorPrinterRates(p, settings).hourlyCost, currencySymbol)}/ч`,
                        statusDotColor: 'gray',
                      }))}
                      variant="ghost"
                      align="right"
                      usePortal
                      dropdownWidth={330}
                      placeholder="Выбрать принтер"
                    />
                  </div>

                  {/* 4 Карточки параметров */}
                  <div className={`grid gap-3 ${styles.parameterGrid}`}>

                    {/* 1. Вес детали */}
                    <div className="bg-white/[0.03] border border-white/10 hover:border-white/20 p-3.5 rounded-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-mono text-neutral-400 block">Общий вес партии (грамм)</label>
                          <CustomTooltip
                            title="Расход и стоимость материала"
                            description="Общий расход материала на весь тираж этой позиции. Укажите вес всей партии из слайсера."
                            formula="Материал(₽) = Вес партии(г) × Средняя цена материала(₽/г)"
                            accentColor="neutral"
                            align="left"
                          >
                            <HelpCircle className="w-3 h-3 text-neutral-500 hover:text-white shrink-0 cursor-help" />
                          </CustomTooltip>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <input
                            type="number"
                            min="0"
                            max="999999"
                            step="any"
                            aria-label="Общий вес партии, г"
                            value={weightG}
                            onChange={(e) => setWeightG(e.target.value === '' ? '' : String(Math.min(999999, parseCalculatorNumber(e.target.value))))}
                            placeholder="0"
                            style={{ width: `${Math.max(1, String(weightG || '').length) + 0.3}ch` }}
                            className="text-xl sm:text-2xl font-bold font-mono text-white bg-transparent focus:outline-none min-w-[1.5ch]"
                          />
                          <span className="text-sm font-mono text-neutral-400">г</span>
                        </div>
                      </div>

                      {/* Селектор пластика под весом */}
                      <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <CockpitDropdown
                            value={selectedFilament?.id ?? ''}
                            onChange={(val) => setFilamentId(val)}
                            footerText={`${filaments.length} МАТЕРИАЛОВ · ЦЕНА КАТУШКИ`} wrapOptionLabels ariaLabel="Материал расчёта"
                            options={filaments.map((f) => ({
                              value: f.id,
                              label: f.name,
                              color: f.color,
                              badge: (() => { const offer = calculatorSpoolOffer(f, inventory.state, data.legacyFilaments);
                                return formatCurrency(offer.price, currencySymbol) + (offer.source === 'estimate' ? '/кг ≈' : ''); })(),
                              subtext: (() => { const offer = calculatorSpoolOffer(f, inventory.state, data.legacyFilaments);
                                return offer.source === 'estimate' ? 'Оценка за килограмм по средней себестоимости' : (offer.source === 'purchase' ? 'Последняя закупка' : 'Исходная катушка') + ' · ' + offer.weight.toLocaleString('ru-RU') + ' г'; })(),
                            }))}
                            variant="card"
                            className="w-full"
                            buttonClassName="w-full"
                            align="left"
                            usePortal
                            dropdownWidth={330}
                            placeholder="Выбрать пластик..."
                          />
                        </div>
                        <span className="text-[10px] font-mono text-neutral-300 font-bold shrink-0">
                          {pricePerGram.toFixed(1)} {currencySymbol}/г
                        </span>
                      </div>
                    </div>

                    {/* 2. Время печати */}
                    <div className="bg-white/[0.03] border border-white/10 hover:border-white/20 p-3.5 rounded-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-mono text-neutral-400 block">Время печати всей партии</label>
                          <CustomTooltip
                            title="Время печати и тираж"
                            description="Длительность работы 3D-принтера для всей партии. Введите общее время из слайсера: повторно умножать его на тираж не нужно."
                            formula="Всего часов = (Дни × 24) + Часы + Минуты / 60"
                            accentColor="neutral"
                            align="left"
                          >
                            <HelpCircle className="w-3 h-3 text-neutral-500 hover:text-white shrink-0 cursor-help" />
                          </CustomTooltip>
                        </div>
                        <div className="mt-1 flex items-baseline gap-0.5 sm:gap-1 font-mono text-base sm:text-2xl font-bold text-white whitespace-nowrap overflow-hidden">
                          <input
                            type="number"
                            min="0"
                            max="999"
                            aria-label="Дни печати"
                            value={days}
                            onChange={(e) => setDays(e.target.value === '' ? '' : String(Math.min(999, parseCalculatorNumber(e.target.value, true))))}
                            placeholder="0"
                            style={{ width: `${Math.max(1, String(days || '').length) + 0.3}ch` }}
                            className="bg-transparent focus:outline-none min-w-[1.2ch]"
                          />
                          <span className="text-xs sm:text-sm font-normal text-neutral-400 mr-1 sm:mr-2">д</span>

                          <input
                            type="number"
                            min="0"
                            max="9999"
                            aria-label="Часы печати"
                            value={hours}
                            onChange={(e) => setHours(e.target.value === '' ? '' : String(Math.min(9999, parseCalculatorNumber(e.target.value, true))))}
                            placeholder="0"
                            style={{ width: `${Math.max(1, String(hours || '').length) + 0.3}ch` }}
                            className="bg-transparent focus:outline-none min-w-[1.2ch]"
                          />
                          <span className="text-xs sm:text-sm font-normal text-neutral-400 mr-1 sm:mr-2">ч</span>

                          <input
                            type="number"
                            min="0"
                            max="59"
                            aria-label="Минуты печати"
                            value={minutes}
                            onChange={(e) => {
                              const val = Math.min(59, Math.max(0, parseInt(e.target.value) || 0));
                              setMinutes(e.target.value === '' ? '' : val.toString());
                            }}
                            placeholder="0"
                            style={{ width: `${Math.max(1, String(minutes || '').length) + 0.3}ch` }}
                            className="bg-transparent focus:outline-none min-w-[1.2ch]"
                          />
                          <span className="text-xs sm:text-sm font-normal text-neutral-400">мин</span>
                        </div>
                      </div>

                      <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] sm:text-[11px] text-neutral-500 font-mono">
                        <span>Тираж партии:</span>
                        <div className="flex items-center gap-1 text-white font-bold">
                          <button
                            type="button"
                            onClick={() => setQuantity(Math.max(1, safeQuantity - 1).toString())}
                            className="text-neutral-400 hover:text-white transition-colors px-1 cursor-pointer"
                          >
                            -
                          </button>
                          <div className="[&_input]:text-xs [&_input]:max-w-16 [&_span]:text-[10px]"><NumberInput variant="inline" label="Тираж партии" aria-label="Тираж партии"
                            value={safeQuantity} min={1} integer unit="шт." onChange={value => setQuantity(String(Math.max(1, Math.trunc(value ?? 1))))} /></div>
                          <button
                            type="button"
                            onClick={() => setQuantity((safeQuantity + 1).toString())}
                            className="text-neutral-400 hover:text-white transition-colors px-1 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 3. Электроэнергия + Износ */}
                    <div className="bg-white/[0.03] border border-white/10 hover:border-white/20 p-3.5 rounded-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-mono text-neutral-400 block">Электроэнергия + Износ</label>
                          <CustomTooltip
                            title="Энергия и амортизация оборудования"
                            description="Почасовые затраты на электроэнергию и износ принтера (сопла, ремни, кинематика)."
                            formula="В час = (Мощность / 1000 × Тариф) + (Цена принтера / Ресурс принтера ч)"
                            accentColor="neutral"
                            align="left"
                          >
                            <HelpCircle className="w-3 h-3 text-neutral-500 hover:text-white shrink-0 cursor-help" />
                          </CustomTooltip>
                        </div>
                        <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-white">
                          {formatCurrency(electricityAndDeprecPerHour, currencySymbol)} / час
                        </div>
                      </div>
                      <span className="text-[10px] text-neutral-500 font-mono mt-2 pt-2 border-t border-white/5 block">
                        Мощность {selectedPrinter?.power_w ?? 0}W + сопло
                      </span>
                    </div>

                    {/* 4. Коэффициент наценки и процент */}
                    <div className="bg-white/[0.03] border border-white/10 hover:border-white/20 p-3.5 rounded-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] font-mono text-neutral-400 block">
                              {markupMode === 'percent' ? 'Наценка (%)' : 'Коэффициент (x)'}
                            </label>
                            <CustomTooltip
                              title="Торговая наценка (Markup)"
                              description="Коэффициент или процент наценки на прямые затраты для формирования розничной цены и прибыли."
                              formula="Цена печати = База себестоимости × (1 + Наценка% / 100)"
                              accentColor="emerald"
                              align="left"
                            >
                              <HelpCircle className="w-3 h-3 text-neutral-500 hover:text-white shrink-0 cursor-help" />
                            </CustomTooltip>
                          </div>

                          <ModeToggle ariaLabel="Единицы наценки" value={markupMode}
                            onChange={value => { setMarkupMode(value); if (value === 'ratio') setRatioInputStr(markupRatio); }}
                            options={[
                              { value: 'percent', label: '%', title: 'Вводить процент наценки (+%)' },
                              { value: 'ratio', label: 'x', title: 'Вводить коэффициент множителя (x)' },
                            ]} />
                        </div>

                        <div className="mt-1 flex items-baseline gap-1 font-mono">
                          {markupMode === 'percent' ? (
                            <>
                              <span className="text-xl sm:text-2xl font-bold font-mono text-emerald-400 select-none">+</span>
                              <input
                                type="number"
                                aria-label="Наценка, %"
                                min="0"
                                max="5000"
                                step="5"
                                value={isMarkupFocused && calcMarkup === '' ? '' : (calcMarkup !== '' ? calcMarkup : currentMarkup)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '') {
                                    setCalcMarkup('');
                                    return;
                                  }
                                  const num = Math.min(5000, Math.max(0, parseFloat(val)));
                                  if (!Number.isNaN(num)) {
                                    setCalcMarkup(String(num));
                                  }
                                }}
                                onFocus={(e) => {
                                  setIsMarkupFocused(true);
                                  e.target.select();
                                }}
                                onBlur={() => setIsMarkupFocused(false)}
                                placeholder={currentMarkup}
                                style={{
                                  width: `${Math.max(1, String(isMarkupFocused && calcMarkup === '' ? currentMarkup : (calcMarkup !== '' ? calcMarkup : currentMarkup)).length) + 0.3}ch`
                                }}
                                className="text-xl sm:text-2xl font-bold font-mono text-emerald-400 bg-transparent focus:outline-none min-w-[1.5ch] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none cursor-text"
                              />
                              <span className="text-sm font-mono text-emerald-400/80 select-none">%</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setMarkupMode('ratio');
                                  setRatioInputStr(markupRatio);
                                }}
                                title="Переключить на ввод коэффициента (x)"
                                className="text-xs font-mono text-neutral-400 hover:text-emerald-300 transition-colors ml-auto shrink-0 cursor-pointer"
                              >
                                ({markupRatio}x)
                              </button>
                            </>
                          ) : (
                            <>
                              <input
                                type="number"
                                min="1"
                                aria-label="Коэффициент наценки"
                                max="51"
                                step="0.1"
                                value={isRatioFocused ? ratioInputStr : markupRatio}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '') {
                                    setRatioInputStr('');
                                    setCalcMarkup('');
                                    return;
                                  }
                                  const r = Math.min(51, Math.max(1, parseFloat(val)));
                                  if (!Number.isNaN(r)) {
                                    setRatioInputStr(String(r));
                                    const pct = Math.max(0, Math.round((r - 1) * 100 * 10) / 10);
                                    setCalcMarkup(pct.toString());
                                  }
                                }}
                                onFocus={(e) => {
                                  setIsRatioFocused(true);
                                  setRatioInputStr(markupRatio);
                                  e.target.select();
                                }}
                                onBlur={() => {
                                  setIsRatioFocused(false);
                                  setRatioInputStr('');
                                }}
                                placeholder={markupRatio}
                                style={{
                                  width: `${Math.max(2, String(isRatioFocused ? ratioInputStr : markupRatio).length) + 0.3}ch`
                                }}
                                className="text-xl sm:text-2xl font-bold font-mono text-emerald-400 bg-transparent focus:outline-none min-w-[2.5ch] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none cursor-text"
                              />
                              <span className="text-sm font-mono text-emerald-400/80 select-none">x</span>
                              <button
                                type="button"
                                onClick={() => setMarkupMode('percent')}
                                title="Переключить на ввод процента (+%)"
                                className="text-xs font-mono text-neutral-400 hover:text-emerald-300 transition-colors ml-auto shrink-0 cursor-pointer"
                              >
                                (+{currentMarkup}%)
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 pt-2 border-t border-white/5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                        <span className="text-neutral-500">Пресет:</span>
                        <ModeToggle ariaLabel="Пресет наценки" value={calcMarkup === '' ? 'auto' : String(Number(currentMarkup))}
                          onChange={value => {
                            if (value === 'auto') setCalcMarkup('');
                            else { setCalcMarkup(value); setRatioInputStr(String(1 + Number(value) / 100)); }
                          }}
                          options={[
                            { value: 'auto', label: 'Авто', ariaLabel: 'Автоматическая наценка' },
                            ...[50, 100, 180, 250].map((value, index) => ({ value: String(value),
                              label: markupMode === 'percent' ? `+${value}%` : `${1 + value / 100}x`, dividerBefore: index === 0 })),
                          ]} />
                      </div>
                    </div>

                  </div>

                  {/* ================= 2. СЕКЦИЯ: ПОСТ-ОБРАБОТКА И ДОП. РАСХОДЫ ================= */}
                  <div className="flex items-center justify-between border-b border-white/10 pb-2 pt-2">
                    <span className="font-mono text-xs text-neutral-400 uppercase tracking-wider">
                      ПОСТ-ОБРАБОТКА И ДОП. РАСХОДЫ
                    </span>
                    <span className="font-mono text-xs text-neutral-300 font-bold">
                      +{formatCurrency(result.defectCost + result.laborCost + result.customCostsTotal, currencySymbol)}
                    </span>
                  </div>

                  {/* Карточки труда и брака */}
                  <div className={`grid gap-3 ${styles.parameterGrid}`}>
                    {/* 5. Ручной труд мастера */}
                    <div className="bg-white/[0.03] border border-white/10 hover:border-white/20 p-3.5 rounded-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] font-mono text-neutral-400 block">Ручной труд</label>
                            <CustomTooltip
                              title="Оплата ручного труда"
                              description="Стоимость времени на снятие поддержек, постобработку и проверку детали. Выберите учёт: расход с наценкой, личный труд в прибыль или расход без наценки."
                              formula="Труд(₽) = (Минуты / 60) × Ставка за час"
                              accentColor="emerald"
                              align="left"
                            >
                              <HelpCircle className="w-3 h-3 text-neutral-500 hover:text-white shrink-0 cursor-help" />
                            </CustomTooltip>
                          </div>
                          <span className="text-[10px] font-mono text-neutral-500">
                            {calcLaborRate !== '' ? calcLaborRate : defaultLaborRateValue} {currencySymbol}/ч
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <input
                            type="number"
                            min="0"
                            max="9999"
                            aria-label="Минуты ручного труда"
                            value={currentLaborMinutes}
                            onChange={(e) => setCalcLaborMinutes(e.target.value === '' ? '' : String(Math.min(9999, parseCalculatorNumber(e.target.value, true))))}
                            placeholder="0"
                            style={{ width: `${Math.max(1, String(currentLaborMinutes || '').length) + 0.3}ch` }}
                            className="text-xl sm:text-2xl font-bold font-mono text-white bg-transparent focus:outline-none min-w-[1.5ch]"
                          />
                          <span className="text-sm font-mono text-neutral-400">мин</span>
                          {result.laborCost > 0 && (
                            <span className="text-xs font-mono text-neutral-300 font-bold ml-auto shrink-0 truncate">
                              +{formatCurrency(result.laborCost, currencySymbol)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Переключение типа труда */}
                      <div className="mt-2 pt-2 border-t border-white/5 space-y-1.5 text-[10px] font-mono">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-neutral-500">Начисление:</span>
                          <ModeToggle ariaLabel="Труд за партию или за штуку" value={calcIsLaborPerUnit ? 'unit' : 'batch'}
                            onChange={value => patchForm({ isLaborPerUnit: value === 'unit' })}
                            options={[
                              { value: 'unit', label: 'За шт.', title: 'Стоимость труда умножается на тираж' },
                              { value: 'batch', label: 'За заказ', title: 'Стоимость труда на всю партию' },
                            ]} />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-neutral-500">Учёт:</span>
                          <AccountingModeToggle ariaLabel="Учёт ручного труда"
                            value={resolveLaborAccountingMode(calcIsOwnerLabor, form.laborMode)}
                            onChange={laborMode => patchForm({ laborMode, isOwnerLabor: laborMode === 'profit_only' })} />
                        </div>
                      </div>
                    </div>

                    {/* 6. Технологический брак */}
                    <div className="bg-white/[0.03] border border-white/10 hover:border-white/20 p-3.5 rounded-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] font-mono text-neutral-400 block">Технологический брак</label>
                            <CustomTooltip
                              title="Закладка на брак и перепечать"
                              description="Процент на покрытие тестовых прогонов, срывов слоев и технологического брака."
                              formula="Брак(₽) = (Пластик + Ток + Амортизация) × (Брак% / 100)"
                              align="left"
                            >
                              <HelpCircle className="w-3 h-3 text-neutral-500 hover:text-white shrink-0 cursor-help" />
                            </CustomTooltip>
                          </div>
                          {result.defectCost > 0 && (
                            <span className="text-xs font-mono text-neutral-300 font-bold shrink-0 truncate">
                              +{formatCurrency(result.defectCost, currencySymbol)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            aria-label="Технологический брак, %"
                            value={calcDefect !== '' ? calcDefect : defaultDefectValue.toString()}
                            onChange={(e) => {
                              const val = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0));
                              setCalcDefect(e.target.value === '' ? '' : val.toString());
                            }}
                            placeholder="0"
                            style={{ width: `${Math.max(1, String(calcDefect !== '' ? calcDefect : defaultDefectValue).length) + 0.3}ch` }}
                            className="text-xl sm:text-2xl font-bold font-mono text-white bg-transparent focus:outline-none min-w-[1.5ch]"
                          />
                          <span className="text-sm font-mono text-neutral-400">%</span>
                        </div>
                      </div>

                      <div className="mt-2 pt-2 border-t border-white/5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                        <span className="text-neutral-500">Пресет:</span>
                        <ModeToggle ariaLabel="Пресет технологического брака" value={calcDefect === '' ? 'auto' : String(Number(currentDefect))}
                          onChange={value => setCalcDefect(value === 'auto' ? '' : value)}
                          options={[
                            { value: 'auto', label: 'Авто', ariaLabel: 'Автоматический брак' },
                            ...[0, 5, 10, 15].map((value, index) => ({ value: String(value), label: `${value}%`, dividerBefore: index === 0 })),
                          ]} />
                      </div>
                    </div>
                  </div>

                  <CalculatorAdjustmentsPanel key={`adjustments:${draft?.project.id}:${activeItem?.id}`}
                    adjustments={adjustmentOptions.map(option => ({ ...option,
                      basis: option.isDiscount ? result.priceWithUrgency : result.baseRetailPrice,
                      notice: option.scope === 'item' && option.isDiscount && result.isMinOrderApplied
                        ? `Итог ограничен минимальной ценой: ${formatCurrency(result.minOrderPrice, currencySymbol)}`
                        : option.scope === 'item' && (result.agreedPrice !== null || draft?.project.agreed_price != null)
                          ? 'Итог задан согласованной ценой. Корректировка учтена в расчётной цене.' : undefined,
                    }))} currency={currencySymbol} />
                  <section className="font-mono">
                    <CalculatorOptionsPanel key={`${draft?.project.id}:${activeItem?.id}`} services={calcCustomCostItems}
                      onServicesChange={setCalcCustomCostItems} currency={currencySymbol}
                      quantity={Math.max(1, parseCalculatorNumber(quantity, true))} markup={Number(currentMarkup) || 0} totalAmount={result.customCostsTotal} />
                  </section>
                </div>

                <CalculatorReceiptPair className={styles.receipts}>
                  {draft && <aside aria-label="Чек всего проекта" className={`min-w-0 ${styles.project}`}>
                    <ProjectSummaryReceipt key={draft.project.id} projectName={draft.project.name} lines={projectItems} totals={projectTotals} currencySymbol={currencySymbol}
                      activeItemId={draft.activeItemId}
                      onCreateOrder={handleCreateOrderDirectly}
                      onMoveItem={(id, direction) => updateWorkspace(previous => moveDraftItem(previous, id, direction))}
                      priceStale={draft.project.agreed_price !== null && draft.projectAgreedPriceBasis !== projectBasis}
                      onConfirmPrice={() => setProjectPrice(draft.project.agreed_price)} targetMargin={targetMargin} onTargetMarginChange={setTargetMargin}
                      onSelectItem={selectItem}
                      onAddItem={() => addItem()}
                      onCopyItem={id => addItem(id)}
                      onDeleteItem={deleteItem}
                      onNameChange={name => updateDraft(previous => ({ ...previous, project: { ...previous.project, name } }))}
                      onAgreedPriceChange={setProjectPrice}
                      onCreate={openProjectCatalog} disabled={isSavingProject || isSubmitting} />
                  </aside>}

                  {/* Current item receipt stays in the right-hand column. */}
                  <div className={`w-full min-w-0 ${styles.itemReceipt}`}>
                    {draft && <>
                      <ReceiptStack key={draft.project.id} draft={draft} lines={projectItems} onUpdate={updateWorkspace} hideToolbar showTabs={false}
                        actions={<div data-receipt-actions className="space-y-2 font-mono p-5 pt-1">
                          <motion.button type="button" className="w-full h-10 rounded-xl bg-neutral-950/10 border border-neutral-950/30 text-neutral-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50" whileHover={{ backgroundColor: 'rgba(10,10,10,0.2)' }} onClick={() => setIsClientReceiptOpen(true)} disabled={!selectedFilament}>
                            <Share2 className="w-3.5 h-3.5" /><span>Чек для клиента (PNG / PDF)</span>
                          </motion.button>
                          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,130px),1fr))] gap-2">
                            <motion.button type="button" className="h-9 rounded-xl bg-neutral-950/15 border border-neutral-950/30 text-neutral-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50" whileHover={{ backgroundColor: 'rgba(10,10,10,0.22)' }} onClick={handleOpenSaveModal} disabled={!selectedFilament}><Package className="w-3.5 h-3.5 shrink-0" />В Каталог</motion.button>
                            <motion.button type="button" className="h-9 rounded-xl bg-neutral-950/15 border border-neutral-950/30 text-neutral-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50" whileHover={{ backgroundColor: 'rgba(10,10,10,0.22)' }} onClick={handleCopyClientMessage} disabled={!selectedFilament}>
                              {copied ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}<span>{copied ? 'Скопировано!' : 'Копировать КП'}</span>
                            </motion.button>
                          </div>
                        </div>}
                        renderActive={({ item, line }) => <ReceiptPaperTicket item={item} line={line} currencySymbol={currencySymbol} showActions={false}
                            priceEditorDisabled={isSavingProject || isSubmitting}
                            priceStale={Boolean(item?.form?.agreedPrice !== undefined && item.form.agreedPrice !== '' && item.form.agreedPriceBasis !== itemPriceBases.get(item.id))}
                            onConfirmPrice={() => item && line && setItemPrice(item.id, line.result.agreedPrice)}
                            targetMargin={targetMargin} onTargetMarginChange={setTargetMargin}
                            onAgreedPriceChange={item ? value => setItemPrice(item.id, value) : undefined}
                            headerSlot={<ReceiptItemActions
                              onAdd={() => addItem()}
                              onCopy={() => addItem(item?.id)}
                              onDelete={() => deleteItem(item?.id ?? draft.activeItemId)}
                              canDelete={draft.items.length > 1} />}
                            onNameChange={item ? name => updateWorkspace(previous => ({ ...previous,
                              items: previous.items.map(row => row.id === item.id ? { ...row, name } : row) })) : undefined} />}
                      />
                    </>}
                  </div>
                </CalculatorReceiptPair>

              </div>
            </div>
          </CockpitContentTransition>
        </fieldset>

        {/* 3. ПОДВАЛ КОНСОЛИ */}
        <div className="border-t border-white/10 px-5 py-2.5 bg-neutral-950 flex flex-wrap gap-2 items-center justify-between text-[11px] font-mono text-neutral-500">
          <div className="flex items-center gap-3">
            <span>{inventory.mode === 'cloud' ? 'Облачный режим' : 'Локальный режим'}</span>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">{draftError ? 'Ошибка сохранения черновика' : draft ? 'Черновик сохранён на устройстве' : 'Загрузка черновика'}</span>
          </div>
          <div role="status">{inventory.error ? 'Ошибка синхронизации' : inventory.pendingCount > 0 ? `Ожидают синхронизации: ${inventory.pendingCount}` : 'Нет операций в очереди'}</div>
        </div>

      </div>


      {undo && <div role="status" className="fixed inset-x-3 bottom-3 z-[999] mx-auto max-w-lg rounded border border-white/20 bg-neutral-900 p-3 shadow-xl flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-white">
        <span>{undo.label}</span><div className="flex gap-2"><CockpitButton onClick={undoLastChange}>Вернуть</CockpitButton><CockpitButton onClick={dismissUndo}>Закрыть</CockpitButton></div>
      </div>}
      {/* МОДАЛЬНОЕ ОКНО ЧЕКА ДЛЯ КЛИЕНТА (PNG / PDF) */}
      <ComparisonModal isOpen={isComparisonOpen} onClose={() => setIsComparisonOpen(false)}
        draft={draft} lines={projectItems} currencySymbol={currencySymbol} onUpdate={updateWorkspace} />
      <ClientReceiptModal
        isOpen={isClientReceiptOpen}
        onClose={() => setIsClientReceiptOpen(false)}
        quantity={quantity}
        weightG={weightG}
        itemName={activeItem?.name}
        printerName={selectedPrinter?.name || '3D-печать'}
        filamentName={selectedFilament?.name || 'Пластик'}
        currencySymbol={currencySymbol}
        result={result}
      />

      {catalogSession?.ownerId === ownerId && <ProjectCatalogModal key={catalogSession.id} plan={catalogSession.plan} isOpen={isProjectCatalogOpen}
        currencySymbol={currencySymbol} onClose={keepDraft => { setIsProjectCatalogOpen(false); if (!keepDraft) setCatalogSession(null); }}
        onComplete={() => { setIsProjectCatalogOpen(false); setCatalogSession(null); }} />}

      <CockpitModal isOpen={isSaveModalOpen} onClose={() => { if (!isSubmitting) setIsSaveModalOpen(false); }}
        title="Сохранение в каталог" subtitle="Товар из активного расчёта" maxWidth="lg">
                      <form onSubmit={handleSaveCalculation} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-300">Название изделия</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="напр. Корпус прибора (ABS)"
                    aria-label="Название изделия"
                    value={calculationName}
                    onChange={(e) => setCalculationName(e.target.value)}
                    className="w-full h-10 bg-neutral-900 border border-white/15 rounded-xl px-3 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <CockpitDropdown
                    label="Категория"
                    footerText={`${categoriesList.length} КАТЕГОРИЙ`}
                    value={calculationCategory}
                    onChange={(val) => setCalculationCategory(val)}
                    options={categoriesList.map((cat) => ({
                      value: cat.id,
                      label: cat.label,
                    }))}
                    variant="input"
                    placeholder="Выберите категорию..."
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-300">Теги (через запятую)</label>
                  <input
                    type="text"
                    placeholder="PLA, Корпус, Дрон..."
                    aria-label="Теги изделия"
                    value={calculationTags}
                    onChange={(e) => setCalculationTags(e.target.value)}
                    className="w-full h-10 bg-neutral-900 border border-white/15 rounded-xl px-3 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-300">Ссылка на 3D-модель</label>
                  <input
                    type="text"
                    placeholder="https://printables.com/..."
                    aria-label="Ссылка на 3D-модель"
                    value={stlUrl}
                    onChange={(e) => setStlUrl(e.target.value)}
                    className="w-full h-10 bg-neutral-900 border border-white/15 rounded-xl px-3 text-xs text-white font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-300">Файл STL / 3MF</label>
                  <div className="flex items-center justify-between p-3 bg-neutral-900 border border-white/10 rounded-xl text-xs">
                    <span className="text-neutral-400 truncate">{stlFileName || 'Файл не выбран'}</span>
                    <label className="px-3 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg cursor-pointer">
                      Загрузить
                      <input type="file" accept=".stl,.3mf,.zip" onChange={handleFileUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                  <CockpitButton
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'Сохранение...' : 'Сохранить в каталог'}
                  </CockpitButton>
                </div>
              </form>
      </CockpitModal>

    </div>
  );
}
