import { useRef, useState } from 'react';
import { LineChart } from '@/components/LineChart';
import { Card } from '@/components/ui';
import { dateLabel, dateStr, shiftDate, today } from '@/lib/date';
import { byDateAsc } from '@/lib/stats';
import { useData } from '@/store/data';
import type { AppData, HeartDay } from '@/types';
import { pointsOf } from './series';
import { WatchHint } from './WatchHint';

interface Band {
  kind: 'sleep' | 'workout';
  /** Giờ trong ngày, 0–24. */
  from: number;
  to: number;
}

const hourOf = (clock: string) => {
  const [hour, minute] = clock.split(':').map(Number);
  return hour + minute / 60;
};

/** Lúc ngủ và lúc tập trong ngày, để hiểu vì sao nhịp tim thấp hay cao. */
function bandsOf(data: Pick<AppData, 'recovery' | 'workouts'>, date: string): Band[] {
  const bands: Band[] = [];
  const nightOf = (day: string) => data.recovery.find((x) => x.date === day)?.night;
  const last = nightOf(date);
  if (last) {
    const [from, to] = [hourOf(last.from), hourOf(last.to)];
    bands.push({ kind: 'sleep', from: from > to ? 0 : from, to });
  }
  // Đi ngủ trước nửa đêm thì phần đó thuộc giấc của ngày hôm sau.
  const next = nightOf(shiftDate(date, 1));
  if (next && hourOf(next.from) > hourOf(next.to))
    bands.push({ kind: 'sleep', from: hourOf(next.from), to: 24 });

  const midnight = Date.parse(`${date}T00:00:00+07:00`);
  for (const { started, duration } of data.workouts) {
    if (!started || !duration || dateStr(new Date(started)) !== date) continue;
    const from = (started - midnight) / 3_600_000;
    bands.push({ kind: 'workout', from, to: Math.min(24, from + duration / 60) });
  }
  return bands;
}

const range = ([low, high]: [number, number]) => (low === high ? `${low}` : `${low}–${high}`);
const percent = (value: number) => `${value * 100}%`;

/** Mỗi giờ một cột, từ nhịp thấp nhất tới cao nhất đo được trong giờ đó. */
function DayChart({ day, bands }: { day: HeartDay; bands: Band[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const base = Math.floor((day.min - 5) / 20) * 20;
  const top = Math.max(base + 60, Math.ceil((day.max + 1) / 20) * 20);
  const step = top - base > 100 ? 40 : 20;
  const lines = [];
  for (let v = Math.ceil(base / step) * step; v <= top; v += step) lines.push(v);
  const y = (value: number) => percent((value - base) / (top - base));
  const shown = picked === null ? null : day.hours[picked];

  return (
    <>
      <p className="heart-read" aria-live="polite">
        {shown ? (
          <>
            <b>
              {picked}–{picked! + 1} giờ
            </b>{' '}
            {range(shown)} nhịp/phút
          </>
        ) : (
          'Chạm vào một cột để xem giờ đó'
        )}
      </p>
      <div className="heart-chart">
        {bands.map((x) => (
          <span
            key={`${x.kind}${x.from}`}
            className={`heart-band ${x.kind}`}
            style={{ left: percent(x.from / 24), width: percent((x.to - x.from) / 24) }}
          />
        ))}
        {lines.map((v) => (
          <span key={v} className="heart-line" style={{ bottom: y(v) }}>
            <small>{v}</small>
          </span>
        ))}
        <div className="heart-hours">
          {day.hours.map((x, hour) =>
            x ? (
              <button
                key={hour}
                type="button"
                aria-label={`${hour} giờ: ${range(x)} nhịp mỗi phút`}
                aria-pressed={picked === hour}
                onClick={() => setPicked(hour)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(hour)}
              >
                <i
                  style={{
                    bottom: y(x[0]),
                    height: `max(6px, ${percent((x[1] - x[0]) / (top - base))})`,
                  }}
                />
              </button>
            ) : (
              <span key={hour} />
            ),
          )}
        </div>
      </div>
      <div className="heart-axis" aria-hidden="true">
        {[0, 6, 12, 18, 24].map((h) => (
          <small key={h} style={{ left: percent(h / 24) }}>
            {h}h
          </small>
        ))}
      </div>
      {bands.length > 0 && (
        <p className="heart-key">
          {bands.some((x) => x.kind === 'sleep') && (
            <span>
              <i className="sleep" /> Đang ngủ
            </span>
          )}
          {bands.some((x) => x.kind === 'workout') && (
            <span>
              <i className="workout" /> Buổi tập
            </span>
          )}
        </p>
      )}
    </>
  );
}

/** Nhịp tim từ Apple Health: từng giờ của một ngày, so các ngày, và lúc ngủ. */
export function HeartView() {
  const recovery = useData((d) => d.recovery);
  const workouts = useData((d) => d.workouts);
  const top = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const days = byDateAsc(recovery)
    .flatMap(({ date, heart }) => (heart ? [{ date, heart }] : []))
    .slice(-7);
  const shown = days.find((x) => x.date === picked) ?? days.at(-1);
  const asleep = pointsOf(byDateAsc(recovery), (x) => x.night?.hr).slice(-9);
  if (!shown) return <WatchHint title="Nhịp tim trong ngày" what="nhịp tim từng giờ" />;

  const { date, heart } = shown;
  const low = Math.min(...days.map((x) => x.heart.min));
  const high = Math.max(...days.map((x) => x.heart.max));
  const x = (value: number) => (value - low) / Math.max(1, high - low);
  const hourWith = (value: number, end: 0 | 1) => heart.hours.findIndex((h) => h?.[end] === value);

  return (
    <>
      <Card
        title="Nhịp tim trong ngày"
        sub={`${date === today() ? 'Hôm nay' : 'Ngày'} ${dateLabel(date)}, nhịp mỗi phút`}
      >
        <div ref={top} className="heart-stats">
          <div className="stat">
            <span>Thấp nhất</span>
            <strong>{heart.min}</strong>
            <small>lúc {hourWith(heart.min, 0)} giờ</small>
          </div>
          <div className="stat">
            <span>Trung bình</span>
            <strong>{heart.avg}</strong>
            <small>cả ngày</small>
          </div>
          <div className="stat">
            <span>Cao nhất</span>
            <strong>{heart.max}</strong>
            <small>lúc {hourWith(heart.max, 1)} giờ</small>
          </div>
        </div>
        <DayChart key={date} day={heart} bands={bandsOf({ recovery, workouts }, date)} />
      </Card>
      <div className="grid equal">
        {days.length > 1 && (
          <Card title="So các ngày" sub="Chạm vào một ngày để xem từng giờ">
            <div className="heart-days">
              {days.toReversed().map((d) => (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={d.date === date}
                  onClick={() => {
                    setPicked(d.date);
                    top.current?.scrollIntoView({ block: 'nearest' });
                  }}
                >
                  <span>{dateLabel(d.date)}</span>
                  <span className="heart-range">
                    <i
                      style={{
                        left: percent(x(d.heart.min)),
                        width: percent(x(d.heart.max) - x(d.heart.min)),
                      }}
                    />
                    <b style={{ left: percent(x(d.heart.avg)) }} />
                  </span>
                  <small>
                    {d.heart.min}–{d.heart.max}
                  </small>
                </button>
              ))}
            </div>
            <p className="footnote">
              Thanh đỏ là từ thấp nhất tới cao nhất, vạch đứng là trung bình.
            </p>
          </Card>
        )}
        {asleep.length > 1 && (
          <Card title="Nhịp tim khi ngủ" sub="Trung bình mỗi đêm">
            <LineChart data={asleep} unit="nhịp/phút" zoom />
            <p className="footnote">
              Cao hơn mức thường ngày của bạn có thể do tập nặng, thiếu ngủ, rượu bia hoặc sắp ốm.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}
