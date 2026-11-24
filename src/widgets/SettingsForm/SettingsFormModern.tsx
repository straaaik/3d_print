'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useData } from '../../entities/model/DataProvider';
import { useToast } from '../../entities/model/ToastProvider';
import { CockpitButton } from '../../shared/ui/CockpitButton';
import { useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { SETTINGS_SECTIONS, SettingsWorkspaceNav, type SettingsSectionId } from './components/SettingsWorkspaceNav';
import { ProfileSettingsTab } from './components/ProfileSettingsTab';
import { BackgroundSettings } from './components/BackgroundSettings';
import { HubIconSettings } from './components/HubIconSettings';
import { GeneralSettingsTab } from './components/GeneralSettingsTab';
import { LaborSettingsTab } from './components/LaborSettingsTab';
import { PricingSettingsTab } from './components/PricingSettingsTab';
import { MaterialsSettingsTab } from './components/MaterialsSettingsTab';
import { DataManagementTab } from './components/DataManagementTab';
import { ReceiptTemplateTab } from './components/ReceiptTemplateTab';
import { LiveCalculationPreview } from './components/LiveCalculationPreview';
import { Save, RotateCcw, CheckCircle2 } from 'lucide-react';
import { hasNumericSettingChanged, isSettingsDraftEquivalent, normalizeWholeMinutes, parseNonNegativeSetting } from './model';
import { saveMonthlyGoalsConfig, type MonthlyGoalsConfig } from '../../shared/api/db';

const getNormalizedMaterialMultipliers = (multipliers?: Record<string, number> | null): Record<string, number> => ({
  pla_petg: multipliers?.pla_petg ?? 100,
  abs_asa: multipliers?.abs_asa ?? 120,
  tpu_flex: multipliers?.tpu_flex ?? 140,
  nylon_cf: multipliers?.nylon_cf ?? 170,
});

export function SettingsFormModern({ isExpanded = false }: { isExpanded?: boolean }) {
  const {
    settings,
    printers,
    updateSettings,
    setIsSettingsDirty,
    settingsSaveRef,
    monthlyGoals,
    setMonthlyGoals,
  } = useData();
  const { showToast } = useToast();

  const searchParams = useSearchParams();
  const activeTab = SETTINGS_SECTIONS.find((section) => section.id === searchParams.get('section'))?.id ?? 'general';
  const isWorkshopSection = !['profile', 'appearance', 'data', 'receipt'].includes(activeTab);
  const setActiveTab = (tab: SettingsSectionId) => {
    if (tab === activeTab) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('section', tab);
    window.history.pushState(null, '', `/settings?${params.toString()}`);
  };
  const [isSaving, setIsSaving] = useState(false);

  // Состояние генератора и сброса данных
  const [isSeeding, setIsSeeding] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isConfirmClearModalOpen, setIsConfirmClearModalOpen] = useState(false);
  const [isConfirmSeedModalOpen, setIsConfirmSeedModalOpen] = useState(false);

  // Состояние полей
  const [currency, setCurrency] = useState(() => settings?.currency || '₽');
  const [electricityRate, setElectricityRate] = useState(() => (settings?.electricity_rate ?? 4.89).toString());
  const [defaultPrinterId, setDefaultPrinterId] = useState(() => settings?.default_printer_id || '');
  const [minOrderPrice, setMinOrderPrice] = useState(() => (settings?.min_order_price ?? 300).toString());
  const [defaultGoal, setDefaultGoal] = useState(() => (monthlyGoals?.defaultGoal ?? 0).toString());

  // Работа мастера
  const [laborRate, setLaborRate] = useState(() => (settings?.labor_rate_per_hour ?? 0).toString());
  const [laborTimeMinutes, setLaborTimeMinutes] = useState(() => (settings?.labor_time_minutes ?? 15).toString());
  const [isOwnerLaborDefault, setIsOwnerLaborDefault] = useState(() => settings?.is_owner_labor_default ?? true);
  const [isLaborPerUnitDefault, setIsLaborPerUnitDefault] = useState(() => settings?.is_labor_per_unit_default ?? false);

  // Наценки
  const [defaultMarkup, setDefaultMarkup] = useState(() => (settings?.default_markup_percent ?? 100).toString());
  const [defaultDefect, setDefaultDefect] = useState(() => (settings?.default_defect_percent ?? 5).toString());
  const [defaultDiscountPercent, setDefaultDiscountPercent] = useState(() => (settings?.default_discount_percent ?? 5).toString());
  const [defaultUrgencyPercent, setDefaultUrgencyPercent] = useState(() => (settings?.default_urgency_percent ?? 25).toString());

  // Сложность материалов
  const [enableMaterialDifficulty, setEnableMaterialDifficulty] = useState(() => settings?.enable_material_difficulty ?? true);
  const [materialMultipliers, setMaterialMultipliers] = useState<Record<string, number>>(() =>
    getNormalizedMaterialMultipliers(settings?.material_multipliers)
  );
  const [previousSettings, setPreviousSettings] = useState(settings);
  const [previousMonthlyGoals, setPreviousMonthlyGoals] = useState(monthlyGoals);

  if (settings && settings !== previousSettings) {
    const shouldHydrate = previousSettings ? isSettingsDraftEquivalent({
      currency,
      electricityRate,
      defaultPrinterId,
      minOrderPrice,
      laborRate,
      laborTimeMinutes,
      isOwnerLaborDefault,
      isLaborPerUnitDefault,
      defaultMarkup,
      defaultDefect,
      defaultDiscountPercent,
      defaultUrgencyPercent,
      enableMaterialDifficulty,
      materialMultipliers,
    }, previousSettings) : true;
    setPreviousSettings(settings);
    if (shouldHydrate) {
      setCurrency(settings.currency || '₽');
      setElectricityRate((settings.electricity_rate ?? 4.89).toString());
      setDefaultPrinterId(settings.default_printer_id || '');
      setMinOrderPrice((settings.min_order_price ?? 300).toString());
      setLaborRate((settings.labor_rate_per_hour ?? 0).toString());
      setLaborTimeMinutes((settings.labor_time_minutes ?? 15).toString());
      setIsOwnerLaborDefault(settings.is_owner_labor_default ?? true);
      setIsLaborPerUnitDefault(settings.is_labor_per_unit_default ?? false);
      setDefaultMarkup((settings.default_markup_percent ?? 100).toString());
      setDefaultDefect((settings.default_defect_percent ?? 5).toString());
      setDefaultDiscountPercent((settings.default_discount_percent ?? 5).toString());
      setDefaultUrgencyPercent((settings.default_urgency_percent ?? 25).toString());
      setEnableMaterialDifficulty(settings.enable_material_difficulty ?? true);
      setMaterialMultipliers(getNormalizedMaterialMultipliers(settings.material_multipliers));
    }
  }

  if (monthlyGoals && monthlyGoals !== previousMonthlyGoals) {
    const isGoalEquivalent = !hasNumericSettingChanged(defaultGoal, previousMonthlyGoals?.defaultGoal ?? 0);
    setPreviousMonthlyGoals(monthlyGoals);
    if (isGoalEquivalent) {
      setDefaultGoal((monthlyGoals.defaultGoal ?? 0).toString());
    }
  }

  // Сброс изменений к исходным сохраненным значениям
  const handleResetToSaved = useCallback(() => {
    if (!settings) return;
    setCurrency(settings.currency || '₽');
    setElectricityRate((settings.electricity_rate ?? 4.89).toString());
    setDefaultPrinterId(settings.default_printer_id || '');
    setMinOrderPrice((settings.min_order_price ?? 300).toString());
    setDefaultGoal((monthlyGoals?.defaultGoal ?? 0).toString());
    setLaborRate((settings.labor_rate_per_hour ?? 0).toString());
    setLaborTimeMinutes((settings.labor_time_minutes ?? 15).toString());
    setIsOwnerLaborDefault(settings.is_owner_labor_default ?? true);
    setIsLaborPerUnitDefault(settings.is_labor_per_unit_default ?? false);
    setDefaultMarkup((settings.default_markup_percent ?? 100).toString());
    setDefaultDefect((settings.default_defect_percent ?? 5).toString());
    setDefaultDiscountPercent((settings.default_discount_percent ?? 5).toString());
    setDefaultUrgencyPercent((settings.default_urgency_percent ?? 25).toString());
    setEnableMaterialDifficulty(settings.enable_material_difficulty ?? true);
    setMaterialMultipliers(getNormalizedMaterialMultipliers(settings.material_multipliers));
    showToast('Изменения сброшены к сохраненным параметрам', 'info');
  }, [settings, monthlyGoals, showToast]);

  // Флаги изменений полей
  const isCurrencyChanged = currency !== (settings?.currency || '₽');
  const isElectricityRateChanged = hasNumericSettingChanged(electricityRate, settings?.electricity_rate ?? 4.89);
  const isDefaultPrinterChanged = defaultPrinterId !== (settings?.default_printer_id || '');
  const isMinOrderPriceChanged = hasNumericSettingChanged(minOrderPrice, settings?.min_order_price ?? 300);
  const isDefaultGoalChanged = hasNumericSettingChanged(defaultGoal, monthlyGoals?.defaultGoal ?? 0);

  const isLaborRateChanged = hasNumericSettingChanged(laborRate, settings?.labor_rate_per_hour ?? 0);
  const isLaborTimeMinutesChanged = hasNumericSettingChanged(laborTimeMinutes, settings?.labor_time_minutes ?? 15);
  const isOwnerLaborDefaultChanged = isOwnerLaborDefault !== (settings?.is_owner_labor_default ?? true);
  const isLaborPerUnitDefaultChanged = isLaborPerUnitDefault !== (settings?.is_labor_per_unit_default ?? false);

  const isDefaultMarkupChanged = hasNumericSettingChanged(defaultMarkup, settings?.default_markup_percent ?? 100);
  const isDefaultDiscountPercentChanged = hasNumericSettingChanged(defaultDiscountPercent, settings?.default_discount_percent ?? 5);
  const isDefaultUrgencyPercentChanged = hasNumericSettingChanged(defaultUrgencyPercent, settings?.default_urgency_percent ?? 25);
  const isDefaultDefectChanged = hasNumericSettingChanged(defaultDefect, settings?.default_defect_percent ?? 5);

  const isEnableMaterialDifficultyChanged = enableMaterialDifficulty !== (settings?.enable_material_difficulty ?? true);

  const isMaterialMultiplierChanged = useCallback((catKey: string) => {
    const savedNorm = getNormalizedMaterialMultipliers(settings?.material_multipliers);
    return (materialMultipliers[catKey] ?? 100) !== (savedNorm[catKey] ?? 100);
  }, [settings?.material_multipliers, materialMultipliers]);

  // Подсчет изменений по вкладкам
  const changesMap = useMemo(() => {
    const generalChanges = [
      isCurrencyChanged,
      isElectricityRateChanged,
      isDefaultPrinterChanged,
      isMinOrderPriceChanged,
      isDefaultGoalChanged,
    ].filter(Boolean).length;

    const laborChanges = [
      isLaborRateChanged,
      isLaborTimeMinutesChanged,
      isOwnerLaborDefaultChanged,
      isLaborPerUnitDefaultChanged,
    ].filter(Boolean).length;

    const pricingChanges = [
      isDefaultMarkupChanged,
      isDefaultDiscountPercentChanged,
      isDefaultUrgencyPercentChanged,
      isDefaultDefectChanged,
    ].filter(Boolean).length;

    const materialKeys = ['pla_petg', 'abs_asa', 'tpu_flex', 'nylon_cf'];
    const materialsChanges = [
      isEnableMaterialDifficultyChanged,
      ...materialKeys.map((k) => isMaterialMultiplierChanged(k)),
    ].filter(Boolean).length;

    return {
      general: generalChanges,
      labor: laborChanges,
      pricing: pricingChanges,
      materials: materialsChanges,
      data: 0,
    };
  }, [
    isCurrencyChanged,
    isElectricityRateChanged,
    isDefaultPrinterChanged,
    isMinOrderPriceChanged,
    isDefaultGoalChanged,
    isLaborRateChanged,
    isLaborTimeMinutesChanged,
    isOwnerLaborDefaultChanged,
    isLaborPerUnitDefaultChanged,
    isDefaultMarkupChanged,
    isDefaultDiscountPercentChanged,
    isDefaultUrgencyPercentChanged,
    isDefaultDefectChanged,
    isEnableMaterialDifficultyChanged,
    isMaterialMultiplierChanged,
  ]);

  const totalModifiedCount = changesMap.general + changesMap.labor + changesMap.pricing + changesMap.materials;
  const isDirty = totalModifiedCount > 0;
  const currentSection = SETTINGS_SECTIONS.find((section) => section.id === activeTab) ?? SETTINGS_SECTIONS[0];
  const CurrentSectionIcon = currentSection.icon;

  const settingsPayload = useMemo(() => ({
    currency: currency.trim() || '₽',
    electricity_rate: parseNonNegativeSetting(electricityRate, settings?.electricity_rate ?? 0),
    default_printer_id: defaultPrinterId || null,
    min_order_price: parseNonNegativeSetting(minOrderPrice, settings?.min_order_price ?? 0),
    labor_rate_per_hour: parseNonNegativeSetting(laborRate, settings?.labor_rate_per_hour ?? 0),
    labor_time_minutes: normalizeWholeMinutes(parseNonNegativeSetting(laborTimeMinutes, settings?.labor_time_minutes ?? 15)),
    is_owner_labor_default: isOwnerLaborDefault,
    is_labor_per_unit_default: isLaborPerUnitDefault,
    default_markup_percent: parseNonNegativeSetting(defaultMarkup, settings?.default_markup_percent ?? 100),
    default_defect_percent: parseNonNegativeSetting(defaultDefect, settings?.default_defect_percent ?? 5),
    default_discount_percent: Math.min(100, parseNonNegativeSetting(defaultDiscountPercent, settings?.default_discount_percent ?? 5)),
    default_urgency_percent: parseNonNegativeSetting(defaultUrgencyPercent, settings?.default_urgency_percent ?? 25),
    enable_material_difficulty: enableMaterialDifficulty,
    material_multipliers: materialMultipliers,
  }), [
    currency,
    electricityRate,
    defaultPrinterId,
    minOrderPrice,
    laborRate,
    laborTimeMinutes,
    isOwnerLaborDefault,
    isLaborPerUnitDefault,
    defaultMarkup,
    defaultDefect,
    defaultDiscountPercent,
    defaultUrgencyPercent,
    enableMaterialDifficulty,
    materialMultipliers,
    settings,
  ]);

  useEffect(() => {
    setIsSettingsDirty(isDirty);
    return () => {
      setIsSettingsDirty(false);
    };
  }, [isDirty, setIsSettingsDirty]);

  const handleSave = useCallback(async () => {
    if (!settings || isSaving) return;
    setIsSaving(true);

    try {
      const savedSettings = await updateSettings(settingsPayload);

      if (isDefaultGoalChanged) {
        const updatedGoals: MonthlyGoalsConfig = {
          ...monthlyGoals,
          defaultGoal: parseNonNegativeSetting(defaultGoal, 0),
        };
        setMonthlyGoals(updatedGoals);
        await saveMonthlyGoalsConfig(updatedGoals);
      }

      showToast(savedSettings.discount_local_only ? 'Настройки сохранены. Скидка пока хранится на этом устройстве — требуется SQL-миграция.' : 'Настройки успешно сохранены!', savedSettings.discount_local_only ? 'warning' : 'success');
    } catch (err) {
      console.error(err);
      showToast('Ошибка при сохранении настроек.', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [
    settings,
    isSaving,
    updateSettings,
    settingsPayload,
    isDefaultGoalChanged,
    monthlyGoals,
    defaultGoal,
    setMonthlyGoals,
    showToast,
  ]);

  useEffect(() => {
    if (settingsSaveRef) {
      settingsSaveRef.current = async () => {
        try {
          const savedSettings = await updateSettings(settingsPayload);
          if (savedSettings.discount_local_only) showToast('Скидка сохранена на этом устройстве. Для синхронизации требуется SQL-миграция.', 'warning');
          if (isDefaultGoalChanged) {
            const updatedGoals: MonthlyGoalsConfig = {
              ...monthlyGoals,
              defaultGoal: parseNonNegativeSetting(defaultGoal, 0),
            };
            setMonthlyGoals(updatedGoals);
            await saveMonthlyGoalsConfig(updatedGoals);
          }
          return true;
        } catch (err) {
          console.error(err);
          return false;
        }
      };
    }
    return () => {
      if (settingsSaveRef) {
        settingsSaveRef.current = null;
      }
    };
  }, [
    settingsSaveRef,
    showToast,
    updateSettings,
    settingsPayload,
    isDefaultGoalChanged,
    monthlyGoals,
    defaultGoal,
    setMonthlyGoals,
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSave]);

  return (
    <div className="space-y-3 font-mono text-xs">
      {(isWorkshopSection || isDirty) && <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-400">WORKSHOP CONFIGURATION</p>
            <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[9px] font-bold ${isDirty ? 'border-amber-800/40 bg-amber-950/60 text-amber-400' : 'border-emerald-800/40 bg-emerald-950/60 text-emerald-400'}`}>
              {isDirty ? `${totalModifiedCount} НЕ СОХРАНЕНО` : 'НЕТ НЕСОХРАНЁННЫХ ПРАВОК'}
            </span>
            {isExpanded ? <span className="rounded border border-white/10 bg-neutral-950 px-2 py-0.5 font-mono text-[9px] text-neutral-500">ПОДРОБНЫЙ РЕЖИМ</span> : null}
          </div>
          <h2 className="mt-1.5 font-sans text-base font-bold text-white">Параметры мастерской</h2>
          <p className="mt-1 font-sans text-xs text-neutral-400">Черновик общий для всех пунктов. Сохраните изменения, когда закончите настройку.</p>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2">
          {isDirty ? <CockpitButton type="button" onClick={handleResetToSaved} disabled={isSaving} icon={RotateCcw}>Сбросить</CockpitButton> : null}
          <CockpitButton
            type="button"
            onClick={handleSave}
            disabled={isSaving || !isDirty}
            icon={isDirty ? Save : CheckCircle2}
            isActive={isDirty}
            className={isDirty ? 'border-white/20 bg-white text-neutral-950 hover:bg-neutral-200 font-bold' : ''}
          >
            {isSaving ? 'Сохранение...' : isDirty ? 'Сохранить изменения' : 'Всё сохранено'}
          </CockpitButton>
        </div>
      </div>}

      <div className="grid items-start gap-3 lg:grid-cols-[250px_minmax(0,1fr)]">
        <SettingsWorkspaceNav activeTab={activeTab} onSelectTab={setActiveTab} changesMap={changesMap} />

        <section aria-labelledby="settings-section-title" className="min-w-0 rounded-xl border border-white/10 bg-white/[0.025] p-2.5 sm:p-4">
          <div className="mb-4 flex items-start gap-3 border-b border-white/10 pb-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-neutral-300">
              <CurrentSectionIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-neutral-500">{currentSection.id.toUpperCase()} SETTINGS</p>
              <h2 id="settings-section-title" className="mt-1 font-sans text-base font-bold text-white">{currentSection.heading}</h2>
              <p className="mt-1 font-sans text-xs leading-relaxed text-neutral-400">{currentSection.intro}</p>
            </div>
          </div>

          <motion.div key={activeTab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
        {activeTab === 'profile' ? <ProfileSettingsTab /> : null}
        {activeTab === 'appearance' ? <div className="space-y-4"><BackgroundSettings /><HubIconSettings /></div> : null}
        {activeTab === 'general' ? (
          <GeneralSettingsTab
            currency={currency}
            setCurrency={setCurrency}
            isCurrencyChanged={isCurrencyChanged}
            electricityRate={electricityRate}
            setElectricityRate={setElectricityRate}
            isElectricityRateChanged={isElectricityRateChanged}
            defaultPrinterId={defaultPrinterId}
            setDefaultPrinterId={setDefaultPrinterId}
            isDefaultPrinterChanged={isDefaultPrinterChanged}
            printers={printers}
            minOrderPrice={minOrderPrice}
            setMinOrderPrice={setMinOrderPrice}
            isMinOrderPriceChanged={isMinOrderPriceChanged}
            defaultGoal={defaultGoal}
            setDefaultGoal={setDefaultGoal}
            isDefaultGoalChanged={isDefaultGoalChanged}
          />
        ) : null}

        {activeTab === 'labor' ? (
          <LaborSettingsTab
            currency={currency}
            laborRate={laborRate}
            setLaborRate={setLaborRate}
            isLaborRateChanged={isLaborRateChanged}
            laborTimeMinutes={laborTimeMinutes}
            setLaborTimeMinutes={setLaborTimeMinutes}
            isLaborTimeMinutesChanged={isLaborTimeMinutesChanged}
            isOwnerLaborDefault={isOwnerLaborDefault}
            setIsOwnerLaborDefault={setIsOwnerLaborDefault}
            isOwnerLaborDefaultChanged={isOwnerLaborDefaultChanged}
            isLaborPerUnitDefault={isLaborPerUnitDefault}
            setIsLaborPerUnitDefault={setIsLaborPerUnitDefault}
            isLaborPerUnitDefaultChanged={isLaborPerUnitDefaultChanged}
          />
        ) : null}

        {activeTab === 'pricing' ? (
          <PricingSettingsTab
            currency={currency}
            defaultMarkup={defaultMarkup}
            setDefaultMarkup={setDefaultMarkup}
            isDefaultMarkupChanged={isDefaultMarkupChanged}
            defaultDiscountPercent={defaultDiscountPercent}
            setDefaultDiscountPercent={setDefaultDiscountPercent}
            isDefaultDiscountPercentChanged={isDefaultDiscountPercentChanged}
            discountLocalOnly={settings?.discount_local_only}
            defaultUrgencyPercent={defaultUrgencyPercent}
            setDefaultUrgencyPercent={setDefaultUrgencyPercent}
            isDefaultUrgencyPercentChanged={isDefaultUrgencyPercentChanged}
            defaultDefect={defaultDefect}
            setDefaultDefect={setDefaultDefect}
            isDefaultDefectChanged={isDefaultDefectChanged}
          />
        ) : null}

        {activeTab === 'materials' ? (
          <MaterialsSettingsTab
            enableMaterialDifficulty={enableMaterialDifficulty}
            setEnableMaterialDifficulty={setEnableMaterialDifficulty}
            isEnableMaterialDifficultyChanged={isEnableMaterialDifficultyChanged}
            materialMultipliers={materialMultipliers}
            setMaterialMultipliers={setMaterialMultipliers}
            isMaterialMultiplierChanged={isMaterialMultiplierChanged}
          />
        ) : null}

        {activeTab === 'receipt' ? (
          <ReceiptTemplateTab />
        ) : null}

        {activeTab === 'data' ? (
          <DataManagementTab
            isSeeding={isSeeding}
            setIsSeeding={setIsSeeding}
            isClearing={isClearing}
            setIsClearing={setIsClearing}
            isConfirmClearModalOpen={isConfirmClearModalOpen}
            setIsConfirmClearModalOpen={setIsConfirmClearModalOpen}
            isConfirmSeedModalOpen={isConfirmSeedModalOpen}
            setIsConfirmSeedModalOpen={setIsConfirmSeedModalOpen}
          />
        ) : null}
          </motion.div>
        </section>
      </div>

      {isExpanded && activeTab !== 'profile' && activeTab !== 'appearance' && activeTab !== 'receipt' ? (
        <div className="grid items-start gap-3 xl:grid-cols-[340px_minmax(0,1fr)]">
          <SettingsSnapshot
            currency={currency}
            electricityRate={electricityRate}
            laborRate={laborRate}
            laborTimeMinutes={laborTimeMinutes}
            defaultMarkup={defaultMarkup}
            defaultDefect={defaultDefect}
            minOrderPrice={minOrderPrice}
            defaultPrinterName={printers.find((printer) => printer.id === defaultPrinterId)?.name ?? 'Не выбран'}
          />
          {activeTab !== 'data' ? (
            <LiveCalculationPreview
              currency={currency}
              electricityRate={electricityRate}
              laborRate={laborRate}
              laborTimeMinutes={laborTimeMinutes}
              isOwnerLaborDefault={isOwnerLaborDefault}
              defaultMarkup={defaultMarkup}
              defaultDefect={defaultDefect}
              minOrderPrice={minOrderPrice}
              enableMaterialDifficulty={enableMaterialDifficulty}
              materialMultipliers={materialMultipliers}
            />
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <p className="font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-400">DATA SAFETY</p>
              <h3 className="mt-2 font-sans text-base font-bold text-white">Безопасный порядок работы с данными</h3>
              <ol className="mt-4 space-y-3 font-sans text-xs leading-relaxed text-neutral-400">
                <li className="rounded-lg border border-white/10 bg-neutral-950/55 p-3"><strong className="text-white">1. Экспортируйте копию</strong><br />Сохраните актуальный JSON перед массовыми изменениями.</li>
                <li className="rounded-lg border border-white/10 bg-neutral-950/55 p-3"><strong className="text-white">2. Проверьте источник</strong><br />Импортируйте только файл, созданный этой мастерской.</li>
                <li className="rounded-lg border border-white/10 bg-neutral-950/55 p-3"><strong className="text-white">3. Обновите страницу</strong><br />После восстановления интерфейс перечитает локальное хранилище.</li>
              </ol>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function SettingsSnapshot({
  currency,
  electricityRate,
  laborRate,
  laborTimeMinutes,
  defaultMarkup,
  defaultDefect,
  minOrderPrice,
  defaultPrinterName,
}: {
  currency: string;
  electricityRate: string;
  laborRate: string;
  laborTimeMinutes: string;
  defaultMarkup: string;
  defaultDefect: string;
  minOrderPrice: string;
  defaultPrinterName: string;
}) {
  const facts = [
    ['Электроэнергия', `${electricityRate || '0'} ${currency}/кВт⋅ч`],
    ['Работа мастера', `${laborRate || '0'} ${currency}/ч`],
    ['Время на заказ', `${laborTimeMinutes || '0'} мин`],
    ['Базовая наценка', `${defaultMarkup || '0'}%`],
    ['Резерв на брак', `${defaultDefect || '0'}%`],
    ['Минимальный чек', `${minOrderPrice || '0'} ${currency}`],
  ];
  return (
    <aside aria-label="Сводка текущих настроек" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <p className="font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-400">FULLSCREEN · CONFIG SNAPSHOT</p>
      <h3 className="mt-1.5 font-sans text-base font-bold text-white">Что сейчас применяет калькулятор</h3>
      <p className="mt-1 font-sans text-xs text-neutral-400">Сводка обновляется сразу, даже до сохранения черновика.</p>
      <div className="mt-4 divide-y divide-white/5 rounded-lg border border-white/10 bg-neutral-950/55 px-3">
        {facts.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-2.5">
            <span className="font-sans text-[11px] text-neutral-500">{label}</span>
            <span className="font-mono text-[11px] font-bold text-white tabular-nums">{value}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-lg border border-cyan-500/15 bg-cyan-500/[0.04] p-3">
        <p className="font-mono text-[9px] uppercase tracking-wider text-cyan-400">ПРИНТЕР ПО УМОЛЧАНИЮ</p>
        <p className="mt-1 truncate font-sans text-xs font-semibold text-white">{defaultPrinterName}</p>
      </div>
    </aside>
  );
}
