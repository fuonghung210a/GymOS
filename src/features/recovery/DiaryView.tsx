import { Card, Stat } from '@/components/ui';
import { AdviceCard } from '@/features/ai/AiCards';
import { today } from '@/lib/date';
import { fmt } from '@/lib/format';
import { mean } from '@/lib/math';
import { readinessOn } from '@/lib/readiness';
import { inLastDays } from '@/lib/stats';
import { useData } from '@/store/data';
import { CheckIn } from './CheckIn';
import { DayLog } from './DayLog';
import { ReadinessCard } from './ReadinessCard';
import { weekAverage } from './series';
import { SorenessCard } from './SorenessCard';

/** Trung bình của các ngày có số, "—" khi chưa có ngày nào. */
const averageOf = (values: number[]) => (values.length ? fmt(mean(values)) : '—');

/** Việc làm mỗi ngày: xem cơ thể thế nào, tập hay nghỉ, rồi ghi thêm nếu cần. */
export function DiaryView() {
  const entries = useData((d) => d.recovery);
  const week = inLastDays(entries, 7);
  return (
    <>
      <ReadinessCard date={today()} />
      <Card panel title="Cơ thể hôm nay" sub="Đổi số nào lưu ngay số đó">
        <CheckIn date={today()} />
      </Card>
      <AdviceCard
        topic="recovery"
        title="Hỏi thêm AI về hôm nay"
        scope="14 ngày"
        intro="AI đọc đánh giá ở trên cùng các buổi tập và ghi chú gần đây để gợi ý cụ thể hơn."
      />
      <Card title="Trung bình 7 ngày qua">
        <div className="stats three">
          <Stat label="Giấc ngủ" value={weekAverage(entries, 'sleep')} unit="giờ" />
          <Stat
            label="Nhịp tim khi ngủ"
            value={averageOf(week.flatMap((x) => x.night?.hr ?? []))}
            unit="nhịp"
          />
          <Stat
            label="Phục hồi"
            value={averageOf(
              week.flatMap((x) => readinessOn({ recovery: entries }, x.date)?.recovery.score ?? []),
            )}
            unit="/100"
          />
        </div>
      </Card>
      <SorenessCard />
      <DayLog />
    </>
  );
}
