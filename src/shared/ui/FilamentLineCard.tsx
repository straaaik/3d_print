'use client';

import type { CSSProperties, ReactNode } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Check } from 'lucide-react';
import { StatCard } from './StatCard';
import { GraphiteSpoolPreview } from './GraphiteSpoolPreview';
import styles from './FilamentLineCard.module.css';

export interface FilamentCardMaterial {
  id: string;
  name: string;
  material: string;
  color: string;
  colorName?: string;
  stock: number;
}

export interface FilamentCardLine {
  id: string;
  name: string;
  stock: number;
  materials: FilamentCardMaterial[];
}

const grams = (value: number) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} г`;

export function FilamentLineCard({ line, selected = false, onSelect, onFilamentSelect, renderSpool }: {
  line: FilamentCardLine;
  selected?: boolean;
  onSelect: () => void;
  onFilamentSelect: (id: string) => void;
  renderSpool?: (color: string, className: string) => ReactNode;
}) {
  return <article aria-label={`Линейка ${line.name}`} data-card-variant="calculator" className={styles.card}>
    <StatCard label="Линейка" className={`h-full ${selected ? '!bg-white/5 !border-white/25' : ''}`}
      action={<span className={styles.count}>{selected && <Check size={12} aria-hidden="true" />}Филаментов: {line.materials.length}</span>}
      footer={<div className={styles.footer}><span>Все филаменты<ArrowUpRight size={12} aria-hidden="true" /></span><span>{grams(line.stock)}</span></div>}>
      <button type="button" aria-label={`Открыть линейку: ${line.name}`} aria-haspopup="dialog" aria-expanded={selected} onClick={onSelect} className={styles.openButton} />
      <div className={styles.heading}><h3>{line.name}</h3><p>{[...new Set(line.materials.map(item => item.material))].filter(Boolean).join(' · ')}</p></div>
      <div className={styles.rail}>
        <ul tabIndex={0} aria-label={`Филаменты в карточке: ${line.name}`} className={styles.materials}>
          {line.materials.map(material => <li key={material.id}>
            <motion.button type="button" aria-label={`Информация: ${material.name}, ${material.colorName ?? material.color}${material.material ? `, ${material.material}` : ''}`} aria-haspopup="dialog" onClick={() => onFilamentSelect(material.id)}
              className={styles.materialButton} style={{ '--filament-color': material.color } as CSSProperties}
              whileHover={{ backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.22)' }} transition={{ duration: 0.16 }}>
              {renderSpool ? renderSpool(material.color, styles.model) : <GraphiteSpoolPreview color={material.color} className={styles.model} />}
              <span className={styles.materialName} title={material.name}>{material.name}</span>
              <span className={styles.materialType} title={material.material ? `Тип материала: ${material.material}` : 'Тип материала не указан'}>{material.material || '—'}</span>
              <span className={styles.materialStock}><span className={styles.colorDot} />{grams(material.stock)}</span>
            </motion.button>
          </li>)}
        </ul>
        {line.materials.length > 4 && <span className={styles.railHint}>Листайте катушки · {line.materials.length}</span>}
      </div>
    </StatCard>
  </article>;
}
