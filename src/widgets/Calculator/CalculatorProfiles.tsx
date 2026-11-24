'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { SlidersHorizontal, Trash2 } from 'lucide-react';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { CockpitModal } from '../../shared/ui/CockpitModal';
import { usePersistentState } from '../../shared/lib/usePersistentState';
import { getScopedStorageKey } from '../../shared/lib/storageScope';
import { CALCULATOR_PROFILES, profileValues, validCalculatorProfiles, type CalculatorProfile } from '../../shared/lib/calculatorWorkspace';
import type { CalculatorFormDraft } from '../../shared/lib/calculationDraft';
import { COST_ACCOUNTING_OPTIONS, resolveLaborAccountingMode } from '../../shared/lib/costAccounting';

export function CalculatorProfiles({ form, onApply, disabled }: {
  form: CalculatorFormDraft; onApply: (profile: CalculatorProfile) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [stored, setStored, , hydrated] = usePersistentState<CalculatorProfile[]>('3d_calculator_profiles_v1', []);
  const profiles = [...CALCULATOR_PROFILES, ...validCalculatorProfiles(stored)];
  const [selectedId, setSelectedId] = useState('standard');
  const selected = profiles.find(profile => profile.id === selectedId) ?? profiles[0];
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [removedProfile, setRemovedProfile] = useState<CalculatorProfile | null>(null);
  const reduced = useReducedMotion();
  const save = (next: CalculatorProfile[]) => {
    try {
      // Verify the write before advertising persistence; the generic hook permits memory-only fallback.
      window.localStorage.setItem(getScopedStorageKey('3d_calculator_profiles_v1'), JSON.stringify(next));
      setStored(next); setError('');
      return true;
    } catch { setError('Не удалось сохранить профили на этом устройстве. Освободите место и повторите.'); return false; }
  };
  return <>
    <CockpitButton icon={SlidersHorizontal} disabled={disabled} onClick={() => setOpen(true)}>Профили</CockpitButton>
    <CockpitModal isOpen={open} onClose={() => setOpen(false)} title="Профили расчёта" subtitle="Наценка, труд и услуги" maxWidth="lg">
      <div className="space-y-4">
        <div role="group" aria-label="Выбор профиля расчёта" className="flex flex-wrap gap-2">
          {profiles.map(profile => <motion.button type="button" key={profile.id} onClick={() => setSelectedId(profile.id)}
            aria-pressed={selected.id === profile.id} whileHover={{ opacity: 0.75 }} transition={{ duration: reduced ? 0 : 0.16 }}
            className={`min-h-10 rounded border px-3 text-xs cursor-pointer ${selected.id === profile.id ? 'border-white/30 bg-white/15 text-white font-bold' : 'border-white/10 bg-white/5 text-neutral-400'}`}>
            {profile.name}
          </motion.button>)}
        </div>
        <div className="rounded border border-white/10 p-3 space-y-2 text-xs text-neutral-300">
          <p className="font-semibold text-white">{selected.name}</p>
          <p>Наценка: {selected.values.markup === '' ? 'Авто' : `${selected.values.markup}%`} · Брак: {selected.values.defect === '' ? 'Авто' : `${selected.values.defect}%`}</p>
          <p>Труд: {selected.values.laborMinutes === '' ? 'из настроек' : `${selected.values.laborMinutes} мин`} · {selected.values.isLaborPerUnit ? 'за штуку' : 'за партию'} · {COST_ACCOUNTING_OPTIONS.find(option => option.value === resolveLaborAccountingMode(selected.values.isOwnerLabor, selected.values.laborMode))?.label}</p>
          <p>Скидка: {selected.values.discountValue || '0'}{selected.values.discountType === 'percent' ? '%' : ' в валюте расчёта'} · Надбавка: {selected.values.urgencyValue || '0'}{selected.values.urgencyType === 'percent' ? '%' : ' в валюте расчёта'}</p>
          {Number(selected.values.discountExtraAmount) > 0 && <p>Дополнительная скидка: {selected.values.discountExtraAmount} в валюте расчёта</p>}
          {Number(selected.values.urgencyExtraAmount) > 0 && <p>Дополнительная надбавка: {selected.values.urgencyExtraAmount} в валюте расчёта</p>}
          <p>Активных услуг: {selected.values.customCosts.filter(row => row.isEnabled).length}</p>
          <p className="text-neutral-500 leading-relaxed">Профиль заменит наценку, брак, труд, скидку, надбавку и услуги текущей детали. Материал, принтер, вес, время, тираж и согласованная цена сохранятся.</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <CockpitButton disabled={disabled} onClick={() => { onApply(selected); setOpen(false); }}>Применить профиль</CockpitButton>
            {!selected.builtin && <CockpitButton icon={Trash2} disabled={!hydrated} onClick={() => {
              if (save(validCalculatorProfiles(stored).filter(profile => profile.id !== selected.id))) {
                setRemovedProfile(selected); setSelectedId('standard');
              }
            }}>Удалить профиль</CockpitButton>}
          </div>
        </div>
        <form className="space-y-2 border-t border-white/10 pt-4" onSubmit={event => {
          event.preventDefault(); if (!name.trim() || !hydrated) return;
          const profile = { id: crypto.randomUUID(), name: name.trim(), values: profileValues(form) };
          if (save([...validCalculatorProfiles(stored), profile])) { setName(''); setSelectedId(profile.id); }
        }}>
          <label className="block text-xs text-neutral-400" htmlFor="calculator-profile-name">Сохранить текущие условия как профиль</label>
          <input id="calculator-profile-name" aria-label="Название нового профиля" required maxLength={80} value={name}
            onChange={event => setName(event.target.value)} placeholder="Например: PETG · мелкая серия"
            className="h-10 w-full min-w-0 rounded border border-white/15 bg-neutral-900 px-3 text-xs text-white" />
          <CockpitButton type="submit" disabled={disabled || !hydrated || !name.trim()}>Сохранить профиль</CockpitButton>
        </form>
        {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
        {removedProfile && <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-300">
          <span>Профиль «{removedProfile.name}» удалён</span>
          <CockpitButton onClick={() => {
            if (save([...validCalculatorProfiles(stored).filter(profile => profile.id !== removedProfile.id), removedProfile])) {
              setSelectedId(removedProfile.id); setRemovedProfile(null);
            }
          }}>Вернуть профиль</CockpitButton>
        </div>}
        <p className="text-[10px] text-neutral-500">Собственные профили хранятся на этом устройстве отдельно для каждого пользователя.</p>
      </div>
    </CockpitModal>
  </>;
}
