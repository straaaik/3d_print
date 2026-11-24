import type { FoundationState, FilamentVariant } from '../../shared/types/foundation';
import type { FilamentCardLine, FilamentCardMaterial } from '../../shared/ui/FilamentLineCard';

export const filamentLineSorts = [
  { value: 'name-asc', label: 'Название: А → Я' },
  { value: 'name-desc', label: 'Название: Я → А' },
  { value: 'stock-desc', label: 'Остаток: больше сначала' },
  { value: 'stock-asc', label: 'Остаток: меньше сначала' },
  { value: 'cost-asc', label: 'Цена за грамм: дешевле' },
  { value: 'cost-desc', label: 'Цена за грамм: дороже' },
  { value: 'material', label: 'По типу пластика' },
  { value: 'newest', label: 'Сначала новые' },
] as const;

export interface FilamentLineView {
  query: string;
  /** null means all; an empty string selects variants without a configured type. */
  material: string | null;
  availability: 'all' | 'available' | 'empty';
  sort: typeof filamentLineSorts[number]['value'];
}

export const defaultFilamentLineView: FilamentLineView = { query: '', material: null, availability: 'all', sort: 'name-asc' };
const key = (value: string) => value.trim().toLocaleLowerCase('ru-RU');
const compare = (a: string, b: string) => a.localeCompare(b, 'ru-RU', { numeric: true, sensitivity: 'base' });

export function getFilamentTypeOptions(materials: readonly FilamentCardMaterial[]) {
  const types = new Map<string, { value: string; label: string; count: number }>();
  for (const material of materials) {
    const value = key(material.material);
    const type = types.get(value);
    if (type) type.count++;
    else types.set(value, { value, label: material.material.trim() || 'Без типа', count: 1 });
  }
  return [...types.values()].sort((a, b) => a.value === '' ? 1 : b.value === '' ? -1 : compare(a.label, b.label));
}

export function getFilamentLineMaterials(line: FilamentCardLine, variants: readonly FilamentVariant[], view: FilamentLineView) {
  const byId = new Map(variants.map(variant => [variant.id, variant]));
  const query = key(view.query);
  const rows = line.materials.map(material => ({ ...material,
    costPerG: byId.get(material.id)?.average_cost_per_g ?? 0,
    createdAt: byId.get(material.id)?.created_at ?? '',
  })).filter(material =>
    (view.material === null || key(material.material) === key(view.material)) &&
    (view.availability === 'all' || (view.availability === 'available' ? material.stock > 0 : material.stock === 0)) &&
    key([material.name, material.material, material.color].join(' ')).includes(query)
  );
  return rows.sort((a, b) => {
    let order = 0;
    switch (view.sort) {
      case 'name-desc': order = compare(b.name, a.name); break;
      case 'stock-desc': order = b.stock - a.stock; break;
      case 'stock-asc': order = a.stock - b.stock; break;
      case 'cost-asc': order = a.costPerG - b.costPerG; break;
      case 'cost-desc': order = b.costPerG - a.costPerG; break;
      case 'material': order = compare(a.material, b.material); break;
      case 'newest': order = compare(b.createdAt, a.createdAt); break;
      default: order = compare(a.name, b.name);
    }
    return order || compare(a.name, b.name) || compare(a.id, b.id);
  });
}

/** Whole-line accounting totals are independent of presentation filters. */
export function getFilamentLineSummary(line: FilamentCardLine, state: FoundationState) {
  const ids = new Set(line.materials.map(material => material.id));
  const variants = state.variants.filter(variant => ids.has(variant.id));
  const purchases = state.purchases.filter(purchase => ids.has(purchase.variant_id));
  const movements = state.filamentMovements.filter(movement => ids.has(movement.variant_id));
  const stockG = variants.reduce((sum, variant) => sum + variant.stock_g, 0);
  const stockValue = variants.reduce((sum, variant) => sum + variant.stock_g * variant.average_cost_per_g, 0);
  return {
    count: variants.length,
    typeCount: new Set(line.materials.map(material => key(material.material)).filter(Boolean)).size,
    colorCount: new Set(variants.map(variant => key(variant.color))).size,
    inStockCount: variants.filter(variant => variant.stock_g > 0).length,
    emptyCount: variants.filter(variant => variant.stock_g === 0).length,
    stockG, stockValue,
    averageCostPerG: stockG > 0 ? stockValue / stockG : 0,
    purchaseCount: purchases.length,
    purchasedG: purchases.reduce((sum, purchase) => sum + purchase.weight_g, 0),
    purchasedValue: purchases.reduce((sum, purchase) => sum + purchase.total_price, 0),
    lastPurchaseAt: purchases.reduce<string | null>((latest, purchase) => !latest || purchase.purchased_at > latest ? purchase.purchased_at : latest, null),
    usedG: movements.reduce((sum, movement) => sum + Math.max(0, -movement.delta_g), 0),
    movementCount: movements.length,
    deficitG: state.deficits.reduce((sum, deficit) => sum + (ids.has(deficit.variant_id) ? deficit.grams : 0), 0),
  };
}
