import { Card } from '@/components/ui';
import { dateLabel } from '@/lib/date';
import { byDateAsc } from '@/lib/stats';
import { useData } from '@/store/data';
import type { Night } from '@/types';

const STAGES = [
  ['deep', 'Ngủ sâu', 'cơ thể hồi phục'],
  ['rem', 'REM', 'hay mơ, giúp ghi nhớ'],
  ['core', 'Ngủ nhẹ', 'còn gọi là Core'],
  ['awake', 'Thức giữa đêm', ''],
] as const;

/** 95 → "1h35". */
const time = (minutes: number) =>
  minutes < 60
    ? `${minutes} phút`
    : `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;

const lengthOf = (night: Night) => STAGES.reduce((sum, [key]) => sum + (night[key] ?? 0), 0);

/** Giai đoạn ngủ và nhịp tim khi ngủ, lấy từ Apple Health. */
export function SleepCard() {
  const nights = byDateAsc(useData((d) => d.recovery)).flatMap(({ date, night }) =>
    night ? [{ date, night }] : [],
  );
  const latest = nights.at(-1);
  if (!latest) return null;

  const recent = nights.slice(-7).toReversed();
  const staged = recent.some((x) => x.night.deep !== undefined);
  const longest = Math.max(...recent.map((x) => lengthOf(x.night)));
  const { night } = latest;
  const asleep = lengthOf(night) - (night.awake ?? 0);

  return (
    <Card
      title="Chi tiết giấc ngủ"
      sub={`Đêm gần nhất, ngày ${dateLabel(latest.date)}: ngủ ${night.from}, dậy ${night.to}`}
    >
      <div className="stats fluid">
        {STAGES.filter(([key]) => night[key] !== undefined).map(([key, label, hint]) => (
          <div className="stat" key={key}>
            <span>
              <i className={`stage-dot stage-${key}`} /> {label}
            </span>
            <strong>{time(night[key]!)}</strong>
            <small>
              {key !== 'awake' && `${Math.round((night[key]! / asleep) * 100)}%, `}
              {hint}
            </small>
          </div>
        ))}
        {night.hr !== undefined && (
          <div className="stat">
            <span>Nhịp tim khi ngủ</span>
            <strong>
              {night.hr} <small>nhịp/phút</small>
            </strong>
            <small>Thấp nhất {night.hrMin}</small>
          </div>
        )}
      </div>
      {staged && (
        <div className="nights">
          {recent.map(({ date, night: n }) => (
            <div className="night" key={date}>
              <span>{dateLabel(date)}</span>
              <div className="night-bar">
                {STAGES.map(([key, label]) =>
                  n[key] ? (
                    <i
                      key={key}
                      className={`stage-${key}`}
                      style={{ width: `${(n[key] / longest) * 100}%` }}
                      title={`${label} ${time(n[key])}`}
                    />
                  ) : null,
                )}
              </div>
              <small>
                {n.from}–{n.to}
              </small>
            </div>
          ))}
        </div>
      )}
      <p className="footnote">
        Đồng hồ đoán các giai đoạn ngủ qua cử động và nhịp tim nên chỉ gần đúng; nhìn xu hướng nhiều
        đêm hơn là một đêm.
      </p>
    </Card>
  );
}
