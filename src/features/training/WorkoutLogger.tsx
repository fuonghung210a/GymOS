import { useEffect, useRef, useState } from 'react';
import { NumberInput, Scale, Stepper } from '@/components/form';
import { Icon } from '@/components/Icon';
import { Plates } from '@/components/Plates';
import { Button, Empty, IconButton, PageHeader, ProgressBar } from '@/components/ui';
import { dateLabel } from '@/lib/date';
import { fmt } from '@/lib/format';
import {
  bestOf,
  completedSets,
  defaultPlan,
  findExercise,
  isWaiting,
  kindOf,
  METRICS,
  planLabel,
  previousNote,
  previousSets,
  previousWarmups,
  rirLabel,
  setLabel,
  suggestDecrease,
  suggestIncrease,
  volume,
} from '@/lib/stats';
import {
  addDraftSet,
  addWarmup,
  cancelDraft,
  changeDraftSet,
  isFinished,
  MAX_SECONDS,
  removeDraftSet,
  SET_LIMITS,
  setDraftNote,
  swapDraftExercise,
  toggleDraftSet,
  toggleWarmup,
  useData,
  type SetField,
} from '@/store/data';
import { beatsAll, isAssisted, loadLabel } from '@/lib/load';
import { usePrefs } from '@/store/prefs';
import { useWakeLock } from '@/lib/useWakeLock';
import { openModal, startRest, toast } from '@/store/ui';
import type { Exercise, Workout, WorkoutSet } from '@/types';
import { AddDraftExerciseForm, FinishWorkoutForm } from './forms';
import { RestStarter } from './RestTimer';
import { openWorkoutText } from './WorkoutTextForm';

const SET_FIELDS: SetField[] = ['weight', 'reps', 'rir'];

/** Bước tăng giảm theo dụng cụ: tạ đòn thêm cặp bánh nhỏ, tạ đơn nhảy từng 1 kg. */
const weightStep = (equipment?: string) => (equipment === 'Tạ đơn' ? 1 : 2.5);

/** Ghi set đang tập: số to, nút − và +, một nút hoàn thành. */
function CurrentSet({
  set,
  index,
  name,
  exercise,
  onDone,
}: {
  set: WorkoutSet;
  index: number;
  name: string;
  exercise: Exercise;
  onDone: () => void;
}) {
  const change = (key: SetField) => (value: number) =>
    void changeDraftSet(index, key, String(value));
  return (
    <div className="current-set">
      <div className="current-steppers">
        <Stepper
          label={loadLabel(exercise)}
          value={set.weight}
          step={weightStep(exercise.equipment)}
          min={SET_LIMITS.weight.min}
          max={SET_LIMITS.weight.max}
          onChange={change('weight')}
        />
        <Stepper
          label={set.time ? 'Giây' : 'Reps'}
          value={set.reps}
          step={set.time ? 5 : 1}
          min={SET_LIMITS.reps.min}
          max={set.time ? MAX_SECONDS : SET_LIMITS.reps.max}
          onChange={change('reps')}
        />
      </div>
      {exercise.equipment === 'Tạ đòn' && set.weight > 0 && <Plates weight={set.weight} />}
      {!set.warmup && (
        <Scale
          label="RIR (sức còn dư)"
          hint={
            set.rir
              ? `Dừng khi vẫn còn sức làm thêm khoảng ${set.rir} reps`
              : 'Làm tới khi không lên nổi thêm rep nào'
          }
          value={set.rir}
          max={5}
          onChange={change('rir')}
        />
      )}
      <Button
        variant="primary"
        icon="check"
        onClick={() => {
          // iOS không tự rời ô nhập khi bấm nút: ghi nốt số đang gõ dở.
          (document.activeElement as HTMLElement | null)?.blur();
          onDone();
        }}
      >
        Xong {name}
      </Button>
    </div>
  );
}

function ExerciseCard({
  draft,
  exerciseId,
  open,
  onToggle,
  onSetDone,
  onSwap,
}: {
  draft: Workout;
  exerciseId: string;
  open: boolean;
  onToggle: () => void;
  onSetDone: () => void;
  onSwap: (id: string) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const wasOpen = useRef(open);
  const exercises = useData((d) => d.exercises);
  const allWorkouts = useData((d) => d.workouts);
  // Khi sửa buổi cũ, không so buổi đó với chính nó.
  const workouts = allWorkouts.filter((w) => w.id !== draft.id && w.date <= draft.date);
  const exercise = findExercise(exercises, exerciseId);
  const kind = kindOf(exercise);
  const plan = draft.plan?.[exerciseId] ?? defaultPlan(exercise);
  const previous = previousSets(workouts, exerciseId);
  const oldWarmups = previousWarmups(workouts, exerciseId);
  const nextWeight = isFinished(draft)
    ? undefined
    : suggestIncrease(previous, plan, exercise)?.next;
  const lowerWeight = isFinished(draft)
    ? undefined
    : suggestDecrease(workouts, plan, exercise)?.next;
  const loadText = (kg = 0) => `${isAssisted(exercise) ? 'trợ lực ' : ''}${fmt(kg, 2)} kg`;
  const tryText = loadText(nextWeight);
  const rows = draft.sets
    .map((set, index) => ({ set, index }))
    .filter((r) => r.set.ex === exerciseId);
  const warmups = rows.filter((r) => r.set.warmup).length;
  const lastNote = previousNote(workouts, exerciseId);
  const inDraft = new Set(draft.sets.map((s) => s.ex));
  const alternatives =
    !draft.past && rows.some((r) => r.set.done)
      ? []
      : (draft.swaps?.find((group) => group.includes(exerciseId)) ?? [])
          .map((id) => findExercise(exercises, id))
          .filter((e) => e.id && !e.hidden && !inDraft.has(e.id));

  const live = !isFinished(draft);
  const current = live ? rows.findIndex((r) => isWaiting(draft.sets, r.set)) : -1;
  const working = rows.filter((r) => !r.set.warmup);
  const canWarmUp =
    kind === 'weight' && working.length > 0 && (!live || !working.some((r) => r.set.done));
  const doneCount = working.filter((r) => r.set.done).length;
  // Set khởi động đứng trước, không đánh số chung với set chính.
  const nameOf = (row: number) =>
    rows[row].set.warmup ? `khởi động ${row + 1}` : `set ${row - warmups + 1}`;

  useEffect(() => {
    // Xong một bài thì bài kế tiếp tự mở: cuộn tới nó.
    if (open && !wasOpen.current && live)
      ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    wasOpen.current = open;
  }, [open, live]);

  const tick = (index: number, done: boolean) => {
    toggleDraftSet(index, done);
    if (!done || isFinished(draft)) return;
    // Đọc lại từ store: số có thể vừa đổi ngay trước khi bấm.
    const saved = useData.getState().draft!;
    const { warmup } = saved.sets[index];
    startRest(warmup ? Math.min(60, plan.rest) : plan.rest);
    onSetDone();
    if (warmup) return;
    if (kind === 'bodyweight') {
      const same = (x: WorkoutSet) => x.ex === exerciseId;
      const earlier = workouts.flatMap(completedSets).filter(same);
      const others = saved.sets.filter((x, i) => i !== index && x.done && !x.warmup && same(x));
      if (earlier.length && beatsAll(saved.sets[index], [...earlier, ...others], exercise))
        toast(`Kỷ lục mới: ${exercise.name} ${setLabel(saved.sets[index])}!`);
      return;
    }
    const before = bestOf(workouts.flatMap(completedSets), exercise);
    const today = bestOf(
      saved.sets.filter((x, i) => i !== index && x.done && !x.warmup),
      exercise,
    );
    const value = bestOf([saved.sets[index]], exercise);
    if (before > 0 && value > Math.max(before, today))
      toast(`Kỷ lục mới: ${exercise.name} ${fmt(value, 2)} ${METRICS[kind].unit}!`);
  };

  const summary = working
    .filter((r) => r.set.done)
    .map((r) => setLabel(r.set))
    .join(', ');

  return (
    <section
      ref={ref}
      className={['exercise', open && 'open', doneCount === working.length && 'complete']
        .filter(Boolean)
        .join(' ')}
    >
      <h2>
        <button type="button" className="exercise-head" aria-expanded={open} onClick={onToggle}>
          <span className="grow">
            {exercise.name}
            <small>
              {(!open && summary) ||
                ['Mục tiêu ' + planLabel(plan), rirLabel(plan)].filter(Boolean).join(' · ')}
            </small>
          </span>
          <b>
            {doneCount}/{working.length}
          </b>
          {live && <Icon name={open ? 'up' : 'down'} />}
        </button>
      </h2>
      {open && (
        <div className="exercise-body">
          {current >= 0 && (
            <CurrentSet
              key={rows[current].index}
              set={rows[current].set}
              index={rows[current].index}
              name={nameOf(current)}
              exercise={exercise}
              onDone={() => tick(rows[current].index, true)}
            />
          )}
          {alternatives.length > 0 && (
            <select
              className="swap"
              aria-label={`Đổi ${exercise.name} sang bài khác`}
              value=""
              onChange={(e) => {
                swapDraftExercise(exerciseId, e.target.value);
                onSwap(e.target.value);
              }}
            >
              <option value="">Đổi sang bài khác…</option>
              {alternatives.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          )}
          {lastNote && <p className="note">Lần trước: {lastNote}</p>}
          {nextWeight !== undefined && (
            <p className="hint">
              Buổi trước đủ {plan.sets} × {plan.maxReps ?? plan.reps}.{' '}
              {current >= 0 &&
              !rows[current].set.warmup &&
              (isAssisted(exercise)
                ? rows[current].set.weight > nextWeight
                : rows[current].set.weight < nextWeight) ? (
                <button
                  type="button"
                  className="link"
                  onClick={() => changeDraftSet(rows[current].index, 'weight', String(nextWeight))}
                >
                  Thử {tryText}
                </button>
              ) : (
                `Nên thử ${tryText}.`
              )}
            </p>
          )}
          {lowerWeight !== undefined && (
            <p className="hint">
              Hai buổi liền có set chưa đủ {plan.reps} reps ở mức RIR mục tiêu. Nên về{' '}
              {loadText(lowerWeight)}.
            </p>
          )}
          <div className="table-wrap">
            <table className="set-table">
              <thead>
                <tr>
                  <th>Set</th>
                  <th>Buổi trước</th>
                  <th>{kind === 'weight' ? 'Kg' : isAssisted(exercise) ? 'Trợ lực' : '+Kg'}</th>
                  <th>{kind === 'time' ? 'Giây' : 'Reps'}</th>
                  <th>RIR</th>
                  <th>Xong</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ set, index }, row) => {
                  const i = row - warmups;
                  const old = set.warmup ? oldWarmups[row] : (previous[i] ?? previous.at(-1));
                  const name = nameOf(row);
                  return (
                    <tr
                      key={index}
                      className={set.done ? 'done' : row === current ? 'current' : ''}
                    >
                      <td>
                        <button
                          type="button"
                          className="set-kind"
                          aria-label={`Đổi ${name} thành ${set.warmup ? 'set chính' : 'set khởi động'}`}
                          title={set.warmup ? 'Đổi thành set chính' : 'Đổi thành set khởi động'}
                          onClick={() => toggleWarmup(index)}
                        >
                          {set.warmup ? 'KĐ' : i + 1}
                        </button>
                      </td>
                      <td className="muted">{old ? setLabel(old) : '—'}</td>
                      {SET_FIELDS.map((field) => (
                        <td key={field}>
                          <NumberInput
                            className="set-input"
                            label={`${field} ${name}`}
                            value={set[field]}
                            whole={field !== 'weight'}
                            onChange={(value) => void changeDraftSet(index, field, String(value))}
                          />
                        </td>
                      ))}
                      <td>
                        <input
                          className="set-done"
                          aria-label={`Hoàn thành ${name}`}
                          type="checkbox"
                          checked={set.done}
                          onChange={(e) => tick(index, e.target.checked)}
                        />
                      </td>
                      <td>
                        <IconButton
                          icon="x"
                          label={`Xoá ${name}`}
                          onClick={() => removeDraftSet(index)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="exercise-extra">
            <Button small icon="plus" onClick={() => addDraftSet(exerciseId)}>
              Thêm set
            </Button>
            {canWarmUp && (
              <Button small variant="ghost" onClick={() => addWarmup(exerciseId)}>
                Thêm set khởi động
              </Button>
            )}
            <input
              aria-label={`Ghi chú ${exercise.name}`}
              placeholder="Ghi chú, ví dụ: ghế nấc 4"
              maxLength={300}
              defaultValue={draft.notes?.[exerciseId]}
              onBlur={(e) => setDraftNote(exerciseId, e.target.value)}
            />
          </div>
          <p className="footnote">
            {plan.note ?? exercise.cue} Bấm vào số thứ tự set để đổi set đó thành khởi động (KĐ).
          </p>
        </div>
      )}
    </section>
  );
}

export function WorkoutLogger({ draft }: { draft: Workout }) {
  const done = completedSets(draft);
  useWakeLock(usePrefs((s) => s.awake) && !isFinished(draft));
  const exerciseIds = [...new Set(draft.sets.map((s) => s.ex))];
  const saveLabel = draft.editing ? 'Lưu thay đổi' : draft.past ? 'Lưu buổi tập' : 'Kết thúc & lưu';
  const addExercise = () => openModal(<AddDraftExerciseForm />);
  const live = !isFinished(draft);
  const total = draft.sets.filter((s) => !s.warmup).length;

  // Mỗi lúc mở một bài. undefined: bài đầu tiên còn set chưa tập; null: người dùng đã thu gọn hết.
  const [picked, setPicked] = useState<string | null>();
  const openId =
    picked === undefined ? draft.sets.find((s) => isWaiting(draft.sets, s))?.ex : picked;
  /** Sau mỗi set: ở lại bài đang tập, xong bài thì mở bài kế tiếp còn dở. */
  const advance = (from: string) => {
    const sets = useData.getState().draft?.sets ?? [];
    const pending = new Set(sets.filter((s) => isWaiting(sets, s)).map((s) => s.ex));
    const at = exerciseIds.indexOf(from);
    setPicked(
      [...exerciseIds.slice(at), ...exerciseIds.slice(0, at)].find((id) => pending.has(id)),
    );
  };

  const finish = () =>
    done.length
      ? openModal(<FinishWorkoutForm draft={draft} />)
      : toast('Hoàn thành ít nhất một set trước khi lưu');

  const cancel = () => {
    const question = draft.editing
      ? 'Bỏ các thay đổi? Buổi tập gốc vẫn được giữ.'
      : draft.past
        ? 'Bỏ buổi đang ghi bù?'
        : 'Huỷ buổi tập đang diễn ra?';
    if (!confirm(question)) return;
    cancelDraft();
    startRest(0);
  };

  return (
    <>
      <PageHeader
        title={draft.name}
        sub={
          draft.editing
            ? 'Đang sửa buổi đã lưu. Bản gốc giữ nguyên tới khi bạn lưu.'
            : draft.past
              ? `Ghi bù ngày ${dateLabel(draft.date)} · sửa số cho đúng, bỏ tick set không tập.`
              : undefined
        }
      />
      <div className="logger-bar">
        <ProgressBar value={done.length} goal={total} color="var(--accent)" />
        <p>
          <b>
            {done.length}/{total} set
          </b>
          {volume(done) > 0 && ` · ${fmt(volume(done))} kg`}
        </p>
        {live && <RestStarter />}
      </div>
      <div className="logger">
        {exerciseIds.map((id) => (
          <ExerciseCard
            key={id}
            draft={draft}
            exerciseId={id}
            open={!live || id === openId}
            onToggle={() => live && setPicked(id === openId ? null : id)}
            onSetDone={() => advance(id)}
            onSwap={setPicked}
          />
        ))}
        {!exerciseIds.length && <Empty>Chưa có bài tập. Hãy thêm bài đầu tiên.</Empty>}
      </div>
      <div className="actions logger-end">
        <Button variant="primary" icon="check" onClick={finish}>
          {saveLabel}
        </Button>
        <Button icon="plus" onClick={addExercise}>
          Thêm bài tập
        </Button>
        <Button icon="edit" onClick={() => openWorkoutText(undefined, draft.date)}>
          Ghi bằng chữ
        </Button>
        <Button variant="danger" onClick={cancel}>
          {draft.editing ? 'Bỏ thay đổi' : 'Huỷ buổi tập'}
        </Button>
      </div>
    </>
  );
}
