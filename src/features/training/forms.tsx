import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Field, FormModal, sameLabel, SelectField, TextArea } from '@/components/form';
import { Icon } from '@/components/Icon';
import { EQUIPMENT, MUSCLE_GROUPS } from '@/data/constants';
import { shiftDate, today } from '@/lib/date';
import { kindFor } from '@/lib/load';
import { completedSets, defaultPlan, findExercise, kindOf, templateOn } from '@/lib/stats';
import {
  addDraftExercise,
  beginPastWorkout,
  beginWorkout,
  finishDraft,
  saveItem,
  useData,
} from '@/store/data';
import { closeModal, setUi, startRest, toast } from '@/store/ui';
import type { Exercise, ExerciseKind, ExercisePlan, Template, Workout } from '@/types';
import { describeExercise, ExerciseBrowser } from './ExerciseBrowser';

const KIND_OPTIONS: [ExerciseKind, string][] = [
  ['weight', 'Theo mức tạ (kg × reps)'],
  ['bodyweight', 'Không tạ hoặc trợ lực, theo số lần'],
  ['time', 'Giữ theo thời gian (giây)'],
];

interface ExerciseFormProps {
  exercise?: Exercise;
  /** Tên điền sẵn khi tạo bài mới. */
  name?: string;
  /** Làm gì sau khi lưu, ví dụ quay lại form đang viết dở. */
  onSaved?: () => void;
}

export function ExerciseForm({ exercise, name, onSaved }: ExerciseFormProps) {
  return (
    <FormModal
      title={exercise ? 'Sửa bài tập' : 'Thêm bài tập'}
      onSubmit={(v) => {
        if (v.group === v.secondary) return toast('Hãy chọn nhóm cơ phụ khác nhóm chính');
        saveItem('exercises', exercise?.id, {
          name: v.name,
          group: v.group,
          secondary: v.secondary,
          pattern: v.pattern,
          cue: v.cue,
          equipment: v.equipment,
          kind: kindFor(v.name, v.kind as ExerciseKind),
        });
        closeModal();
        toast('Đã lưu bài tập');
        onSaved?.();
      }}
    >
      <Field label="Tên bài tập" name="name" defaultValue={exercise?.name ?? name} />
      <SelectField
        label="Nhóm cơ chính"
        name="group"
        options={sameLabel(MUSCLE_GROUPS)}
        defaultValue={exercise?.group}
      />
      <SelectField
        label="Nhóm cơ phụ"
        name="secondary"
        options={[['', 'Không'], ...sameLabel(MUSCLE_GROUPS)]}
        defaultValue={exercise?.secondary}
      />
      <div className="form-grid">
        <SelectField
          label="Dụng cụ"
          name="equipment"
          options={sameLabel(EQUIPMENT)}
          defaultValue={exercise?.equipment}
        />
        <SelectField
          label="Cách tính"
          name="kind"
          options={KIND_OPTIONS}
          defaultValue={exercise ? kindOf(exercise) : 'weight'}
        />
      </div>
      <Field
        label="Kiểu vận động (không bắt buộc)"
        name="pattern"
        required={false}
        defaultValue={exercise?.pattern}
      />
      <Field
        label="Lưu ý kỹ thuật (không bắt buộc)"
        name="cue"
        required={false}
        defaultValue={exercise?.cue}
      />
    </FormModal>
  );
}

/** Danh sách bài để tick chọn nhiều bài một lúc. */
function ExercisePicker({
  selected,
  onToggle,
}: {
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <ExerciseBrowser
      row={(e) => (
        <label className="row-item pick-row" key={e.id}>
          <input
            type="checkbox"
            checked={selected.includes(e.id)}
            onChange={() => onToggle(e.id)}
          />
          <span className="grow">
            <b>{e.name}</b>
            <small>{describeExercise(e)}</small>
          </span>
        </label>
      )}
    />
  );
}

const toggled = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

function PlanInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="plan-input">
      <span>{label}</span>
      <input
        key={value}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        defaultValue={value}
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const next = Math.min(max, Math.max(min, Math.round(Number(e.target.value)) || min));
          e.target.value = String(next);
          onChange(next);
        }}
      />
    </label>
  );
}

/** Hai đầu bằng nhau thì là một mức reps, không phải khoảng. */
const maxRepsOf = (reps: number, max: number) => (max > reps ? max : undefined);

export function TemplateForm({ template }: { template?: Template }) {
  const exercises = useData((d) => d.exercises);
  // Thứ tự trong danh sách chính là thứ tự tập.
  const [selected, setSelected] = useState(() =>
    (template?.ex ?? []).filter((id) => exercises.some((e) => e.id === id)),
  );
  const [plan, setPlan] = useState<Record<string, ExercisePlan>>(template?.plan ?? {});
  const planOf = (id: string) => plan[id] ?? defaultPlan(findExercise(exercises, id));
  const change = (id: string, patch: Partial<ExercisePlan>) =>
    setPlan((p) => ({
      ...p,
      [id]: { ...(p[id] ?? defaultPlan(findExercise(exercises, id))), ...patch },
    }));
  const moveUp = (i: number) =>
    setSelected((ids) => {
      const next = [...ids];
      [next[i - 1], next[i]] = [next[i], next[i - 1]];
      return next;
    });

  return (
    <FormModal
      title={template ? 'Sửa giáo án' : 'Tạo giáo án'}
      onSubmit={(v) => {
        if (!selected.length) return toast('Chọn ít nhất một bài tập');
        saveItem('templates', template?.id, {
          name: v.name,
          ex: selected,
          plan: Object.fromEntries(selected.map((id) => [id, planOf(id)])),
        });
        closeModal();
        toast('Đã lưu giáo án');
      }}
    >
      <Field label="Tên giáo án" name="name" defaultValue={template?.name} />
      {selected.length > 0 && (
        <ol className="plan-list">
          {selected.map((id, i) => {
            const e = findExercise(exercises, id);
            const p = planOf(id);
            const timed = kindOf(e) === 'time';
            return (
              <li key={id}>
                <div className="between">
                  <b>
                    {i + 1}. {e.name}
                  </b>
                  <span className="plan-buttons">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Đưa ${e.name} lên trên`}
                      disabled={i === 0}
                      onClick={() => moveUp(i)}
                    >
                      <Icon name="up" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Bỏ ${e.name}`}
                      onClick={() => setSelected((ids) => toggled(ids, id))}
                    >
                      <Icon name="x" />
                    </button>
                  </span>
                </div>
                <div className="plan-inputs">
                  <PlanInput
                    label="Set"
                    value={p.sets}
                    min={1}
                    max={12}
                    onChange={(sets) => change(id, { sets })}
                  />
                  <PlanInput
                    label={timed ? 'Giây' : 'Reps từ'}
                    value={p.reps}
                    min={1}
                    max={timed ? 3600 : 200}
                    onChange={(reps) =>
                      change(id, { reps, maxReps: p.maxReps && maxRepsOf(reps, p.maxReps) })
                    }
                  />
                  {!timed && (
                    <PlanInput
                      label="Đến"
                      value={p.maxReps ?? p.reps}
                      min={p.reps}
                      max={200}
                      onChange={(max) => change(id, { maxReps: maxRepsOf(p.reps, max) })}
                    />
                  )}
                  <PlanInput
                    label="Nghỉ (giây)"
                    value={p.rest}
                    min={0}
                    max={900}
                    onChange={(rest) => change(id, { rest })}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <ExercisePicker
        selected={selected}
        onToggle={(id) => setSelected((ids) => toggled(ids, id))}
      />
    </FormModal>
  );
}

export function StartWorkoutForm() {
  const templates = useData((d) => d.templates);
  const planned = useData((d) => templateOn(d, today())?.id);
  const navigate = useNavigate();
  return (
    <FormModal
      title="Bắt đầu buổi tập"
      submitLabel="Bắt đầu"
      onSubmit={(v) => {
        beginWorkout(v.template);
        closeModal();
        navigate('/training');
      }}
    >
      <SelectField
        label="Giáo án"
        name="template"
        options={[
          ['', 'Buổi tập tự do'],
          ...templates.map((t): [string, string] => [t.id, t.name]),
        ]}
        defaultValue={planned}
      />
    </FormModal>
  );
}

/** Ghi bù một buổi đã tập mà quên ghi. */
export function PastWorkoutForm() {
  const data = useData();
  const [date, setDate] = useState(() => shiftDate(today(), -1));
  return (
    <FormModal
      title="Ghi buổi đã tập"
      submitLabel="Tiếp tục"
      onSubmit={(v) => {
        beginPastWorkout(v.date, v.template);
        closeModal();
      }}
    >
      <Field
        label="Ngày tập"
        name="date"
        type="date"
        max={today()}
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <SelectField
        // Đổi ngày thì chọn lại giáo án theo lịch của ngày đó.
        key={date}
        label="Giáo án"
        name="template"
        options={[
          ['', 'Tự chọn bài'],
          ...data.templates.map((t): [string, string] => [t.id, t.name]),
        ]}
        defaultValue={date ? templateOn(data, date)?.id : undefined}
      />
      <p className="footnote">
        Các set được tick sẵn với số của lần tập trước đó, bạn sửa lại cho đúng.
      </p>
    </FormModal>
  );
}

export function AddDraftExerciseForm() {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <FormModal
      title="Thêm bài tập"
      submitLabel={selected.length ? `Thêm ${selected.length} bài` : 'Thêm'}
      onSubmit={() => {
        if (!selected.length) return toast('Chọn ít nhất một bài tập');
        selected.forEach(addDraftExercise);
        closeModal();
      }}
    >
      <ExercisePicker
        selected={selected}
        onToggle={(id) => setSelected((ids) => toggled(ids, id))}
      />
    </FormModal>
  );
}

export function FinishWorkoutForm({ draft }: { draft: Workout }) {
  return (
    <FormModal
      title={draft.editing ? 'Lưu thay đổi' : 'Lưu buổi tập'}
      onSubmit={(v) => {
        finishDraft(v.name, v.date, v.note);
        startRest(0);
        closeModal();
        setUi({ trainingTab: 'history' });
        toast(draft.editing ? 'Đã cập nhật buổi tập' : 'Đã lưu buổi tập!');
      }}
    >
      <Field label="Tên buổi tập" name="name" defaultValue={draft.name} />
      <Field label="Ngày tập" name="date" type="date" max={today()} defaultValue={draft.date} />
      <TextArea
        label="Ghi chú cả buổi (không bắt buộc)"
        name="note"
        maxLength={500}
        defaultValue={draft.note}
      />
      <p className="muted">
        {completedSets(draft).length} set hoàn thành sẽ được lưu. Các set chưa tick sẽ bỏ qua.
      </p>
    </FormModal>
  );
}
