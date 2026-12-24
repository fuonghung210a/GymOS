export const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Trung bình; danh sách rỗng thì là 0, nên kiểm tra độ dài trước khi hiện. */
export const mean = (values: number[]) => (values.length ? sum(values) / values.length : 0);

/** Trung vị: ít bị một ngày bất thường kéo lệch hơn trung bình. */
export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Độ dốc của đường thẳng khớp nhất, theo đơn vị của x. */
export function slope(points: { x: number; y: number }[]) {
  const x0 = mean(points.map((p) => p.x));
  const y0 = mean(points.map((p) => p.y));
  const spread = sum(points.map((p) => (p.x - x0) ** 2));
  return spread ? sum(points.map((p) => (p.x - x0) * (p.y - y0))) / spread : 0;
}

/** Số thứ tự của ngày YYYY-MM-DD, để tính khoảng cách giữa hai ngày. */
export const dayNumber = (date: string) => Date.parse(date) / 864e5;
