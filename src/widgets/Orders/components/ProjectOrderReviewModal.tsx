'use client';

import type { Order } from '../../../shared/types';
import type { CalculationProjectOrderDraft } from '../../../shared/lib/calculationProjects';
import { calculateProjectTotals } from '../../../shared/lib/formulas';
import { CockpitModal } from '../../../shared/ui/CockpitModal';
import { CockpitButton } from '../../../shared/ui/CockpitButton';
import { CalculationReceipt } from '../../../shared/ui/CalculationReceipt';
import { NumberInput } from '../../../shared/ui/NumberInput';
import { StatTextInput } from '../../../shared/ui/StatCard';
import { DatePicker } from '../../../shared/ui/DatePicker';
import { ReceiptDetails } from './OrderItemsEditor';

interface Props {
  draft: CalculationProjectOrderDraft;
  order: Partial<Order>;
  onChange: (order: Partial<Order>) => void;
  onClose: () => void;
  onSave: () => Promise<Order | null>;
  isSaving: boolean;
  currency: string;
}
/** Review preserves separate frozen positions; only client details/payment are edited here. */
export function ProjectOrderReviewModal({ draft, order, onChange, onClose, onSave, isSaving, currency }: Props) {
  const lines = draft.items.map(item => ({ name: item.name, quantity: item.quantity,
    inputs: item.snapshot.calculation!.inputs, result: item.snapshot.calculation!.result }));
  const totals = calculateProjectTotals({ lines, discountAmount: draft.order.discount_amount ?? 0,
    urgencyAmount: draft.order.urgency_amount ?? 0, agreedPrice: draft.order.agreed_price ?? null, payment: order.payment ?? 0 });
  const field = (key: 'title' | 'client_name' | 'contact' | 'notes', label: string) => <StatTextInput label={label} ariaLabel={label}
    value={order[key] ?? ''} onChange={value => onChange({ ...order, [key]: value })} />;
  const dateField = (key: 'date' | 'deadline', label: string) => <DatePicker label={label} format="DD.MM.YYYY"
    value={order[key] ?? ''} onChange={value => onChange({ ...order, [key]: value })} />;
  return <CockpitModal isOpen onClose={onClose} title="Заказ из проекта" subtitle={`${draft.items.length} позиций · Проверка перед созданием`}
    stamp="ЗАКАЗ" maxWidth="3xl" footer={<>
      <span>Новый заказ создаётся в статусе «Не в работе».</span>
      <CockpitButton onClick={() => { void onSave(); }} disabled={isSaving}>{isSaving ? 'Сохранение…' : 'Создать заказ'}</CockpitButton>
    </>}>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <fieldset disabled={isSaving} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-3">
        <h3 className="border-b border-white/10 pb-2 text-[10px] uppercase tracking-wider text-neutral-500">Клиент и условия заказа</h3>
        {field('title', 'Название заказа')}
        <div className="grid grid-cols-2 gap-3">{dateField('date', 'Дата')}{dateField('deadline', 'Дедлайн')}</div>
        {field('client_name', 'Клиент')}{field('contact', 'Контакт')}{field('notes', 'Заметки')}
        <NumberInput variant="stat" unit={currency} label="Получено оплат" value={order.payment ?? 0} min={0} onChange={value => {
          const payment = value ?? 0;
          onChange({ ...order, payment, payments: payment ? [payment] : [] });
        }} />
      </fieldset>
      <div className="min-w-0 space-y-3">
        <CalculationReceipt kind="project" title="Чек проекта" result={totals} lines={lines} currency={currency} />
        {lines.map((line, index) => <section key={draft.items[index].calculation_item_id} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2 text-xs font-mono">
          <p className="break-words font-sans text-sm text-white">{line.name} <span className="font-mono text-[11px] text-neutral-500">· {line.quantity} шт.</span></p>
          <p className="text-[11px] text-neutral-400">{line.inputs?.filament?.name ?? 'Материал не указан'} · {line.inputs?.weightG ?? 0} г</p>
          <ReceiptDetails label="Подробный расчёт позиции">
            <CalculationReceipt kind="print" title={`Чек позиции · ${line.name}`} result={line.result} currency={currency} />
          </ReceiptDetails>
        </section>)}
      </div>
    </div>
  </CockpitModal>;
}
