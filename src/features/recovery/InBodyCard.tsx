import { useRef, useState } from 'react';
import { Field, FormModal, NumberField } from '@/components/form';
import { LineChart } from '@/components/LineChart';
import { Button, Card, DeleteButton, EditButton, Empty, Tabs } from '@/components/ui';
import { dateLabel, fullDate, today } from '@/lib/date';
import { fmt } from '@/lib/format';
import {
  cleanInbody,
  completeInbody,
  INBODY_METRICS,
  inbodyMismatch,
  previousValue,
  withUnit,
  type InBodyValues,
} from '@/lib/inbody';
import { shrinkPhoto } from '@/lib/photo';
import { byDateAsc } from '@/lib/stats';
import { supabase } from '@/lib/supabase';
import { aiErrorText, readInbodyPhoto } from '@/store/ai';
import { logRecovery, removeItem, restoreInbody, saveItem, useData } from '@/store/data';
import { useSync } from '@/store/sync';
import { closeModal, openModal, toast } from '@/store/ui';
import type { InBody, InBodyMetric } from '@/types';

function InBodyForm({ entry }: { entry?: InBody }) {
  const entries = useData((d) => d.inbody);
  const signedIn = useSync((s) => Boolean(s.email));
  const formRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [values, setValues] = useState<InBodyValues>(entry ?? {});
  // Số AI vừa đọc: dựng lại các ô với giá trị mới.
  const [filled, setFilled] = useState({ round: 0, date: entry?.date ?? today(), values });
  const mismatch = inbodyMismatch(values);

  const current = () =>
    cleanInbody(
      Object.fromEntries(
        [...formRef.current!.querySelectorAll('input')].map((x) => [x.name, x.value]),
      ),
    );

  const readPhoto = async (file: File) => {
    setReading(true);
    try {
      const photo = await shrinkPhoto(file, true).catch(() => null);
      if (!photo) return toast('Không đọc được ảnh này');
      const result = await readInbodyPhoto(photo);
      const count = Object.keys(result.values).length;
      if (!count) return toast('Không thấy số InBody trong ảnh, hãy chụp gần và rõ hơn');
      if (!formRef.current) return;
      const next = { ...current(), ...result.values };
      setValues(next);
      setFilled((f) => ({ round: f.round + 1, date: result.date ?? f.date, values: next }));
      toast(`Đã đọc ${count} chỉ số, bạn so lại với phiếu nhé`);
    } catch (error) {
      toast(aiErrorText(error));
    } finally {
      setReading(false);
    }
  };

  return (
    <FormModal
      title={entry ? `Sửa InBody ${dateLabel(entry.date)}` : 'Nhập kết quả InBody'}
      onSubmit={(v) => {
        if (reading) return toast('Chờ AI đọc xong ảnh đã');
        const next = completeInbody(cleanInbody(v));
        if (!Object.keys(next).length) return toast('Nhập ít nhất một chỉ số');
        const sameDay = entries.find((x) => x.date === v.date && x.id !== entry?.id);
        if (
          sameDay &&
          !confirm(`Ngày ${dateLabel(v.date)} đã có kết quả InBody. Thay bằng số mới?`)
        )
          return;
        // Mỗi ngày một kết quả. Xoá bản cũ để ô bị bỏ trống không giữ lại số cũ.
        for (const old of [entry, sameDay]) if (old) removeItem('inbody', old.id);
        saveItem('inbody', undefined, { date: v.date, ...next });
        const day = useData.getState().recovery.find((x) => x.date === v.date);
        // Không đè cân nặng người dùng tự ghi; số lấy từ chính lần đo đang sửa thì sửa theo.
        const addWeight =
          next.weight !== undefined &&
          next.weight !== day?.weight &&
          (day?.weight === undefined || day.weight === entry?.weight);
        if (addWeight) logRecovery(v.date, { weight: next.weight });
        closeModal();
        toast(addWeight ? 'Đã lưu InBody và cân nặng ngày đó' : 'Đã lưu InBody');
      }}
    >
      {signedIn ? (
        <div className="photo-read">
          <Button icon="camera" disabled={reading} onClick={() => photoRef.current?.click()}>
            {reading ? 'AI đang đọc phiếu…' : 'Chụp phiếu để điền tự động'}
          </Button>
          <p className="footnote">
            Chụp thẳng, đủ sáng, lấy phần có số. Ảnh được gửi tới AI; phiếu thường in tên và mã của
            bạn, hãy che hoặc cắt bỏ nếu không muốn gửi.
          </p>
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Xoá để chọn lại đúng ảnh đó vẫn được.
              e.target.value = '';
              if (file) void readPhoto(file);
            }}
          />
        </div>
      ) : (
        supabase && (
          <p className="footnote photo-read">
            Đăng nhập ở Cài đặt thì có thể chụp phiếu để AI điền giúp.
          </p>
        )
      )}
      <div key={filled.round} ref={formRef} onChange={() => setValues(current())}>
        <Field label="Ngày đo" name="date" type="date" max={today()} defaultValue={filled.date} />
        <div className="form-grid">
          {INBODY_METRICS.map((m) => (
            <NumberField
              key={m.key}
              label={m.unit ? `${m.label} (${m.unit})` : m.label}
              note={m.printed}
              name={m.key}
              min={String(m.min)}
              max={String(m.max)}
              step="any"
              required={false}
              defaultValue={filled.values[m.key] ?? ''}
            />
          ))}
        </div>
      </div>
      {mismatch && (
        <p className="note warn" role="status">
          {mismatch} Bạn xem lại phiếu nhé.
        </p>
      )}
      <p className="footnote">
        Phiếu không có số nào thì bỏ trống. Có cân nặng và một trong hai số mỡ thì app tự tính số
        còn lại.
      </p>
    </FormModal>
  );
}

const signed = (value: number) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmt(Math.abs(value), 1)}`;

function Change({
  entries,
  entry,
  metric,
}: {
  entries: InBody[];
  entry: InBody;
  metric: InBodyMetric;
}) {
  const before = previousValue(entries, entry, metric);
  if (!before) return <small>Lần đo đầu</small>;
  const { better, unit } = INBODY_METRICS.find((m) => m.key === metric)!;
  const diff = Math.round((entry[metric]! - before[metric]!) * 10) / 10;
  const good = better && diff !== 0 && diff > 0 === (better === 'up');
  return (
    <small>
      <span className={good ? 'pos' : ''}>{diff ? withUnit(signed(diff), unit) : 'Không đổi'}</span>{' '}
      so với {dateLabel(before.date)}
    </small>
  );
}

/** Kết quả InBody: lần mới nhất so với lần trước, xu hướng từng chỉ số và lịch sử. */
export function InBodyCard() {
  const entries = byDateAsc(useData((d) => d.inbody));
  const [picked, setPicked] = useState<InBodyMetric>('muscle');
  const latest = entries.at(-1);
  // Chỉ đưa ra những chỉ số đã từng nhập.
  const tracked = INBODY_METRICS.filter((m) => entries.some((x) => x[m.key] !== undefined));
  const metric = tracked.find((m) => m.key === picked) ?? tracked[0];
  const points = metric
    ? entries.flatMap((x) => {
        const value = x[metric.key];
        return value === undefined ? [] : [{ label: dateLabel(x.date), value }];
      })
    : [];

  return (
    <Card
      title="InBody"
      sub={
        latest
          ? `Lần đo gần nhất: ${fullDate(latest.date)}`
          : 'Theo dõi riêng cơ và mỡ, không chỉ cân nặng'
      }
      action={
        <Button small icon="plus" onClick={() => openModal(<InBodyForm />)}>
          Nhập kết quả
        </Button>
      }
    >
      {!latest || !metric ? (
        <Empty>Chưa có kết quả nào. Lần tới đo InBody, bạn nhập số trên phiếu vào đây.</Empty>
      ) : (
        <>
          <div className="stats fluid inbody-now">
            {INBODY_METRICS.filter((m) => latest[m.key] !== undefined).map((m) => (
              <div className="stat" key={m.key}>
                <span>{m.label}</span>
                <strong>
                  {fmt(latest[m.key], 1)} <small>{m.unit}</small>
                </strong>
                <Change entries={entries} entry={latest} metric={m.key} />
              </div>
            ))}
          </div>
          <Tabs
            label="Chỉ số xem xu hướng"
            options={tracked.map((m) => [m.key, m.label] as const)}
            value={metric.key}
            onChange={setPicked}
          />
          {points.length > 1 ? (
            <LineChart data={points.slice(-9)} unit={metric.unit} zoom />
          ) : (
            <p className="muted">Nhập thêm một lần đo nữa để thấy xu hướng.</p>
          )}
          <div className="inbody-history">
            {entries.toReversed().map((x) => (
              <div className="row-item" key={x.id}>
                <div className="grow">
                  <b>{fullDate(x.date)}</b>
                  <small>
                    {INBODY_METRICS.filter((m) => x[m.key] !== undefined)
                      .map((m) => `${m.label} ${withUnit(fmt(x[m.key], 1), m.unit)}`)
                      .join(' · ')}
                  </small>
                </div>
                <EditButton
                  of={`InBody ${dateLabel(x.date)}`}
                  onClick={() => openModal(<InBodyForm entry={x} />)}
                />
                <DeleteButton
                  of={`InBody ${dateLabel(x.date)}`}
                  onClick={() => {
                    removeItem('inbody', x.id);
                    toast(`Đã xoá InBody ${dateLabel(x.date)}`, () => restoreInbody(x));
                  }}
                />
              </div>
            ))}
          </div>
          <p className="footnote">
            Nên đo cùng một máy, cùng giờ, trước khi ăn và tập. Uống nhiều nước hay vừa tập xong đều
            làm số lệch, nên nhìn xu hướng nhiều lần đo hơn là một lần.
          </p>
        </>
      )}
    </Card>
  );
}
