import type { AssemblyPrintedPart, ProductCollection, SavedCalculation } from '../types';
import { calculatePrintCost, calculateProjectResources, type CalculateCostParams, type ProjectTotalsResult } from './formulas';

export type ProjectCatalogKind = 'products' | 'collection' | 'assembly';
export type CatalogProductSeed = Omit<SavedCalculation, 'id' | 'created_at'>;
export interface ProjectCatalogLine { id: string; name: string; quantity: number; inputs?: CalculateCostParams }
export interface ProjectCatalogPlan {
  kind: ProjectCatalogKind;
  name: string;
  products: CatalogProductSeed[];
  assembly: CatalogProductSeed;
}

/** Allocate project adjustments in cents, retaining a zero agreement and an exact total. */
function allocatePrice(prices: number[], quantities: number[], total: number): number[] {
  const sum = prices.reduce((value, price) => value + price, 0);
  const weights = sum > 0 ? prices : quantities;
  const weight = weights.reduce((value, item) => value + item, 0);
  const cents = Math.round(total * 100);
  const exact = weights.map(item => cents * item / weight);
  const allocated = exact.map(Math.floor);
  const order = exact.map((value, index) => ({ index, remainder: value - allocated[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  const remaining = cents - allocated.reduce((value, item) => value + item, 0);
  for (let index = 0; index < remaining; index++) allocated[order[index].index]++;
  return allocated.map(value => value / 100);
}

function productFromInputs(name: string, inputs: CalculateCostParams): CatalogProductSeed {
  const result = calculatePrintCost(inputs);
  return { name, type: 'single', filament_id: inputs.filament?.id, filament_name: inputs.filament?.name ?? 'Не выбран',
    filament_color: inputs.filament?.color, printer_id: inputs.printer?.id, printer_name: inputs.printer?.name ?? 'Не выбран',
    weight_g: inputs.weightG, hours: (inputs.days ?? 0) * 24 + inputs.hours, minutes: inputs.minutes,
    quantity: inputs.quantity, base_cost: result.totalBaseCost, final_price: result.totalFinalPrice,
    labor_minutes: inputs.laborMinutes, labor_rate_per_hour: inputs.laborRatePerHour ?? inputs.settings?.labor_rate_per_hour,
    is_owner_labor: result.isOwnerLabor, is_labor_per_unit: result.isLaborPerUnit,
    markup_percent: result.appliedMarkupPercent, defect_percent: inputs.defectPercent ?? inputs.settings?.default_defect_percent,
    custom_cost_items: structuredClone(inputs.customCostItems ?? []), discount_percent: inputs.discountPercent,
    discount_amount: inputs.discountAmount, urgency_percent: inputs.urgencyPercent, urgency_amount: inputs.urgencyAmount,
    agreed_price: inputs.agreedPrice ?? null, stock_quantity: 0, category: 'Разное', tags: [],
    calculation_snapshot: { version: 1, inputs: structuredClone(inputs), result } };
}

/** Assembly rows describe one physical unit; their quantity restores the original batch. */
function assemblyPart(product: CatalogProductSeed, id: string): AssemblyPrintedPart {
  const input = product.calculation_snapshot!.inputs;
  const result = product.calculation_snapshot!.result;
  const quantity = product.quantity;
  const unit = productFromInputs(product.name, { ...structuredClone(input), quantity: 1, weightG: input.weightG / quantity,
    days: 0, hours: ((input.days ?? 0) * 24 + input.hours + input.minutes / 60) / quantity, minutes: 0,
    laborMinutes: result.effectiveLaborMinutes / quantity, isLaborPerUnit: false,
    customCostItems: input.customCostItems?.map(item => ({ ...item, amount: item.isPerUnit ? item.amount : item.amount / quantity })),
    discountAmount: (input.discountAmount ?? 0) / quantity, urgencyAmount: (input.urgencyAmount ?? 0) / quantity,
    agreedPrice: product.final_price / quantity });
  return { ...unit, id, name: product.name, quantity, base_cost: product.base_cost / quantity,
    final_price: product.final_price / quantity };
}

export function createProjectCatalogPlan(kind: ProjectCatalogKind, name: string, lines: ProjectCatalogLine[], totals: ProjectTotalsResult): ProjectCatalogPlan {
  if (!name.trim() || !lines.length || !Number.isFinite(totals.totalFinalPrice) || totals.totalFinalPrice < 0
    || lines.some(line => !line.name.trim() || !line.inputs
    || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.inputs.quantity !== line.quantity)) {
    throw new Error('Проверьте название проекта, названия расчётов и тираж каждой позиции.');
  }
  const prices = lines.map(line => calculatePrintCost(line.inputs!).totalFinalPrice);
  const allocated = allocatePrice(prices, lines.map(line => line.quantity), totals.totalFinalPrice);
  const adjusted = totals.totalFinalPrice !== totals.baseRetailPrice;
  const products = lines.map((line, index) => productFromInputs(line.name.trim(), {
    ...structuredClone(line.inputs!), ...(adjusted ? { agreedPrice: allocated[index] } : {}),
  }));
  const resources = calculateProjectResources(lines.map(line => ({ ...line, result: calculatePrintCost(line.inputs!) })));
  if (kind === 'products' && products.length === 1) products[0].name = name.trim();
  return { kind, name: name.trim(), products, assembly: {
    name: name.trim(), type: 'assembly', filament_name: 'Материалы проекта', printer_name: 'Принтеры проекта',
    weight_g: resources.weightG, hours: resources.printHours, minutes: 0, quantity: 1,
    base_cost: totals.totalBaseCost, final_price: totals.totalFinalPrice, stock_quantity: 0, category: 'Разное', tags: [],
    assembly_parts: products.map((product, index) => assemblyPart(product, lines[index].id)),
    assembly_hardware: [], assembly_electronics: [], assembly_labor_minutes: 0, assembly_labor_cost: 0,
  } };
}

export interface ProjectCatalogProgress { collection?: ProductCollection; products: SavedCalculation[] }
interface ProjectCatalogWriter {
  addProduct: (product: CatalogProductSeed) => Promise<SavedCalculation>;
  addCollection: (collection: Omit<ProductCollection, 'id' | 'created_at'>) => Promise<ProductCollection>;
}

/** Resume partial saves without recreating acknowledged products or the collection. */
export async function saveProjectCatalogPlan(plan: ProjectCatalogPlan, writer: ProjectCatalogWriter,
  progress: ProjectCatalogProgress, onProgress: () => void = () => {}) {
  if (plan.kind === 'assembly') {
    if (!progress.products.length) { progress.products.push(await writer.addProduct({ ...plan.assembly, name: plan.name })); onProgress(); }
    return;
  }
  if (plan.kind === 'collection' && !progress.collection) {
    progress.collection = await writer.addCollection({ name: plan.name, category: 'Разное', tags: [] }); onProgress();
  }
  for (let index = progress.products.length; index < plan.products.length; index++) {
    progress.products.push(await writer.addProduct({ ...plan.products[index],
      ...(progress.collection ? { collection_id: progress.collection.id, collection_name: progress.collection.name } : {}) }));
    onProgress();
  }
}
