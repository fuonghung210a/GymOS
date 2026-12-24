import { LineChart } from '@/components/LineChart';
import { Card } from '@/components/ui';
import { AdviceCard } from '@/features/ai/AiCards';
import { byDateAsc, inLastDays } from '@/lib/stats';
import { useData } from '@/store/data';
import { pointsOf, weekAverage } from './series';
import { SleepCard } from './SleepCard';
import { WatchHint } from './WatchHint';

export function SleepView() {
  const entries = byDateAsc(useData((d) => d.recovery));
  const recent = inLastDays(entries, 14).some((x) => x.sleep !== undefined || x.night);
  return (
    <div className="grid equal">
      {entries.some((x) => x.night) ? (
        <SleepCard />
      ) : (
        <WatchHint title="Chi tiết giấc ngủ" what="ngủ sâu, REM, ngủ nhẹ và giờ ngủ dậy" />
      )}
      <div>
        {recent && (
          <AdviceCard
            topic="sleep"
            title="AI đánh giá giấc ngủ và hồi phục"
            scope="14 ngày"
            intro="AI đặt ngủ sâu, REM và nhịp tim khi ngủ cạnh các buổi tập gần đây, rồi đánh giá cơ bắp và hệ thần kinh đã hồi phục chưa, buổi tới nên tập nặng hay nhẹ."
          />
        )}
        <Card
          title="Số giờ mỗi đêm"
          sub={`Trung bình 7 ngày qua: ${weekAverage(entries, 'sleep')} giờ`}
        >
          <LineChart data={pointsOf(entries, (x) => x.sleep).slice(-9)} unit="giờ" />
        </Card>
      </div>
    </div>
  );
}
