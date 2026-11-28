import { calculatePrintCost } from '../../shared/lib/formulas';
import type { ProjectWorkspaceLine } from '../../widgets/Calculator/ProjectWorkspaceControls';

const filament = { id: 'demo-pla', name: 'PLA · Песочный', price: 1800, weight_g: 1000 };
const printer = { id: 'demo-printer', name: 'Bambu Lab A1', price: 45000, power_w: 120, lifespan_hours: 8000 };
const demoLines: ProjectWorkspaceLine[] = [
  { id: 'demo-body', name: 'Корпус прибора', weight: 180, hours: 5, quantity: 3 },
  { id: 'demo-cover', name: 'Крышка корпуса', weight: 65, hours: 2, quantity: 3 },
  { id: 'demo-mount', name: 'Крепление', weight: 40, hours: 1, quantity: 6 },
].map(item => {
  const inputs = { weightG: item.weight, hours: item.hours, minutes: 0, laborMinutes: 20, laborRatePerHour: 600,
    quantity: item.quantity, markupPercent: 150, defectPercent: 5, filament, printer, settings: null };
  return { id: item.id, name: item.name, quantity: item.quantity, inputs, result: calculatePrintCost(inputs) };
});

export function estimateDemoLines(count: number): ProjectWorkspaceLine[] {
  return Array.from({ length: count }, (_, index) => {
    const source = demoLines[index % demoLines.length];
    const inputs = { ...source.inputs!, customCostItems: [
      { id: `pack-${index}`, name: 'Упаковка', amount: 35, isPerUnit: true, isEnabled: true, mode: 'cost_no_markup' as const },
      { id: `model-${index}`, name: 'Подготовка модели', amount: 150, isEnabled: true, mode: 'profit_only' as const },
    ] };
    return { ...source, id: `estimate-demo-${index}`, name: count > 3 ? `${source.name} ${Math.floor(index / 3) + 1}` : source.name,
      inputs, result: calculatePrintCost(inputs) };
  });
}
