'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface StatCardProps {
  label: React.ReactNode;
  /** Id of the control this card labels; keeps the compact label accessible. */
  htmlFor?: string;
  /** Right-aligned slot in the header row, e.g. a ModeToggle. */
  action?: React.ReactNode;
  /** Muted caption below a divider, e.g. a default value hint. */
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Console metric card shared by the calculator parameter sections. */
export function StatCard({ label, htmlFor, action, footer, children, className = '' }: StatCardProps) {
  return (
    <motion.div whileHover={{ borderColor: 'rgba(255,255,255,0.2)' }} transition={{ duration: 0.18 }}
      className={`bg-white/[0.03] border border-white/10 focus-within:border-white/30 p-3.5 rounded-xl flex flex-col justify-between font-mono min-w-0 ${className}`}>
      <div>
        <div className="flex items-center justify-between gap-2 min-h-[20px]">
          <label htmlFor={htmlFor} className="text-[11px] text-neutral-400 block select-none">{label}</label>
          {action}
        </div>
        <div className="mt-1">{children}</div>
      </div>
      {footer && <div className="text-[10px] text-neutral-500 mt-2 pt-2 border-t border-white/5">{footer}</div>}
    </motion.div>
  );
}

export interface StatCardActionProps extends Pick<React.ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'onClick' | 'disabled' | 'title' | 'aria-label' | 'aria-pressed' | 'aria-expanded' | 'aria-controls' | 'className'> {
  active?: boolean;
}

/** Small parameter action matching calculator presets, without console button brackets. */
export function StatCardAction({ active = false, className = '', ...props }: StatCardActionProps) {
  return <motion.button {...props} type="button" data-stat-card-action
    initial={false}
    animate={{ opacity: active ? 1 : 0.85 }}
    whileHover={props.disabled ? undefined : { opacity: active ? 0.85 : 1 }}
    transition={{ duration: 0.18 }}
    className={`inline-flex min-w-0 items-center justify-center gap-1 rounded border px-1.5 py-1 text-center font-mono text-[10px] leading-snug focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/40 disabled:opacity-40 disabled:cursor-default ${
      active ? 'border-white/10 bg-white/5 text-neutral-200 font-bold' : 'border-white/10 bg-white/[0.03] text-neutral-400'
    } ${className} ${props.disabled ? '' : 'cursor-pointer'}`} />;
}

export interface StatTextInputProps {
  label: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  footer?: React.ReactNode;
  action?: React.ReactNode;
  ariaLabel?: string;
}

/** Text variant of StatCard with the large console typography. */
export function StatTextInput({ label, value, onChange, placeholder, footer, action, ariaLabel }: StatTextInputProps) {
  const id = React.useId();
  return (
    <StatCard label={label} htmlFor={id} footer={footer} action={action}>
      <input id={id} aria-label={ariaLabel} value={value} placeholder={placeholder}
        onChange={event => onChange(event.target.value)}
        className="w-full bg-transparent text-xl sm:text-2xl font-bold font-mono text-white placeholder-neutral-600 focus:outline-none truncate" />
    </StatCard>
  );
}

export interface ModeToggleOption<T extends string> {
  value: T;
  label: string;
  title?: string;
  ariaLabel?: string;
  dividerBefore?: boolean;
}

export interface ModeToggleProps<T extends string> {
  options: ModeToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

/** Compact segmented switch (for example % / ₽) used in StatCard headers. */
export function ModeToggle<T extends string>({ options, value, onChange, ariaLabel }: ModeToggleProps<T>) {
  const reducedMotion = useReducedMotion();
  return (
    <div role="group" aria-label={ariaLabel}
      className="inline-flex max-w-full flex-wrap items-center bg-white/[0.04] border border-white/10 rounded-lg p-0.5 text-[10px] font-mono">
      {options.map(option => (
        <React.Fragment key={option.value}>
          {option.dividerBefore && <span aria-hidden="true" className="mx-1 h-3 border-l border-white/15" />}
          <motion.button type="button" aria-pressed={option.value === value} aria-label={option.ariaLabel} title={option.title}
            onClick={() => onChange(option.value)}
            whileHover={{ opacity: 0.75 }} transition={{ duration: reducedMotion ? 0 : 0.16 }}
            className={`grid items-center whitespace-nowrap px-2 py-1 rounded cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/40 ${
              option.value === value ? 'bg-white/15 text-white font-bold shadow-sm' : 'text-neutral-500'
            }`}>
            <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-bold">{option.label}</span>
            <span className="col-start-1 row-start-1">{option.label}</span>
          </motion.button>
        </React.Fragment>
      ))}
    </div>
  );
}
