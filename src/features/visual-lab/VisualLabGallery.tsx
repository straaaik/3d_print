'use client';

import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { visualExperiments } from './experiments';
import { LabLink, VisualLabShell } from './VisualLabShell';

export function VisualLabGallery() {
  return <VisualLabShell title="Визуальная лаборатория">
    <p className="mb-5 max-w-2xl text-sm leading-relaxed text-neutral-400">Общий каталог тестовых вариантов интерфейса. Каждый эксперимент открывается на отдельной странице — здесь будут появляться следующие визуальные доработки.</p>
    <div className="grid gap-3 md:grid-cols-3">
      {visualExperiments.map(experiment => <LabLink key={experiment.id} href={experiment.href}
        whileHover={{ backgroundColor: 'rgba(255,255,255,0.05)' }} transition={{ duration: 0.2 }}
        className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/50">
        <div className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-wider text-neutral-500"><span>{experiment.category}</span><ArrowUpRight className="h-4 w-4" /></div>
        <h2 className="mt-4 text-lg font-semibold text-white">{experiment.title}</h2>
        <p className="mt-2 text-xs leading-relaxed text-neutral-400">{experiment.description}</p>
        <span className="mt-5 block font-mono text-[11px] text-neutral-300">[ Открыть варианты ]</span>
      </LabLink>)}
    </div>
  </VisualLabShell>;
}
