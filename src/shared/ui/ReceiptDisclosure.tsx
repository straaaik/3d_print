'use client';

import React, { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';

export function ReceiptDisclosure({ label, summary, children }: {
  label: string; summary: React.ReactNode; children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const reduceMotion = useReducedMotion();
  return <div className="min-w-0">
    <motion.button type="button" aria-label={label} aria-expanded={expanded} aria-controls={expanded ? id : undefined}
      onClick={() => setExpanded(previous => !previous)} whileHover={{ backgroundColor: 'rgba(10,10,10,0.04)' }}
      className="flex w-full items-start gap-2 py-3 text-left cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-neutral-950/50">
      <span className="min-w-0 flex-1">{summary}</span>
      <motion.span aria-hidden="true" animate={{ rotate: expanded ? 180 : 0 }} transition={{ duration: reduceMotion ? 0 : 0.2 }} className="mt-0.5 shrink-0">
        <ChevronDown className="h-3.5 w-3.5" />
      </motion.span>
    </motion.button>
    <AnimatePresence initial={false}>
      {expanded && <motion.div key="details" id={id} role="region" aria-label={`Подробности · ${label}`} data-calculation-details
        initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
        <div className="border-t border-dashed border-neutral-950/20 pb-4 pt-3 font-normal">{children}</div>
      </motion.div>}
    </AnimatePresence>
  </div>;
}
