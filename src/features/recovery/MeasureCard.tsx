import { useState } from 'react';
import { Field, FormModal, NumberField } from '@/components/form';
import { LineChart } from '@/components/LineChart';
import { Button, Card, DeleteButton, EditButton, Empty, Tabs } from '@/components/ui';
import { dateLabel, today } from '@/lib/date';
import { fmt, num } from '@/lib/format';
import { byDateAsc } from '@/lib/stats';
import { removeItem, saveItem, useData } from '@/store/data';
import { closeModal, openModal, toast } from '@/store/ui';
import type { Measure } from '@/types';

type Part = 'waist' | 'chest' | 'arm' | 'thigh';
const PARTS: [Part, string][] = [
  ['waist', 'Eo'],
  ['chest', 'Ngực'],
  ['arm', 'Bắp tay'],
  ['thigh', 'Đùi'],
];

function MeasureForm({ entry }: { entry?: Measure }) {
  const entries = useData((d) => d.measures);
  const current = entry ?? entries.find((x) => x.date === today());
  return (
    <FormModal
      title="Ghi số đo"
      onSubmit={(v) => {
        const values = {
          waist: num(v.waist),
          chest: num(v.chest),
          arm: num(v.arm),
          thigh: num(v.thigh),
        };
        if (!Object.values(values).some(Boolean)) return toast('Nhập ít nhất một số đo');
        // Mỗi ngày một bản ghi, giống nhật ký phục hồi.
        const sameDay = entries.find((x) => x.date === v.date);
        if (entry && sameDay && sameDay.id !== entry.id) removeItem('measures', entry.id);
        saveItem('measures', sameDay?.id ?? entry?.id, { date: v.date, ...values });
        closeModal();
        toast('Đã lưu số đo');
      }}
    >
      <Field
        label="Ngày"
        name="date"
        type="date"
        max={today()}
        defaultValue={current?.date ?? today()}
      />
      <div className="form-grid">
        {PARTS.map(([part, label]) => (
          <NumberField
            key={part}
            label={`${label} (cm)`}
            name={part}
            max="300"
            required={false}
            defaultValue={current?.[part] || ''}
          />
        ))}
      </div>
      <p className="footnote">
        Bỏ trống phần không đo. Nên đo cùng một vị trí, vào buổi sáng trước khi ăn.
      </p>
    </FormModal>
  );
}

export function MeasureCard() {
  const entries = byDateAsc(useData((d) => d.measures));
  const [part, setPart] = useState<Part>('waist');
  const points = entries
    .filter((x) => x[part] > 0)
    .map((x) => ({ label: dateLabel(x.date), value: x[part] }));
  const change = points.length > 1 ? points[points.length - 1].value - points[0].value : null;

  return (
    <Card
      title="Số đo cơ thể"
      sub="Thấy thay đổi cả khi cân nặng đứng yên"
      action={
        <Button small icon="plus" onClick={() => openModal(<MeasureForm />)}>
          Ghi số đo
        </Button>
      }
    >
      {!entries.length && <Empty>Chưa có số đo nào.</Empty>}
      {entries.length > 0 && (
        <>
          <Tabs options={PARTS} value={part} onChange={setPart} />
          {points.length ? (
            <>
              <div className="between">
                <span className="metric">{fmt(points[points.length - 1].value, 1)} cm</span>
                {change !== null && (
                  <span className="muted">
                    {change > 0 && '+'}
                    {fmt(change, 1)} cm từ lần đầu
                  </span>
                )}
              </div>
              <LineChart data={points.slice(-9)} unit="cm" zoom />
            </>
          ) : (
            <Empty>Chưa đo phần này.</Empty>
          )}
          {entries
            .toReversed()
            .slice(0, 10)
            .map((x) => (
              <div className="row-item" key={x.id}>
                <div className="grow">
                  <b>{dateLabel(x.date)}</b>
                  <small>
                    {PARTS.filter(([p]) => x[p] > 0)
                      .map(([p, label]) => `${label} ${fmt(x[p], 1)}`)
                      .join(' · ')}{' '}
                    cm
                  </small>
                </div>
                <EditButton
                  of={`số đo ${dateLabel(x.date)}`}
                  onClick={() => openModal(<MeasureForm entry={x} />)}
                />
                <DeleteButton
                  of={`số đo ${dateLabel(x.date)}`}
                  onClick={() => {
                    if (confirm(`Xoá số đo ngày ${dateLabel(x.date)}?`))
                      removeItem('measures', x.id);
                  }}
                />
              </div>
            ))}
        </>
      )}
    </Card>
  );
}
