import { dateLabel } from '@/lib/date';
import { fmt } from '@/lib/format';
import { inLastDays, type ChartPoint } from '@/lib/stats';
import type { RecoveryEntry, RecoveryMetric } from '@/types';

/** Các điểm vẽ biểu đồ, bỏ ngày không ghi. */
export const pointsOf = (
  entries: RecoveryEntry[],
  valueOf: (x: RecoveryEntry) => number | undefined,
): ChartPoint[] =>
  entries.flatMap((x) => {
    const value = valueOf(x);
    return value === undefined ? [] : [{ label: dateLabel(x.date), value }];
  });

/** Trung bình 7 ngày qua, "—" khi chưa có số nào. */
export function weekAverage(entries: RecoveryEntry[], key: RecoveryMetric) {
  const all = pointsOf(inLastDays(entries, 7), (x) => x[key]);
  return all.length ? fmt(all.reduce((sum, x) => sum + x.value, 0) / all.length, 1) : '—';
}
