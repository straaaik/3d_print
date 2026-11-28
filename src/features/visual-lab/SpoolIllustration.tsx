'use client';

import { useId, type ReactNode } from 'react';
import { type FilamentSpoolStyle } from './filamentSpoolStyles';

const pixels = [
  '    BBBBBBBBB     ', '  BBDDDDDDDDBBB   ', ' BBDCCCCCBBBBDDB  ', ' BDDCCCCCBBDDDDBB ',
  'BDDDCCCCBBDDDDDBB ', 'BDDCCCCCBBDDBBDDB ', 'BDDCCCCCBBDDDBDDB ', 'BDDCCCCCBBDDDBDDB ',
  'BDDCCCCCBBDDBBDDB ', 'BDDDCCCCBBDDDDDBB ', ' BDDCCCCCBBDDDDBB ', ' BBDCCCCCBBBBDDB  ',
  '  BBDDDDDDDDBBB   ', '    BBBBBBBBB     ',
];
const pixelPaths = ['B', 'C', 'D'].map(symbol => pixels.flatMap((row, y) => [...row].flatMap((cell, x) => cell === symbol ? [`M${20 + x * 5} ${20 + y * 5}h5v5h-5z`] : [])).join(''));

export function SpoolIllustration({ color, style }: { color: string; style: FilamentSpoolStyle }) {
  const id = `spool-${useId().replaceAll(':', '')}`;
  const bone = 'var(--spool-foreground, var(--cockpit-accent-color))';
  const ink = 'var(--spool-ink, #171714)';
  const frame = `url(#${id}-frame)`;
  const dots = `url(#${id}-dots)`;
  const hatch = `url(#${id}-hatch)`;
  const sideBody = <path d="M38 19C58 8 91 11 106 24V86C87 100 59 99 38 88Z" fill={color} />;
  const windings = <g stroke={ink} strokeWidth="0.7" opacity="0.25">{Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${45 + i * 3.5} 21q-9 32 0 65`} />)}</g>;
  const side = (face: string, outlined = false) => <>
    <ellipse cx="106" cy="55" rx="15" ry="40" fill={face} stroke={outlined ? ink : 'none'} strokeWidth="3" />
    {sideBody}{windings}
    <ellipse cx="38" cy="55" rx="21" ry="41" fill={face} stroke={outlined ? ink : 'none'} strokeWidth="3" />
    <ellipse cx="38" cy="55" rx="7" ry="13" fill={ink} />
    <ellipse cx="38" cy="55" rx="15" ry="33" fill="none" stroke={ink} strokeWidth="1" opacity="0.35" />
  </>;
  let drawing: ReactNode;

  switch (style) {
    case 'classic': drawing = side(bone); break;
    case 'isometric': drawing = <g stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
      <path d="M40 15 108 32 105 92 36 78Z" fill={color} /><ellipse cx="107" cy="61" rx="16" ry="33" fill={bone} transform="rotate(10 107 61)" />
      <ellipse cx="38" cy="47" rx="24" ry="35" fill={bone} transform="rotate(10 38 47)" /><ellipse cx="38" cy="47" rx="8" ry="12" fill={ink} transform="rotate(10 38 47)" />
      <path d="m57 25 45 12m-46-4 45 12m-46-4 45 12m-46-4 45 12m-46-4 45 12m-46-4 45 12" opacity="0.25" />
    </g>; break;
    case 'outline': drawing = <g fill="none" stroke={bone} strokeWidth="1.2">
      <path d="M38 15h68M38 95h68" /><ellipse cx="106" cy="55" rx="18" ry="40" /><path d="M38 24h65v62H38" fill={color} opacity="0.25" />
      <ellipse cx="38" cy="55" rx="22" ry="40" /><ellipse cx="38" cy="55" rx="16" ry="32" /><ellipse cx="38" cy="55" rx="7" ry="12" />
      {[45, 55, 65, 75, 85, 95].map(x => <path key={x} d={`M${x} 24q-10 31 0 62`} stroke={color} />)}
    </g>; break;
    case 'monoline': drawing = <g fill="none" strokeLinecap="round" strokeWidth="3">
      <circle cx="65" cy="53" r="34" stroke={bone} /><circle cx="65" cy="53" r="24" stroke={color} /><circle cx="65" cy="53" r="9" stroke={bone} />
      <path d="M65 19h29q25 0 25 34T94 87H65m26-56q15 22 0 44" stroke={bone} /><path d="M33 64q-17 31 9 30h23" stroke={color} />
    </g>; break;
    case 'pixel': drawing = <g shapeRendering="crispEdges">{pixelPaths.map((d, index) => <path key={index} d={d} fill={[bone, color, ink][index]} />)}</g>; break;
    case 'technical': drawing = <g fill="none" stroke={bone} strokeWidth="1">
      <circle cx="51" cy="51" r="29" /><circle cx="51" cy="51" r="21" stroke={color} strokeWidth="5" /><circle cx="51" cy="51" r="8" />
      <path d="M12 51h79M51 12v79" strokeDasharray="3 3" opacity="0.5" /><rect x="103" y="22" width="19" height="58" /><path d="M107 26v50m4-50v50m4-50v50m4-50v50" stroke={color} />
      <path d="M18 90v8m66-8v8M18 94h66m16-6v10m25-10v10m-25-4h25" opacity="0.6" />
    </g>; break;
    case 'layers': drawing = <g stroke={ink} strokeWidth="1">
      {[82, 73, 64, 55, 46, 37].map((y, i) => <ellipse key={y} cx="70" cy={y} rx="42" ry="14" fill={color} opacity={0.45 + i * 0.1} />)}
      <ellipse cx="70" cy="37" rx="42" ry="14" fill={color} /><ellipse cx="70" cy="37" rx="12" ry="4" fill={ink} />
      <path d="M112 70q21 14 5 27" fill="none" stroke={color} strokeWidth="2" />
    </g>; break;
    case 'cardboard': drawing = <>{side('#b19671')}<ellipse cx="38" cy="55" rx="18" ry="36" fill={hatch} opacity="0.4" /><ellipse cx="38" cy="55" rx="7" ry="13" fill={ink} /></>; break;
    case 'cassette': drawing = <>
      <rect x="25" y="19" width="91" height="74" rx="9" fill={ink} stroke={bone} strokeWidth="3" /><path d="M46 19v-7h49v7" fill="none" stroke={bone} strokeWidth="3" />
      <circle cx="70" cy="56" r="26" fill={color} /><circle cx="70" cy="56" r="17" fill="none" stroke={ink} strokeWidth="1" opacity="0.4" /><circle cx="70" cy="56" r="8" fill={ink} />
      <path d="M31 27h14m51 0h14M31 85h14m51 0h14" stroke={bone} strokeWidth="2" />
    </>; break;
    case 'silhouette': drawing = <>
      <path d="M37 18h66q20 0 20 37t-20 37H37Z" fill={color} /><ellipse cx="37" cy="55" rx="22" ry="39" fill={color} stroke={ink} strokeWidth="4" /><ellipse cx="37" cy="55" rx="8" ry="15" fill={ink} /><path d="M104 21q-21 34 0 68" fill="none" stroke={ink} strokeWidth="2" opacity="0.3" />
    </>; break;
    case 'halftone': drawing = <>{side(bone, true)}<path d="M54 25h47v61H54Z" fill={dots} /><ellipse cx="36" cy="56" rx="18" ry="35" fill={dots} opacity="0.5" /><ellipse cx="38" cy="55" rx="7" ry="13" fill={ink} /></>; break;
    case 'exploded': drawing = <g stroke={bone} strokeWidth="1.2">
      <path d="M15 55h112" strokeDasharray="3 4" opacity="0.5" /><ellipse cx="24" cy="55" rx="10" ry="34" fill={ink} /><ellipse cx="24" cy="55" rx="3" ry="8" fill={bone} />
      <path d="M57 29h24q12 26 0 52H57q-12-26 0-52Z" fill={color} stroke={color} /><ellipse cx="57" cy="55" rx="10" ry="26" fill={color} /><ellipse cx="57" cy="55" rx="3" ry="8" fill={ink} stroke="none" />
      <ellipse cx="116" cy="55" rx="10" ry="34" fill={ink} /><ellipse cx="116" cy="55" rx="3" ry="8" fill={bone} />
    </g>; break;
    case 'enamel': drawing = <>{side(frame, true)}<path d="M32 24q-13 27-4 47" fill="none" stroke="#fff9ec" strokeWidth="3" strokeLinecap="round" opacity="0.65" /><path d="M64 19q-10 35 0 70" stroke="#fff9ec" strokeWidth="6" opacity="0.15" fill="none" /></>; break;
    case 'paper': drawing = <>
      <path d="m45 14 68 9 13 23v35l-14 17-67-8Z" fill="#8b8576" /><path d="m45 20 61 8 12 18v31l-13 13-60-7Z" fill={color} />
      <path d="m28 17 23 4 16 24-3 32-18 18-24-4L10 67l3-31Z" fill={bone} /><path d="m30 26 15 3 12 18-3 25-12 14-15-4-9-18 2-22Z" fill="none" stroke="#8b8576" /><path d="m32 42 9 2 5 12-3 12-9 2-5-13Z" fill={ink} />
    </>; break;
    case 'engraving': drawing = <g stroke={bone} strokeWidth="1" fill="none">
      <ellipse cx="39" cy="55" rx="23" ry="40" /><ellipse cx="39" cy="55" rx="17" ry="32" fill={hatch} /><ellipse cx="39" cy="55" rx="7" ry="13" fill={ink} />
      <path d="M40 15h64q20 40 0 80H40" />{[50, 57, 64, 71, 78, 85, 92, 99].map(x => <path key={x} d={`M${x} 23q-12 32 0 64`} stroke={color} />)}
    </g>; break;
    case 'symbol': drawing = <g fill="none" strokeWidth="5">
      <ellipse cx="50" cy="56" rx="22" ry="33" stroke={bone} /><ellipse cx="91" cy="56" rx="22" ry="33" stroke={bone} /><path d="M50 23h41M50 89h41" stroke={bone} /><path d="M63 32q-14 24 0 48m13-48q-14 24 0 48" stroke={color} /><ellipse cx="50" cy="56" rx="6" ry="10" stroke={bone} />
    </g>; break;
    case 'coil': drawing = <g fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round">
      {[17, 22, 27, 32, 37].map(r => <circle key={r} cx="62" cy="53" r={r} />)}<path d="M99 53q25-3 24 19t-20 25" strokeWidth="3" /><path d="m30 33 65 40M29 72l65-39" stroke={bone} strokeWidth="1.5" opacity="0.45" />
    </g>; break;
    default: drawing = side(style === 'graphite3d' ? '#44453f' : style === 'kraft3d' ? '#ad9069' : bone);
  }

  return <svg viewBox="0 0 140 112" width="100%" height="100%" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-frame`} x1="15" y1="20" x2="100" y2="95" gradientUnits="userSpaceOnUse"><stop stopColor={bone} /><stop offset="1" stopColor="#777366" /></linearGradient>
      <pattern id={`${id}-dots`} width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.8" fill={ink} /></pattern>
      <pattern id={`${id}-hatch`} width="5" height="5" patternUnits="userSpaceOnUse"><path d="m0 5 5-5" stroke={ink} strokeWidth="0.8" /></pattern>
    </defs>
    {drawing}
  </svg>;
}
