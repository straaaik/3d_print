'use client';

import type { CustomCostMode } from '../types';
import { COST_ACCOUNTING_OPTIONS } from '../lib/costAccounting';
import { ModeToggle } from './StatCard';

/** All editable accounting choices share the same labels, order and appearance. */
export function AccountingModeToggle({ value, onChange, ariaLabel }: {
  value: CustomCostMode;
  onChange: (value: CustomCostMode) => void;
  ariaLabel: string;
}) {
  return <ModeToggle value={value} onChange={onChange} ariaLabel={ariaLabel} options={COST_ACCOUNTING_OPTIONS} />;
}
