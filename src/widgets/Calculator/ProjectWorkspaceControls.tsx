import type { DetailedCalculationResult, CalculateCostParams } from '../../shared/lib/formulas';

export interface ProjectWorkspaceLine {
  inputs?: CalculateCostParams;
  id: string;
  name: string;
  quantity: number;
  result: DetailedCalculationResult;
}
