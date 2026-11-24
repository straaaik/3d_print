'use client';

import Image from 'next/image';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { showcaseFilaments } from './filamentShowcaseDemo';
import { filamentSpoolStyles, spoolPreviewKey, type FilamentSpoolStyle } from './filamentSpoolStyles';
import { SpoolIllustration } from './SpoolIllustration';

interface SpoolPreviews {
  images: Record<string, string>;
  failed: boolean;
}

const PreviewContext = createContext<SpoolPreviews & { style: FilamentSpoolStyle }>({ images: {}, failed: false, style: 'ivory3d' });
let previews: Promise<Record<string, string>> | undefined;
let previewUsers = 0;

export function FilamentSpoolPreviews({ children, style = 'ivory3d' }: { children: ReactNode; style?: FilamentSpoolStyle }) {
  const [state, setState] = useState<SpoolPreviews>({ images: {}, failed: false });
  useEffect(() => {
    let active = true;
    previewUsers++;
    // A single shared job also survives StrictMode's setup/cleanup cycle.
    previews ??= import('./renderFilamentSpools').then(module =>
      module.renderFilamentSpools(showcaseFilaments.map(material => material.color))
    );
    void previews.then(
      images => { if (active) setState({ images, failed: false }); },
      () => {
        previews = undefined;
        if (active) setState({ images: {}, failed: true });
      },
    );
    return () => {
      active = false;
      previewUsers--;
      const job = previews;
      if (job) void job.then(images => {
        if (previewUsers === 0 && previews === job) {
          Object.values(images).forEach(url => URL.revokeObjectURL(url));
          previews = undefined;
        }
      }).catch(() => {});
    };
  }, []);
  return <PreviewContext.Provider value={{ ...state, style }}>{children}</PreviewContext.Provider>;
}

export function FilamentSpoolPreview({ color, className = '', style: override }: { color: string; className?: string; style?: FilamentSpoolStyle }) {
  const { images, failed, style: inherited } = useContext(PreviewContext);
  const style = override ?? inherited;
  const physical = filamentSpoolStyles.find(item => item.id === style)?.kind === '3d';
  const source = physical ? images[spoolPreviewKey(style, color)] ?? (failed && style === 'ivory3d' && color === '#c8c9bd' ? '/images/visual-lab/filament-spool-fallback.png' : undefined) : undefined;
  return <div aria-hidden="true" data-spool-style={style} data-spool-preview={!physical ? 'vector' : source && !failed ? 'rendered' : failed ? 'fallback' : 'pending'} className={className}>
    {source ? <Image src={source} alt="" width={512} height={512} unoptimized className="h-full w-full object-contain" />
      : (!physical || failed) && <SpoolIllustration color={color} style={style} />}
  </div>;
}
