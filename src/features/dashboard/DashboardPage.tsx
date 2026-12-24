import { useNavigate } from 'react-router';
import { LineChart } from '@/components/LineChart';
import { MacroPanel } from '@/components/MacroPanel';
import { MusclePanel } from '@/components/MusclePanel';
import { Button, Card, PageHeader, Stat } from '@/components/ui';
import { WeekBanner } from '@/features/insights/WeekBanner';
import { QuickLog } from '@/features/log/QuickLog';
import { CheckIn } from '@/features/recovery/CheckIn';
import { ReadinessCard } from '@/features/recovery/ReadinessCard';
import { TodayCard } from '@/features/schedule/TodayCard';
import { confirmClearLogs } from '@/features/settings/actions';
import { WorkoutList } from '@/features/training/WorkoutList';
import { longToday, today } from '@/lib/date';
import { fmt, money } from '@/lib/format';
import {
  byDateDesc,
  featuredExercise,
  kindOf,
  METRICS,
  nutrientsOn,
  progression,
  trainingSummary,
} from '@/lib/stats';
import { useData } from '@/store/data';
import { setUi } from '@/store/ui';

export function DashboardPage() {
  const data = useData();
  const navigate = useNavigate();
  const date = today();
  const week = trainingSummary(data, 7);
  const eaten = nutrientsOn(data, date);
  const featured = featuredExercise(data);
  const metric = METRICS[kindOf(featured)];
  const points = progression(data.workouts, featured);
  const gain = points.length > 1 ? points[points.length - 1].value - points[0].value : null;

  return (
    <>
      <PageHeader title={longToday()} />
      {data.demo && (
        <div className="banner">
          <p>
            <b>Đang xem dữ liệu minh hoạ.</b> Xoá đi khi bạn muốn ghi dữ liệu của mình.
          </p>
          <Button small onClick={confirmClearLogs}>
            Bắt đầu với dữ liệu trống
          </Button>
        </div>
      )}
      <WeekBanner date={date} />
      <QuickLog date={date} />
      <div className="grid two">
        <div>
          <TodayCard />
          <Card
            title="Đã ăn hôm nay"
            action={
              <button type="button" className="link" onClick={() => navigate('/nutrition')}>
                Nhật ký ăn uống
              </button>
            }
          >
            <MacroPanel total={eaten} goals={data.goals} />
          </Card>
        </div>
        <div>
          <ReadinessCard date={date} brief />
          <Card title="Cơ thể hôm nay" sub="Đổi số nào lưu ngay số đó">
            <CheckIn date={date} />
          </Card>
        </div>
      </div>
      <div className="stats">
        <Stat label="Buổi tập" value={week.workouts.length} hint="7 ngày qua" />
        <Stat label="Set đã xong" value={week.sets.length} hint="7 ngày qua" />
        <Stat label="Tổng tạ nâng" value={fmt(week.volume)} unit="kg" hint="7 ngày qua" />
        <Stat label="Tiền ăn" value={money(eaten.price)} hint="Hôm nay, ước tính" />
      </div>
      <div className="grid two">
        <Card
          title={featured.name}
          sub={metric.label}
          action={
            <button type="button" className="link" onClick={() => navigate('/analytics')}>
              Xem bài khác
            </button>
          }
        >
          <p className="metric">
            {points.length ? fmt(points[points.length - 1].value, 2) : '—'}{' '}
            <small>
              {metric.unit}
              {gain !== null && `, ${gain >= 0 ? '+' : ''}${fmt(gain, 2)} từ ${points[0].label}`}
            </small>
          </p>
          <LineChart data={points} unit={metric.unit} />
        </Card>
        <Card title="Cơ đã tập" sub="Số set trong 7 ngày">
          <MusclePanel volume={week.muscles} />
        </Card>
      </div>
      <Card
        title="Buổi tập gần đây"
        action={
          <button
            type="button"
            className="link"
            onClick={() => {
              setUi({ trainingTab: 'history' });
              navigate('/training');
            }}
          >
            Xem tất cả
          </button>
        }
      >
        <WorkoutList workouts={byDateDesc(data.workouts).slice(0, 3)} />
      </Card>
    </>
  );
}
