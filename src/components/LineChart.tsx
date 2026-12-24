import { fmt } from '@/lib/format';
import { useIsMobile } from '@/lib/useIsMobile';
import type { ChartPoint } from '@/lib/stats';
import { Empty } from './ui';

const H = 208;

interface LineChartProps {
  data: ChartPoint[];
  unit?: string;
  /** Trục không bắt đầu từ 0, để thấy thay đổi nhỏ như cân nặng. */
  zoom?: boolean;
}

/** Mốc dưới cùng và khoảng cách giữa 5 vạch của trục đứng. */
function axis(values: number[], zoom: boolean) {
  const max = Math.max(1, ...values);
  if (!zoom) {
    const round = max > 40 ? 10 : 1;
    return { base: 0, step: Math.max(1, Math.ceil(max / 4 / round) * round) };
  }
  const min = Math.min(...values);
  for (const step of [0.5, 1, 2, 5, 10, 20, 50]) {
    const base = Math.max(0, Math.floor(min / step - 0.5) * step);
    if (base + step * 4 >= max) return { base, step };
  }
  return { base: 0, step: Math.ceil(max / 4) };
}

export function LineChart({ data, unit = 'kg', zoom = false }: LineChartProps) {
  // Khung vẽ gần bằng bề rộng thật để chữ không bị co nhỏ trên mobile.
  const mobile = useIsMobile();
  const W = mobile ? 340 : 590;
  if (!data.length) return <Empty>Chưa có dữ liệu. Hãy ghi buổi tập đầu tiên.</Empty>;

  const { base, step } = axis(
    data.map((d) => d.value),
    zoom,
  );
  const x = (i: number) => (data.length === 1 ? W / 2 : 46 + (i * (W - 66)) / (data.length - 1));
  const y = (v: number) => H - 28 - ((v - base) / (step * 4)) * (H - 45);
  // Nhiều điểm trên màn hình hẹp: cách một nhãn, luôn giữ nhãn mới nhất.
  const showLabel = (i: number) => !mobile || data.length <= 6 || (data.length - 1 - i) % 2 === 0;
  const line = data.map((d, i) => `${x(i)},${y(d.value)}`).join(' ');

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Biểu đồ ${unit}`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1="46"
              x2={W - 20}
              y1={y(base + i * step)}
              y2={y(base + i * step)}
              className="gridline"
            />
            <text x="38" y={y(base + i * step) + 4} textAnchor="end">
              {fmt(base + i * step, 1)}
            </text>
          </g>
        ))}
        <polyline className="line" points={line} />
        {data.map((d, i) => (
          <g key={i}>
            <circle
              className={i === data.length - 1 ? 'dot last' : 'dot'}
              cx={x(i)}
              cy={y(d.value)}
              r={i === data.length - 1 ? 5.5 : 3.5}
            >
              <title>{`${d.label}: ${fmt(d.value, 1)} ${unit}`}</title>
            </circle>
            {showLabel(i) && (
              <text x={x(i)} y={H - 8} textAnchor="middle">
                {d.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
