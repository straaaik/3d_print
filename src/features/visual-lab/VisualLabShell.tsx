'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { usePageTransition } from '../../shared/ui/page-transition/PageTransitionProvider';

export const LabLink = motion.create(Link);

export function VisualLabShell({ title, children, experiment = false }: {
  title: string; children: React.ReactNode; experiment?: boolean;
}) {
  const { settleFallback } = usePageTransition();
  useEffect(() => { settleFallback(); }, [settleFallback]);
  return <div className="min-h-screen bg-dot-grid px-3 py-5 sm:px-6 text-white">
    <main className="mx-auto max-w-[1200px] overflow-hidden rounded-2xl border border-white/15 bg-neutral-950/90 shadow-[0_20px_80px_-15px_rgba(0,0,0,0.9)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-neutral-900/60 px-4 sm:px-5 py-3 font-mono text-xs">
        <h1 className="min-w-0 text-neutral-300"><span className="font-bold text-white">KUMO CRM</span><span className="mx-2 text-neutral-600">{'//'}</span>{title}</h1>
        <LabLink href={experiment ? '/visual-lab' : '/calculator'} whileHover={{ opacity: 0.7 }} className="flex items-center gap-2 text-neutral-400 focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/50">
          <ArrowLeft className="h-3 w-3" />{experiment ? 'Все эксперименты' : 'Калькулятор'}
        </LabLink>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
      <div className="border-t border-white/10 px-5 py-3 font-mono text-[10px] text-neutral-500">Визуальная лаборатория · Демонстрационные данные · Только локальная разработка</div>
    </main>
  </div>;
}
