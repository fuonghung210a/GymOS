import { useNavigate } from 'react-router';
import { Button, Card } from '@/components/ui';
import { WEEKDAYS } from '@/data/constants';
import { shiftDate, today, weekdayOf } from '@/lib/date';
import { completedSets, findExercise, templateOn } from '@/lib/stats';
import { beginWorkout, isFinished, useData } from '@/store/data';
import { openModal } from '@/store/ui';
import { ScheduleForm } from './ScheduleForm';

const dayName = (date: string) => WEEKDAYS.find(([d]) => d === weekdayOf(date))![1];

/** Hôm nay tập gì: buổi theo lịch, hoặc chọn một giáo án để bắt đầu ngay. */
export function TodayCard() {
  const data = useData();
  const navigate = useNavigate();
  const date = today();
  const planned = templateOn(data, date);
  const trained = new Set(data.workouts.map((w) => w.date));
  const doneToday = trained.has(date);
  const next = [1, 2, 3, 4, 5, 6, 7]
    .map((i) => shiftDate(date, i))
    .find((d) => templateOn(data, d));
  const monday = shiftDate(date, -((weekdayOf(date) + 6) % 7));
  const { draft } = data;

  const start = (id?: string) => {
    beginWorkout(id);
    navigate('/training');
  };

  if (draft)
    return (
      <Card
        panel
        title={draft.name}
        sub={
          isFinished(draft)
            ? 'Đang sửa, chưa lưu'
            : `Đang tập, xong ${completedSets(draft).length}/${draft.sets.filter((s) => !s.warmup).length} set`
        }
      >
        <Button variant="primary" icon="dumbbell" onClick={() => navigate('/training')}>
          {isFinished(draft) ? 'Tiếp tục sửa' : 'Tiếp tục tập'}
        </Button>
      </Card>
    );

  const title = doneToday
    ? 'Hôm nay đã tập xong'
    : planned
      ? planned.name
      : next
        ? 'Hôm nay nghỉ'
        : 'Hôm nay tập gì?';
  const sub =
    planned && !doneToday
      ? planned.ex.map((id) => findExercise(data.exercises, id).name).join(', ')
      : next
        ? `Buổi tiếp theo: ${templateOn(data, next)!.name}, ${dayName(next)}`
        : 'Chọn để bắt đầu ngay, hoặc xếp lịch để lần sau khỏi chọn';

  return (
    <Card
      title={title}
      sub={sub}
      action={
        <button type="button" className="link" onClick={() => openModal(<ScheduleForm />)}>
          {next ? 'Sửa lịch' : 'Xếp lịch tuần'}
        </button>
      }
    >
      {planned && !doneToday && (
        <Button variant="primary" icon="dumbbell" onClick={() => start(planned.id)}>
          Bắt đầu {planned.name}
        </Button>
      )}
      {!planned && !doneToday && (
        <div className="quick-picks">
          {data.templates.map((t) => (
            <button type="button" className="pick strong" key={t.id} onClick={() => start(t.id)}>
              {t.name} <small>{t.ex.length} bài</small>
            </button>
          ))}
          <button type="button" className="pick" onClick={() => start()}>
            Tập tự do
          </button>
        </div>
      )}
      {next && (
        <ol className="week-strip">
          {WEEKDAYS.map(([day, name, short], i) => {
            const d = shiftDate(monday, i);
            const plan = templateOn(data, d);
            const done = trained.has(d);
            const state = done ? 'đã tập' : plan ? plan.name : 'nghỉ';
            return (
              <li
                key={day}
                className={[done && 'done', plan && 'planned', d === date && 'today']
                  .filter(Boolean)
                  .join(' ')}
                aria-label={`${name}: ${state}`}
                title={`${name}: ${state}`}
              >
                <i aria-hidden="true" />
                <span>{short}</span>
                <small aria-hidden="true">{plan?.name ?? ''}</small>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
