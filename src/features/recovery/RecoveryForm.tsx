import { useState } from 'react';
import { Field, FormModal, NumberField, Scale } from '@/components/form';
import { ENERGY_LEVELS } from '@/data/constants';
import { dateLabel, shiftDate, today } from '@/lib/date';
import { num } from '@/lib/format';
import { logRecovery, removeItem, saveItem, useData } from '@/store/data';
import { closeModal, toast } from '@/store/ui';
import type { RecoveryEntry, RecoveryValues } from '@/types';
import { SorenessPicker } from './SorenessPicker';

const PARTS: ['weight' | 'sleep', string, string][] = [
  ['weight', 'Cân nặng (kg)', '500'],
  ['sleep', 'Giấc ngủ (giờ)', '24'],
];
/** Sửa một ngày cũ hoặc ghi bù; hôm nay thì ghi ngay trên trang. */
export function RecoveryForm({ entry }: { entry?: RecoveryEntry }) {
  const entries = useData((d) => d.recovery);
  const [energy, setEnergy] = useState(entry?.energy);
  const [sore, setSore] = useState({
    soreness: entry?.soreness,
    soreMuscles: entry?.soreMuscles,
  });
  const [date, setDate] = useState(entry?.date ?? shiftDate(today(), -1));
  return (
    <FormModal
      title={entry ? `Sửa ngày ${dateLabel(entry.date)}` : 'Ghi bù ngày khác'}
      onSubmit={(v) => {
        const values: RecoveryValues = {};
        for (const [key] of PARTS) if (v[key]) values[key] = num(v[key]);
        if (energy !== undefined) values.energy = energy;
        if (sore.soreness !== undefined) values.soreness = sore.soreness;
        if (sore.soreMuscles) values.soreMuscles = sore.soreMuscles;
        if (!Object.keys(values).length) return toast('Nhập ít nhất một số');
        // Mỗi ngày một bản ghi: ngày đã có thì cập nhật bản ghi đó.
        const sameDay = entries.find((x) => x.date === v.date);
        if (entry) removeItem('recovery', entry.id);
        if (sameDay && sameDay.id !== entry?.id)
          logRecovery(v.date, {
            ...values,
            // Nhóm cơ đã chấm hôm đó mà lần này không chấm lại thì giữ.
            ...(sore.soreMuscles && {
              soreMuscles: { ...sameDay.soreMuscles, ...sore.soreMuscles },
            }),
          });
        else
          saveItem('recovery', undefined, {
            date: v.date,
            ...values,
            // Giữ lại để số lấy từ Apple Health không ghi đè lên chỗ vừa sửa hoặc xoá.
            ...(entry?.date === v.date && {
              sleepAuto: entry.sleepAuto,
              night: entry.night,
              heart: entry.heart,
            }),
          });
        closeModal();
        toast('Đã lưu nhật ký');
      }}
    >
      <Field
        label="Ngày"
        name="date"
        type="date"
        max={today()}
        defaultValue={date}
        onChange={(e) => setDate(e.target.value || date)}
      />
      <div className="form-grid">
        {PARTS.map(([key, label, max]) => (
          <NumberField
            key={key}
            label={label}
            name={key}
            min={key === 'weight' ? '1' : '0'}
            max={max}
            step="any"
            required={false}
            defaultValue={entry?.[key] ?? ''}
          />
        ))}
      </div>
      <div className="check-in">
        <Scale
          label="Năng lượng"
          hint="Hôm đó bạn thấy người thế nào?"
          levels={ENERGY_LEVELS}
          value={energy}
          max={10}
          onChange={(v) => setEnergy(v === energy ? undefined : v)}
        />
        {/* Đổi ngày thì chọn lại nhóm cơ mới tập theo ngày đó. */}
        <SorenessPicker
          key={date}
          date={date}
          {...sore}
          onChange={(patch) => setSore((old) => ({ ...old, ...patch }))}
        />
      </div>
      <p className="footnote">Phần nào không nhớ thì bỏ trống. Bấm lại số đang chọn để bỏ chọn.</p>
    </FormModal>
  );
}
