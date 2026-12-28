import { useMemo, useState } from 'react';
import { Field, FormModal, TextArea } from '@/components/form';
import { Button } from '@/components/ui';
import { shiftDate, today } from '@/lib/date';
import { isAssisted } from '@/lib/load';
import { kindOf, setLabel } from '@/lib/stats';
import { DEFAULT_RIR, exerciseUsage, parseWorkout, type TextExercise } from '@/lib/workoutText';
import { addSetsToDraft, saveWorkout, useData } from '@/store/data';
import { closeModal, openModal, setUi, toast, useUi } from '@/store/ui';
import type { Exercise, Template, WorkoutSet } from '@/types';
import { ExerciseForm } from './forms';

const EXAMPLE = `pull up 4 set, set 1 40kg 12 rep, set 2 45kg 12 rep, set 3 45kg 10 rep, set 4 40kg 12 rep
bench 60x10 60x8 65x6
plank 3 set 45 giây`;

/** Giáo án có ít nhất nửa số bài vừa viết, để đặt tên buổi. */
function templateLike(templates: Template[], ids: string[]) {
  const shared = (t: Template) => ids.filter((id) => t.ex.includes(id)).length;
  const best = [...templates].sort((a, b) => shared(b) - shared(a))[0];
  return best && ids.length > 0 && shared(best) * 2 >= ids.length ? best : undefined;
}

function ReadExercise({
  item,
  exercises,
  filled,
  onPick,
  onFill,
  onReturn,
}: {
  item: TextExercise;
  exercises: Exercise[];
  filled: boolean;
  onPick: (id: string) => void;
  onFill: () => void;
  /** Mở lại form này sau khi tạo bài mới. */
  onReturn: () => void;
}) {
  const { exercise, query, candidates, sets, missing, issue } = item;
  const main = sets.filter((s) => !s.warmup).length;
  const others = exercises.filter((e) => !candidates.includes(e));
  const option = (e: Exercise) => (
    <option key={e.id} value={e.id}>
      {e.name}
    </option>
  );
  const added = exercise && kindOf(exercise) === 'bodyweight' && sets.some((s) => s.weight > 0);
  return (
    <li>
      <select
        aria-label={query ? `Bài tập cho “${query}”` : 'Bài tập'}
        value={exercise?.id ?? ''}
        onChange={(e) => onPick(e.target.value)}
      >
        {!exercise && (
          <option value="" disabled>
            {query ? `“${query}” là bài nào?` : 'Chọn bài tập'}
          </option>
        )}
        {candidates.length > 0 && <optgroup label="Gần giống">{candidates.map(option)}</optgroup>}
        <optgroup label="Bài khác">{others.map(option)}</optgroup>
      </select>
      {!issue && (
        <div className="text-sets num">
          {sets.map((s, i) => (
            <span key={i}>
              {s.warmup && <small>Khởi động </small>}
              {setLabel(s)}
              {s.rir !== DEFAULT_RIR && <small> RIR {s.rir}</small>}
            </span>
          ))}
        </div>
      )}
      {!issue && added && (
        <small>
          {isAssisted(exercise)
            ? 'Số kg là mức trợ lực, càng ít càng khó.'
            : 'Số kg là tạ đeo thêm, không tính trọng lượng cơ thể.'}
        </small>
      )}
      {issue && <p className="warn">{issue}</p>}
      {!issue && missing > 0 && !filled && (
        <>
          <p className="warn">
            Mới có {main}/{main + missing} set
          </p>
          <Button small onClick={onFill}>
            Thêm {missing} set giống set cuối
          </Button>
        </>
      )}
      {!exercise && query && (
        <Button
          small
          icon="plus"
          onClick={() => openModal(<ExerciseForm name={query} onSaved={onReturn} />)}
        >
          Tạo bài “{query}”
        </Button>
      )}
    </li>
  );
}

/** Viết buổi tập bằng chữ, xem app hiểu thế nào rồi mới lưu. */
export function WorkoutTextForm({ date: startDate }: { date: string }) {
  const text = useUi((s) => s.workoutText);
  const allExercises = useData((d) => d.exercises);
  const workouts = useData((d) => d.workouts);
  const templates = useData((d) => d.templates);
  const current = useData((d) => d.draft);
  // Đang ghi dở một buổi cùng ngày thì thêm vào buổi đó.
  const draft = current?.date === startDate;
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [filled, setFilled] = useState<string[]>([]);
  const [pickedDate, setDate] = useState<string>();
  const [pickedName, setName] = useState<string>();

  const exercises = useMemo(() => allExercises.filter((e) => !e.hidden), [allExercises]);
  const usage = useMemo(() => exerciseUsage(workouts), [workouts]);
  const read = useMemo(
    () => parseWorkout(text, exercises, usage, choices),
    [text, exercises, usage, choices],
  );
  // Đổi số set đã khai thì hỏi lại.
  const fillKey = (x: TextExercise) => `${x.query}|${x.sets.length}|${x.missing}`;
  const items = read.items.map((x) => {
    const last = x.sets.findLast((s) => !s.warmup);
    const done = filled.includes(fillKey(x)) && last;
    return done
      ? { ...x, sets: [...x.sets, ...Array.from({ length: x.missing }, () => ({ ...last }))] }
      : x;
  });
  const sets: WorkoutSet[] = items.flatMap((x) => x.sets);
  const ids = [...new Set(items.flatMap((x) => x.exercise?.id ?? []))];
  const unclear = items.filter((x) => x.issue).length;
  const ready = items.length > 0 && !unclear;

  const date = pickedDate ?? (read.yesterday ? shiftDate(today(), -1) : startDate);
  const name = pickedName ?? read.title ?? templateLike(templates, ids)?.name ?? 'Buổi tập tự do';
  const summary = `${ids.length} bài · ${sets.length} set`;

  const submit = () => {
    if (!items.length) return toast('Viết ít nhất một bài, ví dụ “bench 60x10 60x8”');
    if (unclear) return toast(`Còn ${unclear} bài chưa rõ, sửa lại rồi lưu`);
    const undo = draft ? addSetsToDraft(sets) : saveWorkout(date, name.trim(), sets);
    setUi({ workoutText: '', ...(!draft && { trainingTab: 'history' as const }) });
    closeModal();
    toast(`${draft ? 'Đã thêm' : 'Đã lưu buổi tập:'} ${summary}`, () => {
      undo();
      setUi({ workoutText: text });
    });
  };

  return (
    <FormModal
      title={draft ? 'Thêm set bằng chữ' : 'Ghi buổi tập bằng chữ'}
      submitLabel={ready ? `${draft ? 'Thêm' : 'Lưu'} ${summary}` : draft ? 'Thêm' : 'Lưu'}
      ownFocus
      onSubmit={submit}
    >
      <TextArea
        label="Bạn đã tập gì?"
        name="workout"
        rows={5}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={EXAMPLE}
        value={text}
        onChange={(e) => setUi({ workoutText: e.target.value })}
      />
      {items.length > 0 && (
        <ul className="text-read" aria-label="App hiểu là">
          {read.items.map((x, i) => (
            <ReadExercise
              key={i}
              item={items[i]}
              exercises={exercises}
              filled={filled.includes(fillKey(x))}
              onPick={(id) => setChoices((c) => ({ ...c, [x.query]: id }))}
              onFill={() => setFilled((f) => [...f, fillKey(x)])}
              onReturn={() => openWorkoutText(undefined, startDate)}
            />
          ))}
        </ul>
      )}
      {!draft && items.length > 0 && (
        <div className="form-grid">
          <Field
            label="Tên buổi tập"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Field
            label="Ngày tập"
            name="date"
            type="date"
            max={today()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      )}
      <p className="footnote">
        60x10 là 60 kg × 10 lần, 4x10 60kg là 4 set. Nhiều bài thì mỗi bài một dòng. Có thể thêm
        “rir 1”; không ghi RIR thì tính là {DEFAULT_RIR}. Khởi động: “bench khởi động 4x20, 4x25,
        4x30, 3x8 60kg” là 4 lần ở 20, 25, 30 kg rồi tới set chính.
      </p>
    </FormModal>
  );
}

/** Mở form, kèm câu đã gõ ở chỗ khác nếu có. */
export function openWorkoutText(text?: string, date = today()) {
  if (text !== undefined) setUi({ workoutText: text });
  openModal(<WorkoutTextForm date={date} />);
}
