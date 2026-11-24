export interface ReceiptSpecRow {
  id: string;
  name: string;
  amount: number;
  isHidden?: boolean;
  isInformational?: boolean;
  amountStr?: string;
}

export function createClientReceiptRows(result: { totalFinalPrice: number; discountTotal: number;
  customCostsBreakdown: { id: string; name: string; totalAmount: number; isPerUnit: boolean }[] }, quantity: string,
  hideSpecification: boolean): ReceiptSpecRow[] {
  const services = result.customCostsBreakdown.reduce((sum, row) => sum + row.totalAmount, 0);
  const rows: ReceiptSpecRow[] = [{ id: 'production', name: `• Изготовление (${quantity} шт.)`,
    amount: Math.max(0, result.totalFinalPrice - services + Math.max(0, result.discountTotal)) },
  ...result.customCostsBreakdown.map(row => ({ id: row.id, name: `• ${row.name}${row.isPerUnit ? ' (за штуку)' : ''}`,
    amount: row.totalAmount, isHidden: hideSpecification }))];
  if (result.discountTotal > 0) rows.push({ id: 'discount', name: '• Скидка на расчёт', amount: -result.discountTotal,
    isHidden: hideSpecification });
  const difference = Math.round(result.totalFinalPrice * 100) - Math.round(receiptRowsTotal(rows) * 100);
  if (difference) rows.push({ id: 'price-adjustment', name: '• Корректировка итоговой цены', amount: difference / 100,
    isHidden: hideSpecification });
  return rows;
}

export function receiptRowsTotal(rows: ReceiptSpecRow[]): number {
  return rows.reduce((sum, row) => sum + (row.isInformational ? 0 : Math.round(row.amount * 100)), 0) / 100;
}
