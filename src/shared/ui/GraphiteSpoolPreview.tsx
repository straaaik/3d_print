'use client';

import Image from 'next/image';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { spoolPreviewKey } from '../lib/filament/spoolStyles';

const normalizeColor = (color: string) => /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(color) ? color.toLowerCase() : '#c8c9bd';
const PreviewContext = createContext<Record<string, string>>({});
type PreviewJob = { users: number; images: Promise<Record<string, string>> };
const jobs = new Map<string, PreviewJob>();

/** Render only the real inventory colours, sharing one disposable scene per palette. */
export function GraphiteSpoolPreviews({ colors, children }: { colors: readonly string[]; children: ReactNode }) {
  const palette = JSON.stringify([...new Set(colors.map(normalizeColor))].sort());
  const [state, setState] = useState<{ palette: string; images: Record<string, string> } | null>(null);
  useEffect(() => {
    const values: string[] = JSON.parse(palette);
    if (!values.length) return;
    let active = true;
    let job = jobs.get(palette);
    if (!job) {
      job = { users: 0, images: import('../lib/filament/renderFilamentSpools').then(module => module.renderFilamentSpools(values, ['graphite3d'])) };
      jobs.set(palette, job);
    }
    job.users++;
    const current = job;
    void current.images.then(images => { if (active) setState({ palette, images }); }, () => {});
    return () => {
      active = false;
      current.users--;
      void current.images.then(images => {
        if (current.users === 0 && jobs.get(palette) === current) {
          Object.values(images).forEach(url => URL.revokeObjectURL(url));
          jobs.delete(palette);
        }
      }, () => { if (current.users === 0 && jobs.get(palette) === current) jobs.delete(palette); });
    };
  }, [palette]);
  return <PreviewContext.Provider value={state?.palette === palette ? state.images : {}}>{children}</PreviewContext.Provider>;
}

export function GraphiteSpoolPreview({ color, className = '' }: { color: string; className?: string }) {
  const normalized = normalizeColor(color);
  const source = useContext(PreviewContext)[spoolPreviewKey('graphite3d', normalized)];
  return <div aria-hidden="true" data-spool-style="graphite3d" data-spool-preview={source ? 'rendered' : 'fallback'} className={className}>
    {source ? <Image src={source} alt="" width={512} height={512} unoptimized className="h-full w-full object-contain" />
      : <svg viewBox="0 0 140 112" width="100%" height="100%" fill="none">
        <ellipse cx="106" cy="55" rx="15" ry="40" fill="#44453f" />
        <path d="M38 19C58 8 91 11 106 24V86C87 100 59 99 38 88Z" fill={normalized} />
        <g stroke="#171714" strokeWidth="0.7" opacity="0.25">{Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${45 + i * 3.5} 21q-9 32 0 65`} />)}</g>
        <ellipse cx="38" cy="55" rx="21" ry="41" fill="#44453f" />
        <ellipse cx="38" cy="55" rx="15" ry="33" stroke="#8a8c81" strokeWidth="1" />
        <ellipse cx="38" cy="55" rx="7" ry="13" fill="#171714" />
      </svg>}
  </div>;
}
