import { useNavigate } from 'react-router';
import { Button } from '@/components/ui';
import { weekdayOf } from '@/lib/date';
import { fmt } from '@/lib/format';
import { latestWeek, liftCounts, weekOf } from '@/lib/week';
import { useData } from '@/store/data';

/** Nhắc xem tổng kết ở trang Hôm nay, chỉ vào Chủ nhật và thứ Hai. */
export function WeekBanner({ date }: { date: string }) {
  const data = useData();
  const navigate = useNavigate();
  if (data.demo || ![0, 1].includes(weekdayOf(date))) return null;
  const week = weekOf(data, latestWeek(date), date);
  if (week.empty) return null;
  const said = [
    `${week.workouts}${week.planned ? `/${week.planned}` : ''} buổi tập`,
    liftCounts(week),
    week.food && `đạm ${fmt(week.food.protein)}g mỗi ngày`,
  ].filter(Boolean);
  return (
    <div className="banner week-banner">
      <p>
        <b>Tổng kết {week.finished ? 'tuần vừa rồi' : 'tuần này'}:</b> {said.join(', ')}.
      </p>
      <Button small onClick={() => navigate('/insights/week')}>
        Xem tổng kết
      </Button>
    </div>
  );
}
