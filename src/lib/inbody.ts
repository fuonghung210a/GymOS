import type { InBody, InBodyMetric } from '@/types';

interface MetricInfo {
  key: InBodyMetric;
  label: string;
  /** Tên in trên phiếu InBody, để dò cho nhanh. */
  printed: string;
  unit: string;
  min: number;
  max: number;
  /** Hướng thường mong muốn; không có thì tuỳ mục tiêu mỗi người. */
  better?: 'up' | 'down';
}

export const INBODY_METRICS: MetricInfo[] = [
  { key: 'weight', label: 'Cân nặng', printed: 'Weight', unit: 'kg', min: 20, max: 300 },
  { key: 'muscle', label: 'Cơ xương', printed: 'SMM', unit: 'kg', min: 5, max: 100, better: 'up' },
  {
    key: 'fat',
    label: 'Khối mỡ',
    printed: 'Body Fat Mass',
    unit: 'kg',
    min: 1,
    max: 200,
    better: 'down',
  },
  {
    key: 'fatPercent',
    label: 'Tỉ lệ mỡ',
    printed: 'PBF',
    unit: '%',
    min: 1,
    max: 75,
    better: 'down',
  },
  {
    key: 'visceral',
    label: 'Mỡ nội tạng',
    printed: 'Visceral Fat Level',
    unit: 'mức',
    min: 1,
    max: 30,
    better: 'down',
  },
  { key: 'bmr', label: 'Trao đổi chất cơ bản', printed: 'BMR', unit: 'kcal', min: 500, max: 5000 },
  {
    key: 'score',
    label: 'Điểm InBody',
    printed: 'InBody Score',
    unit: '',
    min: 1,
    max: 120,
    better: 'up',
  },
];

export type InBodyValues = Partial<Record<InBodyMetric, number>>;

/** Bỏ số trống hoặc ngoài khoảng hợp lý. */
export function cleanInbody(raw: Partial<Record<InBodyMetric, unknown>>): InBodyValues {
  const values: InBodyValues = {};
  for (const { key, min, max } of INBODY_METRICS) {
    const value = Number(raw[key]);
    if (value >= min && value <= max) values[key] = Math.round(value * 10) / 10;
  }
  return values;
}

/** Tự tính tỉ lệ mỡ hoặc khối mỡ khi phiếu chỉ có một trong hai. */
export function completeInbody(values: InBodyValues): InBodyValues {
  const { weight, fat, fatPercent } = values;
  if (!weight) return values;
  if (fat && !fatPercent) return cleanInbody({ ...values, fatPercent: (fat / weight) * 100 });
  if (fatPercent && !fat) return cleanInbody({ ...values, fat: (weight * fatPercent) / 100 });
  return values;
}

/** Câu cảnh báo khi các số không khớp nhau, thường do đọc hoặc gõ nhầm. */
export function inbodyMismatch({ weight, muscle, fat, fatPercent }: InBodyValues) {
  if (weight && muscle && fat && muscle + fat > weight)
    return 'Cơ xương cộng mỡ đang lớn hơn cân nặng.';
  if (!weight || !fat || !fatPercent) return null;
  const expected = Math.round((fat / weight) * 1000) / 10;
  if (Math.abs(expected - fatPercent) <= 1) return null;
  return `Khối mỡ ${fat} kg trên ${weight} kg là ${expected}%, không khớp tỉ lệ mỡ ${fatPercent}%.`.replace(
    /(\d)\.(\d)/g,
    '$1,$2',
  );
}

/** Số kèm đơn vị; điểm InBody không có đơn vị. */
export const withUnit = (value: string, unit: string) =>
  unit === '%' ? `${value}%` : `${value} ${unit}`.trim();

/** Lần đo gần nhất trước `entry` có ghi chỉ số này; `entries` xếp từ cũ tới mới. */
export const previousValue = (entries: InBody[], entry: InBody, key: InBodyMetric) =>
  entries.findLast((x) => x.date < entry.date && x[key] !== undefined);
