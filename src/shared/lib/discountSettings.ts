import type { Settings } from '../types';

export function isMissingDiscountColumn(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const row = error as { code?: string; message?: string };
  return ['PGRST204', '42703'].includes(row.code ?? '')
    && /\bdefault_discount_percent\b/.test(row.message ?? '');
}

/** Only the absent column is recoverable. Authorization and other server failures propagate. */
export async function writeSettingsWithDiscountFallback(
  payload: Record<string, unknown>,
  write: (row: Record<string, unknown>) => Promise<{ data: Settings | null; error: unknown }>,
): Promise<Settings> {
  const clean = { ...payload };
  delete clean.discount_local_only;
  const result = await write(clean);
  if (!result.error && result.data) return result.data;
  if (!isMissingDiscountColumn(result.error)) throw result.error ?? new Error('Missing settings response');
  const legacy = { ...clean };
  delete legacy.default_discount_percent;
  const fallback = await write(legacy);
  if (fallback.error || !fallback.data) throw fallback.error ?? new Error('Missing settings response');
  return { ...fallback.data, default_discount_percent: Number(clean.default_discount_percent ?? 5), discount_local_only: true };
}

export function mergeDiscountSetting(cloud: Settings, cached: Settings, pending = false): Settings {
  if (cloud.default_discount_percent !== undefined && !pending) return cloud;
  return { ...cloud, default_discount_percent: cached.default_discount_percent ?? cloud.default_discount_percent ?? 5, discount_local_only: true };
}
