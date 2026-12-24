import { LineChart } from '@/components/LineChart';
import { Card, Empty } from '@/components/ui';
import { fmt } from '@/lib/format';
import { byDateAsc } from '@/lib/stats';
import { useData } from '@/store/data';
import { InBodyCard } from './InBodyCard';
import { MeasureCard } from './MeasureCard';
import { pointsOf } from './series';

function WeightCard() {
  const points = pointsOf(byDateAsc(useData((d) => d.recovery)), (x) => x.weight).slice(-9);
  const latest = points.at(-1);
  const change = latest && Math.round((latest.value - points[0].value) * 10) / 10;
  return (
    <Card title="Cân nặng" sub={latest ? `Lần ghi gần nhất: ${latest.label}` : undefined}>
      {!latest && <Empty>Chưa có số nào. Ghi cân nặng ở màn Nhật ký.</Empty>}
      {latest && (
        <>
          <div className="between">
            <span className="metric">{fmt(latest.value, 1)} kg</span>
            {points.length > 1 && (
              <span className="muted">
                {change ? `${change > 0 ? '+' : '−'}${fmt(Math.abs(change), 1)} kg` : 'Không đổi'}{' '}
                từ {points[0].label}
              </span>
            )}
          </div>
          <LineChart data={points} zoom />
        </>
      )}
    </Card>
  );
}

/** Thay đổi chậm, xem theo tuần hoặc tháng: cân nặng, InBody, số đo. */
export const BodyView = () => (
  <div className="body-grid">
    <WeightCard />
    <InBodyCard />
    <MeasureCard />
  </div>
);
