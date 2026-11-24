'use client';

import { type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Check } from 'lucide-react';
import { FilamentLineCard as CalculatorLineCard } from '../../shared/ui/FilamentLineCard';
import { FilamentSpoolPreview } from './FilamentSpoolPreview';
import { type ShowcaseFilament, type ShowcaseLine } from './filamentShowcaseDemo';
import { type FilamentCardVariant } from './filamentCardVariants';
import styles from './FilamentLineCard.module.css';

type MaterialPresentation = 'tile' | 'spool' | 'row' | 'tag' | 'swatch' | 'gallery' | 'priced' | 'matrix' | 'capsule' | 'label' | 'sample' | 'track' | 'bin' | 'panorama';

export interface FilamentLineCardProps {
  line: ShowcaseLine;
  variant: FilamentCardVariant;
  selected: boolean;
  onSelect: () => void;
  onFilamentSelect: (filament: ShowcaseFilament) => void;
}

const stockLabel = (stock: number) => `${stock.toLocaleString('ru-RU')} г`;

function MaterialList({ line, presentation, onSelect }: {
  line: ShowcaseLine;
  presentation: MaterialPresentation;
  onSelect: (material: ShowcaseFilament) => void;
}) {
  return <div className={styles.materialRail} data-presentation={presentation}>
    <ul className={styles.materials} data-presentation={presentation} tabIndex={0} aria-label={`Филаменты в карточке: ${line.name}`}>
    {line.materials.map(material => <li key={material.id}>
      <motion.button type="button" aria-label={`Информация: ${material.name}, ${material.colorName}`} aria-haspopup="dialog"
        onClick={() => onSelect(material)} className={styles.materialButton} data-presentation={presentation}
        style={{ '--filament-color': material.color } as CSSProperties}
        whileHover={{ backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.22)' }} transition={{ duration: 0.16 }}>
        {presentation === 'swatch' && <span className={styles.swatchBand} aria-hidden="true" />}
        <FilamentSpoolPreview color={material.color} className={styles.model} />
        <span className={styles.materialName}>{material.name}</span>
        {presentation === 'row' && <span className={styles.materialType}>{material.material}</span>}
        {presentation === 'bin' && <span className={styles.binType}>{material.material}</span>}
        {presentation === 'label' && <span className={styles.colorName}>{material.colorName}</span>}
        <span className={styles.materialStock}><span className={styles.colorDot} aria-hidden="true" />{stockLabel(material.stock)}</span>
        {(presentation === 'priced' || presentation === 'label') && <span className={styles.materialPrice}>{material.pricePerGram.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽/г</span>}
      </motion.button>
    </li>)}
    </ul>
    {line.materials.length > 4 && <span className={styles.railHint}>{presentation === 'row' || presentation === 'priced' ? 'Прокрутите список' : 'Листайте катушки'} · {line.materials.length}</span>}
  </div>;
}

function LineTitle({ line, label = false }: { line: ShowcaseLine; label?: boolean }) {
  return <div className={styles.heading}>
    {label && <span className={styles.eyebrow}>Линейка</span>}
    <h3>{line.name}</h3>
    <p>{[...new Set(line.materials.map(material => material.material))].join(' · ')}</p>
  </div>;
}

function Count({ line, selected }: { line: ShowcaseLine; selected: boolean }) {
  return <span className={styles.count}>{selected && <Check size={12} aria-hidden="true" />}Филаментов: {line.materials.length}</span>;
}

function Footer({ line }: { line: ShowcaseLine }) {
  return <div className={styles.footer}>
    <span>Все филаменты<ArrowUpRight size={12} aria-hidden="true" /></span>
    <span>{stockLabel(line.stock)}</span>
  </div>;
}

function StockSummary({ line }: { line: ShowcaseLine }) {
  return <div className={styles.stockSummary}><span>Остаток линейки</span><strong>{stockLabel(line.stock)}</strong></div>;
}

function TypeSummary({ line }: { line: ShowcaseLine }) {
  const types = [...new Set(line.materials.map(material => material.material))];
  return <div className={styles.typeSummary}>{types.map(type => <span key={type}>{type}<b>{line.materials.filter(material => material.material === type).length}</b></span>)}</div>;
}

function Metrics({ line }: { line: ShowcaseLine }) {
  return <div className={styles.metrics}><div><span>Филаментов</span><strong>{line.materials.length}</strong></div><StockSummary line={line} /></div>;
}

export function FilamentLineCard({ line, variant, selected, onSelect, onFilamentSelect }: FilamentLineCardProps) {
  const openButton = <button type="button" aria-label={`Открыть линейку: ${line.name}`} aria-expanded={selected}
    aria-haspopup="dialog" onClick={onSelect} className={styles.openButton} />;
  const count = <Count line={line} selected={selected} />;
  const title = <LineTitle line={line} />;
  const footer = <Footer line={line} />;
  const materials = (presentation: MaterialPresentation) => <MaterialList line={line} presentation={presentation} onSelect={onFilamentSelect} />;

  // A stretched whole-card button and sibling filament buttons keep both actions independent.
  if (variant === 'calculator') {
    return <CalculatorLineCard line={{ ...line, id: line.name }} selected={selected} onSelect={onSelect}
      onFilamentSelect={id => { const material = line.materials.find(item => item.id === id); if (material) onFilamentSelect(material); }}
      renderSpool={(color, className) => <FilamentSpoolPreview color={color} className={className} />} />;
  }

  let content;
  switch (variant) {
    case 'split':
      content = <><div className={styles.splitBody}><div className={styles.brandPanel}><LineTitle line={line} label />{count}</div>
        <div className={styles.materialPanel}>{materials('tile')}</div></div>{footer}</>;
      break;
    case 'shelf':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('spool')}{footer}</>;
      break;
    case 'ledger':
      content = <><div className={styles.topbar}>{title}{count}</div>
        <div className={styles.columnLabels}><span>Материал</span><span>Тип / Остаток</span></div>{materials('row')}{footer}</>;
      break;
    case 'editorial':
      content = <><div className={styles.editorialBody}><LineTitle line={line} label /><StockSummary line={line} /></div>
        {materials('tag')}{footer}</>;
      break;
    case 'blueprint':
      content = <><div className={styles.topbar}><span className={styles.eyebrow}>Материалы / Линейка</span>{count}</div>
        <div className={styles.blueprintBody}>{title}{materials('spool')}</div>{footer}</>;
      break;
    case 'swatches':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('swatch')}{footer}</>;
      break;
    case 'passport':
      content = <><div className={styles.topbar}>{title}{count}</div><div className={styles.passportBody}>
        <StockSummary line={line} />{materials('row')}</div>{footer}</>;
      break;
    case 'gallery':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('gallery')}{footer}</>;
      break;
    case 'compact':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('tag')}{footer}</>;
      break;
    case 'ribbon':
      content = <><div className={styles.ribbonBody}><div>{title}{count}</div>{materials('tile')}</div>{footer}</>;
      break;
    case 'collection':
      content = <><div className={styles.collectionBody}><div className={styles.collectionBrand}><LineTitle line={line} label />{count}</div>{materials('gallery')}</div>{footer}</>;
      break;
    case 'index':
      content = <><div className={styles.indexHeading}><span className={styles.bigCount}>{line.materials.length}</span>{title}</div>{materials('matrix')}{footer}</>;
      break;
    case 'statement':
      content = <><div className={styles.topbar}>{title}{count}</div><div className={styles.columnLabels}><span>Филамент</span><span>Вес / ₽ за грамм</span></div>{materials('priced')}{footer}</>;
      break;
    case 'matrix':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('matrix')}{footer}</>;
      break;
    case 'capsules':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('capsule')}{footer}</>;
      break;
    case 'labels':
      content = <><div className={styles.labelHeading}>{title}<StockSummary line={line} /></div>{materials('label')}{footer}</>;
      break;
    case 'frame':
      content = <><div className={styles.frameTitle}>{title}{count}</div><div className={styles.innerFrame}>{materials('spool')}</div>{footer}</>;
      break;
    case 'band':
      content = <><div className={styles.paperBand}>{title}{count}</div>{materials('tile')}{footer}</>;
      break;
    case 'samples':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('sample')}{footer}</>;
      break;
    case 'dashboard':
      content = <><div className={styles.topbar}>{title}</div><Metrics line={line} />{materials('matrix')}{footer}</>;
      break;
    case 'track':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('track')}{footer}</>;
      break;
    case 'bins':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('bin')}{footer}</>;
      break;
    case 'duplex':
      content = <><div className={styles.topbar}>{title}{count}</div><div className={styles.duplexBody}><TypeSummary line={line} />{materials('row')}</div>{footer}</>;
      break;
    case 'inline':
      content = <><div className={styles.inlineBody}><div>{title}{count}</div>{materials('tag')}</div>{footer}</>;
      break;
    case 'outline':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('tag')}{footer}</>;
      break;
    case 'panorama':
      content = <>{materials('panorama')}<div className={styles.panoramaTitle}>{title}{count}</div>{footer}</>;
      break;
    case 'paper':
      content = <><div className={styles.topbar}>{title}{count}</div>{materials('tile')}{footer}</>;
      break;
    case 'grouped':
      content = <><div className={styles.topbar}>{title}{count}</div><div className={styles.groupedMaterials}>
        {[...new Set(line.materials.map(material => material.material))].map(type => <div key={type} className={styles.materialGroup}><span>{type}</span>
          <MaterialList line={{ ...line, materials: line.materials.filter(material => material.material === type) }} presentation="tag" onSelect={onFilamentSelect} />
        </div>)}
      </div>{footer}</>;
      break;
    case 'cover':
      content = <><div className={styles.coverBody}><div><LineTitle line={line} label />{count}</div>
        <MaterialList line={{ ...line, materials: line.materials.slice(0, 1) }} presentation="gallery" onSelect={onFilamentSelect} />
      </div><MaterialList line={{ ...line, materials: line.materials.slice(1) }} presentation="tag" onSelect={onFilamentSelect} />{footer}</>;
      break;
  }

  return <article aria-label={`Линейка ${line.name}`} data-card-variant={variant} className={styles.card}>
    <motion.div className={styles.surface} data-variant={variant} data-selected={selected || undefined}
      whileHover={{ borderColor: 'rgba(255,255,255,0.22)' }} transition={{ duration: 0.18 }}>
      {openButton}{content}
    </motion.div>
  </article>;
}
