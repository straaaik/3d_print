'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { normalizeNumericValue, parseNumericDraft } from '../lib/numericInput';
import { StatCard } from './StatCard';

export interface NumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'type' | 'min' | 'max'> {
  label: React.ReactNode;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  allowEmpty?: boolean;
  /** Whole units such as the batch quantity; normalized on blur. */
  integer?: boolean;
  error?: string;
  hint?: string;
  /** 'stat' renders a metric card; 'inline' edits directly inside an existing card. */
  variant?: 'field' | 'stat' | 'inline';
  /** Unit suffix shown after the number in the stat variant. */
  unit?: string;
  /** Header slot of the stat variant, e.g. a ModeToggle. */
  action?: React.ReactNode;
}

export const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  { id, label, value, onChange, min, max, allowEmpty = false, integer = false, error, hint, className = '',
    variant = 'field', unit, action, onFocus, onBlur, ...rest }, forwardedRef,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const focused = useRef(false);
  const [draft, setDraft] = useState(value === null ? '' : String(value));

  useEffect(() => {
    if (!focused.current) setDraft(value === null ? '' : String(value));
  }, [value]);

  const setRefs = (node: HTMLInputElement | null) => {
    if (typeof forwardedRef === 'function') forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  const isStat = variant === 'stat';
  const isMetric = isStat || variant === 'inline';
  const control = (
    <input
      {...rest}
      ref={setRefs}
      id={inputId}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      aria-label={rest['aria-label'] ?? (variant === 'inline' && typeof label === 'string' ? label : undefined)}
      value={draft}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : rest['aria-describedby']}
      className={isMetric
        ? `bg-transparent focus:outline-none text-xl sm:text-2xl font-bold font-mono tabular-nums text-white placeholder-neutral-600 placeholder:text-sm placeholder:sm:text-base placeholder:font-normal disabled:opacity-40 min-w-[1.5ch] max-w-full ${className}`
        : `w-full h-full bg-transparent focus:outline-none px-3 text-white text-xs font-mono tabular-nums placeholder-neutral-600 disabled:opacity-40 ${className}`}
      style={isMetric ? { width: `${draft.length ? draft.length + 0.3 : Math.max(1.3, String(rest.placeholder ?? '').length * 0.68 + 0.5)}ch` } : undefined}
      onFocus={(event) => {
        focused.current = true;
        if (value === 0) event.currentTarget.select();
        onFocus?.(event);
      }}
      onChange={(event) => {
        const parsed = parseNumericDraft(event.currentTarget.value, min !== undefined && min < 0);
        if (parsed.kind === 'invalid') return;
        setDraft(parsed.draft);
        if (parsed.kind === 'valid' && !Object.is(parsed.value, value)) onChange(parsed.value);
        if (parsed.kind === 'transient' && parsed.draft === '' && allowEmpty && value !== null) onChange(null);
      }}
      onBlur={(event) => {
        focused.current = false;
        const normalized = normalizeNumericValue(draft, value, { min, max, allowEmpty, integer });
        setDraft(normalized === null ? '' : String(normalized));
        if (!Object.is(normalized, value)) onChange(normalized);
        onBlur?.(event);
      }}
    />
  );

  if (variant === 'inline') return <div className="min-w-0">
    <div className="flex min-w-0 items-baseline gap-1">{control}
      {unit && <span className="shrink-0 text-sm font-mono text-neutral-400">{unit}</span>}</div>
    {error && <span id={`${inputId}-error`} className="text-rose-400 text-[11px]">{error}</span>}
    {hint && !error && <span id={`${inputId}-hint`} className="text-neutral-500 text-[10px]">{hint}</span>}
  </div>;

  if (isStat) {
    return (
      <div className="w-full min-w-0">
        <StatCard label={label} htmlFor={inputId} action={action} footer={error || !hint ? undefined : <span id={`${inputId}-hint`}>{hint}</span>}>
          <div className="flex items-baseline gap-1">
            {control}
            {unit && <span className="text-sm font-mono text-neutral-400">{unit}</span>}
          </div>
        </StatCard>
        {error && <span id={`${inputId}-error`} className="text-rose-400 text-[11px] font-mono block mt-1">{error}</span>}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-1.5 font-mono text-xs">
      <label htmlFor={inputId} className="text-neutral-400 uppercase tracking-wider select-none">{label}</label>
      <motion.div whileHover={{ borderColor: 'rgba(255,255,255,0.25)' }}
        transition={{ duration: 0.18 }}
        className="w-full h-9 min-h-[36px] bg-neutral-950/80 border border-white/15 focus-within:border-white/30 rounded-lg">
      {control}
      </motion.div>
      {error && <span id={`${inputId}-error`} className="text-rose-400 text-[11px]">{error}</span>}
      {hint && !error && <span id={`${inputId}-hint`} className="text-neutral-500 text-[10px]">{hint}</span>}
    </div>
  );
});

NumberInput.displayName = 'NumberInput';
