'use client';

import { Copy, Plus, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Tooltip } from '../../shared/ui/Tooltip';

interface ReceiptItemActionsProps {
  onAdd: () => void;
  onCopy: () => void;
  onDelete: () => void;
  canDelete: boolean;
}

export function ReceiptItemActions({ onAdd, onCopy, onDelete, canDelete }: ReceiptItemActionsProps) {
  const reducedMotion = useReducedMotion();
  const actions = [
    { label: 'Добавить деталь', hint: 'Добавить новый расчёт в проект', icon: Plus, onClick: onAdd },
    { label: 'Копия', hint: 'Создать копию текущей детали', icon: Copy, onClick: onCopy },
    { label: 'Удалить деталь', hint: canDelete ? 'Удалить текущую деталь' : 'Нельзя удалить последнюю деталь', icon: Trash2, onClick: onDelete, disabled: !canDelete },
  ];
  return <div role="group" aria-label="Действия расчёта" className="flex justify-end gap-1.5 pb-3">
    {actions.map(({ label, hint, icon: Icon, onClick, disabled }) => <Tooltip key={label} content={hint}>
      <motion.button type="button" aria-label={label} onClick={onClick} disabled={disabled}
        whileHover={disabled ? undefined : { backgroundColor: 'rgba(10,10,10,0.2)' }}
        transition={{ duration: reducedMotion ? 0 : 0.16 }}
        className="h-11 w-11 sm:h-8 sm:w-8 rounded border border-neutral-950/20 bg-neutral-950/10 text-neutral-700 flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-1 focus-visible:outline-neutral-950/70">
        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      </motion.button>
    </Tooltip>)}
  </div>;
}
