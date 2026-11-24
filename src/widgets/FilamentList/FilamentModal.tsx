'use client';

import React, { useId, useRef, useState } from 'react';
import { AlertCircle, Layers, Package, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { CockpitDropdown } from '../../shared/ui/CockpitDropdown';
import { CockpitModal } from '../../shared/ui/CockpitModal';
import { NumberInput } from '../../shared/ui/NumberInput';
import { StatCard, StatCardAction } from '../../shared/ui/StatCard';
import { IsometricSpoolPicker } from '../../shared/ui/color-picker/IsometricSpoolPicker';
import { detectMaterialDifficulty } from '../../shared/lib/materialDifficulty';
import { isValidHex, normalizeHex } from '../../shared/lib/colorUtils';
import type { FilamentManufacturer, FilamentVariant, MaterialType } from '../../shared/types/foundation';

export const PRESET_MANUFACTURERS = ['Bambu Lab', 'FDplast', 'Bestfilament', 'REC', 'eSUN', 'Creality', 'Anycubic', 'Polymaker', 'Sunlu', 'Kingroon', 'Filamentarno!', 'SynTech'];
export const PRESET_MATERIAL_TYPES = ['PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'Nylon', 'PC', 'HIPS', 'SBS', 'PETG-CF', 'PLA-CF'];

export interface FilamentModalSaveParams {
  variantId?: string;
  name: string;
  color: string;
  manufacturerName: string;
  materialTypeName: string;
  initialWeightG?: number | null;
  initialPrice?: number | null;
}

export interface FilamentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialVariant?: FilamentVariant | null;
  initialMaker?: FilamentManufacturer | null;
  initialType?: MaterialType | null;
  manufacturers: FilamentManufacturer[];
  materialTypes: MaterialType[];
  currency?: string;
  onSave: (params: FilamentModalSaveParams) => Promise<void>;
}

export function FilamentModal(props: FilamentModalProps) {
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const isEditing = Boolean(props.initialVariant);
  return (
    <CockpitModal isOpen={props.isOpen} onClose={() => { if (!busy) props.onClose(); }}
      title={isEditing ? 'Редактирование филамента' : 'Новый филамент'} subtitle="Параметры и склад катушки" maxWidth="3xl"
      footer={<>
        <span className="text-[10px] text-neutral-500">{isEditing ? 'Остаток меняется через закупки и выпуск.' : 'Начальная закупка необязательна.'}</span>
        <CockpitButton type="submit" form={formId} disabled={busy}>
          {busy ? 'Сохранение…' : isEditing ? 'Сохранить изменения' : 'Создать филамент'}
        </CockpitButton>
      </>}>
      {props.isOpen && <FilamentModalForm key={props.initialVariant?.id ?? 'new'} {...props} formId={formId} onBusyChange={setBusy} />}
    </CockpitModal>
  );
}

function FilamentModalForm({ initialVariant, initialMaker, initialType, manufacturers, materialTypes,
  currency = '₽', onSave, onClose, formId, onBusyChange,
}: FilamentModalProps & { formId: string; onBusyChange: (value: boolean) => void }) {
  const isEditing = Boolean(initialVariant);
  const [manufacturerName, setManufacturerName] = useState(initialMaker?.name ?? PRESET_MANUFACTURERS[0]);
  const [materialTypeName, setMaterialTypeName] = useState(initialType?.name ?? PRESET_MATERIAL_TYPES[0]);
  const [name, setName] = useState(initialVariant?.name ?? '');
  const [color, setColor] = useState(initialVariant?.color || '#0CB4E0');
  const [weightG, setWeightG] = useState<number | null>(1000);
  const [totalPrice, setTotalPrice] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const busy = useRef(false);
  const nameId = useId();
  const difficulty = detectMaterialDifficulty(materialTypeName);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    if (!manufacturerName.trim() || !materialTypeName.trim()) { setFormError('Укажите производителя и тип материала.'); return; }
    if (!isEditing && weightG !== null && (!Number.isFinite(weightG) || weightG <= 0)) { setFormError('Вес катушки должен быть больше нуля.'); return; }
    if (!isEditing && totalPrice !== null && (!Number.isFinite(totalPrice) || totalPrice < 0)) { setFormError('Стоимость катушки не может быть отрицательной.'); return; }
    busy.current = true;
    onBusyChange(true);
    setFormError(null);
    try {
      await onSave({ variantId: initialVariant?.id,
        name: name.trim() || `${manufacturerName.trim()} ${materialTypeName.trim()}`,
        color: isValidHex(color) ? normalizeHex(color) : '#0CB4E0',
        manufacturerName: manufacturerName.trim(), materialTypeName: materialTypeName.trim(),
        initialWeightG: isEditing ? undefined : weightG, initialPrice: isEditing ? undefined : totalPrice });
      onClose();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Не удалось сохранить филамент.');
    } finally { busy.current = false; onBusyChange(false); }
  };

  return <form id={formId} onSubmit={handleSubmit} className="space-y-4">
    {formError && <div role="alert" className="flex items-center gap-2 rounded-lg border border-white/15 bg-rose-950/20 p-2.5 text-xs text-rose-300">
      <AlertCircle className="h-4 w-4 shrink-0" />{formError}
    </div>}
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
      <div className="min-w-0 space-y-3">
        <StatCard label="Наименование катушки / цвета" htmlFor={nameId}>
          <input id={nameId} value={name} onChange={event => setName(event.target.value)} placeholder={`${manufacturerName} ${materialTypeName}`} autoFocus
            className="w-full min-w-0 bg-transparent font-sans text-xl font-semibold text-white outline-none placeholder:text-base placeholder:font-normal placeholder:text-neutral-600" />
        </StatCard>
        <DirectoryField label="Производитель" customLabel="Свой бренд" value={manufacturerName} onChange={setManufacturerName} names={[...manufacturers.map(item => item.name), ...PRESET_MANUFACTURERS]} icon={Package} />
        <DirectoryField label="Тип материала" customLabel="Свой тип" value={materialTypeName} onChange={setMaterialTypeName} names={[...materialTypes.map(item => item.name), ...PRESET_MATERIAL_TYPES]} icon={Layers} />
        {difficulty && <p className="text-[10px] text-neutral-500">Сложность материала: <span className="text-neutral-300">{difficulty.shortLabel}</span></p>}
        {!isEditing && <div className="space-y-3 pt-2">
          <h3 className="border-b border-white/10 pb-2 font-mono text-xs uppercase tracking-wider text-neutral-400">Начальная закупка</h3>
          <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            <NumberInput variant="stat" label="Вес катушки, г" unit="г" value={weightG} onChange={setWeightG} min={0.001} allowEmpty />
            <NumberInput variant="stat" label={`Стоимость, ${currency}`} unit={currency} value={totalPrice} onChange={setTotalPrice} min={0} allowEmpty />
          </div>
          <p className="text-[10px] text-neutral-500">Без стоимости катушка создаётся без начального остатка.</p>
          {weightG !== null && weightG > 0 && totalPrice !== null && totalPrice >= 0 && <StatCard label="Цена за грамм">
            <div className="break-words text-xl font-bold tabular-nums text-white sm:text-2xl">{(totalPrice / weightG).toLocaleString('ru-RU', { maximumFractionDigits: 5 })} {currency}/г</div>
          </StatCard>}
        </div>}
      </div>
      <div className="min-w-0 space-y-3">
        <h3 className="border-b border-white/10 pb-2 font-mono text-xs uppercase tracking-wider text-neutral-400">Цвет филамента</h3>
        <IsometricSpoolPicker value={color} onChange={setColor} inline className="!bg-white/[0.03] !shadow-none" />
      </div>
    </div>
  </form>;
}

function DirectoryField({ label, customLabel, value, onChange, names, icon }: {
  label: string; customLabel: string; value: string; onChange: (value: string) => void;
  names: string[]; icon: React.ComponentType<{ className?: string }>;
}) {
  const [custom, setCustom] = useState(false);
  const inputId = useId();
  const reducedMotion = useReducedMotion();
  const unique = new Map<string, string>();
  for (const name of [...names, value]) if (name.trim()) unique.set(name.trim().toLocaleLowerCase('ru-RU'), name.trim());
  return <StatCard label={label}
    action={<StatCardAction onClick={() => setCustom(current => !current)} active={custom}><Plus className="h-2.5 w-2.5" />{customLabel}</StatCardAction>}>
    <CockpitDropdown variant="card" ariaLabel={label} value={value} onChange={onChange} icon={icon} options={[...unique.values()].map(name => ({ value: name, label: name }))} searchable hideStatusDot usePortal portalZIndex={10020} />
    <AnimatePresence initial={false}>
      {custom && <motion.div key="custom" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.18 }} className="mt-2 space-y-1.5 border-t border-white/5 pt-2">
        <label htmlFor={inputId} className="text-[10px] text-neutral-500">{customLabel}: название</label>
        <input id={inputId} value={value} onChange={event => onChange(event.target.value)} autoFocus className="h-9 w-full rounded-lg border border-white/15 bg-neutral-950/80 px-3 text-xs text-white outline-none focus:border-white/30" />
      </motion.div>}
    </AnimatePresence>
  </StatCard>;
}
