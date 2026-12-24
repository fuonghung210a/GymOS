import { useState } from 'react';
import { Scale } from '@/components/form';
import { Icon } from '@/components/Icon';
import { MUSCLE_GROUPS, SORENESS_LEVELS } from '@/data/constants';
import { today } from '@/lib/date';
import { trainedMuscles, WHOLE_BODY } from '@/lib/readiness';
import { stillSore } from '@/lib/soreness';
import { useData } from '@/store/data';
import type { RecoveryEntry } from '@/types';

type Soreness = Pick<RecoveryEntry, 'soreness' | 'soreMuscles'>;

/** Tập cách đây mấy ngày, tính từ hôm nay hoặc từ ngày cũ đang ghi bù. */
const WHEN = ['hôm nay', 'hôm qua', 'hôm kia'];
const WHEN_PAST = ['hôm đó', 'hôm trước', 'hai hôm trước'];

interface SorenessPickerProps extends Soreness {
  /** Ngày đang ghi, để đưa các nhóm cơ mới tập lên trước. */
  date: string;
  onChange: (patch: Soreness) => void;
}

/** Chọn nhóm cơ rồi chấm mức đau mỏi của riêng nhóm đó; "Toàn thân" là mức chung cả người. */
export function SorenessPicker({ date, soreness, soreMuscles, onChange }: SorenessPickerProps) {
  const workouts = useData((d) => d.workouts);
  const exercises = useData((d) => d.exercises);
  const recovery = useData((d) => d.recovery);
  const trained = trainedMuscles({ workouts, exercises }, date);
  const [group, setGroup] = useState<string | undefined>(trained[0]?.group);
  const [all, setAll] = useState(!trained.length);

  const valueOf = (name: string) => (name === WHOLE_BODY ? soreness : soreMuscles?.[name]);
  const set = (name: string, value: number | undefined) => {
    if (name === WHOLE_BODY) return onChange({ soreness: value });
    const { [name]: _old, ...rest } = soreMuscles ?? {};
    const next = value === undefined ? rest : { ...rest, [name]: value };
    onChange({ soreMuscles: Object.keys(next).length ? next : undefined });
  };

  const when = date === today() ? WHEN : WHEN_PAST;
  // Còn đau từ lần chấm trước thì hỏi tiếp, để biết nhóm đó mấy ngày mới hết.
  const still = stillSore(recovery, date).filter((x) => !trained.some((t) => t.group === x.group));
  const recent = [...trained, ...still].map((x) => x.group);
  const others = [...MUSCLE_GROUPS, WHOLE_BODY].filter((x) => !recent.includes(x));
  const shown = [
    ...recent,
    ...others.filter((x) => all || x === group || valueOf(x) !== undefined),
  ];
  const value = group === undefined ? undefined : valueOf(group);

  return (
    <div className="soreness">
      <div className="stepper-label">
        <span>Đau mỏi theo nhóm cơ</span>
      </div>
      <div className="quick-picks" role="group" aria-label="Nhóm cơ">
        {shown.map((name) => {
          const score = valueOf(name);
          const ago = trained.find((x) => x.group === name)?.ago;
          const before = still.find((x) => x.group === name);
          const note =
            score !== undefined
              ? `${score}/10`
              : ago !== undefined
                ? `tập ${when[ago]}`
                : before && `${when[before.ago]} ${before.score}/10`;
          return (
            <button
              key={name}
              type="button"
              className="pick"
              aria-pressed={name === group}
              onClick={() => setGroup(name)}
            >
              {name} {note && <small>{note}</small>}
            </button>
          );
        })}
        {!all && (
          <button type="button" className="pick plain" onClick={() => setAll(true)}>
            <Icon name="plus" /> Nhóm cơ khác
          </button>
        )}
      </div>
      {group && (
        <Scale
          label={group}
          hint={
            group === WHOLE_BODY ? 'Cả người ê, đau tới mức nào?' : 'Cơ này ê, đau tới mức nào?'
          }
          levels={SORENESS_LEVELS}
          value={value}
          max={10}
          onChange={(v) => set(group, v === value ? undefined : v)}
        />
      )}
      {group && value !== undefined && (
        <button type="button" className="link" onClick={() => set(group, undefined)}>
          Bỏ chấm {group.toLowerCase()}
        </button>
      )}
    </div>
  );
}
