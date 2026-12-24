import { useState } from 'react';
import { Scale, Stepper } from '@/components/form';
import { Icon } from '@/components/Icon';
import { ENERGY_LEVELS, levelOf } from '@/data/constants';
import { fmt } from '@/lib/format';
import { VITAL_LIMITS } from '@/lib/quickLog';
import { sorenessText } from '@/lib/readiness';
import { byDateDesc } from '@/lib/stats';
import { logRecovery, useData } from '@/store/data';
import type { RecoveryMetric } from '@/types';
import { SorenessPicker } from './SorenessPicker';

/**
 * Ghi cơ thể của một ngày ngay trên trang; đổi số nào lưu số đó, không cần nút Lưu. Năng lượng và
 * đau mỏi không bắt buộc nên để gọn lại: mức phục hồi đã tính được từ giấc ngủ.
 */
export function CheckIn({ date }: { date: string }) {
  const entries = useData((d) => d.recovery);
  const [open, setOpen] = useState(false);
  const entry = entries.find((x) => x.date === date);
  const last = (key: RecoveryMetric) =>
    byDateDesc(entries).find((x) => x.date < date && x[key] !== undefined)?.[key];
  const save = (key: RecoveryMetric) => (value: number) => void logRecovery(date, { [key]: value });
  /** Chưa ghi thì cho ghi lại đúng số lần trước bằng một chạm. */
  const repeat = (key: RecoveryMetric, unit: string) => {
    const value = last(key);
    if (entry?.[key] !== undefined || value === undefined) return null;
    return (
      <button type="button" className="link" onClick={() => save(key)(value)}>
        Như lần trước, {fmt(value, 1)} {unit}
      </button>
    );
  };

  const sore = sorenessText(entry);
  const felt = [
    entry?.energy !== undefined &&
      `năng lượng ${levelOf(ENERGY_LEVELS, entry.energy).name.toLowerCase()}`,
    sore && `đau mỏi ${sore.toLowerCase()}`,
  ].filter(Boolean);

  return (
    <div className="check-in">
      <Stepper
        label="Cân nặng (kg)"
        value={entry?.weight}
        fallback={last('weight') ?? 60}
        step={0.1}
        min={VITAL_LIMITS.weight[0]}
        max={VITAL_LIMITS.weight[1]}
        hint={repeat('weight', 'kg')}
        onChange={save('weight')}
      />
      <Stepper
        label="Ngủ (giờ)"
        value={entry?.sleep}
        fallback={last('sleep') ?? 7}
        step={0.5}
        min={VITAL_LIMITS.sleep[0]}
        max={VITAL_LIMITS.sleep[1]}
        hint={
          entry?.sleep !== undefined && entry.sleep === entry.sleepAuto ? (
            <small>Lấy từ Apple Health</small>
          ) : (
            repeat('sleep', 'giờ')
          )
        }
        onChange={save('sleep')}
      />
      <div className="feelings">
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name={open ? 'up' : 'down'} />
          {felt.length
            ? `Cảm nhận: ${felt.join(', ')}`
            : 'Chấm năng lượng, đau mỏi từng nhóm cơ (không bắt buộc)'}
        </button>
        {open && (
          <div className="feelings-scales">
            <Scale
              label="Năng lượng"
              hint="Lúc này bạn thấy người thế nào?"
              levels={ENERGY_LEVELS}
              value={entry?.energy}
              max={10}
              onChange={save('energy')}
            />
            <SorenessPicker
              date={date}
              soreness={entry?.soreness}
              soreMuscles={entry?.soreMuscles}
              onChange={(patch) => logRecovery(date, patch)}
            />
            {felt.length > 0 && (
              <button
                type="button"
                className="link"
                onClick={() =>
                  logRecovery(date, {
                    energy: undefined,
                    soreness: undefined,
                    soreMuscles: undefined,
                  })
                }
              >
                Bỏ hết cảm nhận đã chấm
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
