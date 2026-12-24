import { useNavigate } from 'react-router';
import { FormModal } from '@/components/form';
import { Icon } from '@/components/Icon';
import { Button, Empty } from '@/components/ui';
import { dateLabel } from '@/lib/date';
import { fmt } from '@/lib/format';
import { byDateDesc, completedSets, findExercise, volume } from '@/lib/stats';
import { editWorkout, removeItem, useData } from '@/store/data';
import { closeModal, openModal, toast } from '@/store/ui';
import type { Workout } from '@/types';

function describe(w: Workout) {
  const sets = completedSets(w);
  return `${dateLabel(w.date)} · ${sets.length} set · ${fmt(volume(sets))} kg`;
}

function WorkoutDetail({ workout }: { workout: Workout }) {
  const exercises = useData((d) => d.exercises);
  const navigate = useNavigate();

  const edit = () => {
    if (!editWorkout(workout.id)) return toast('Hãy lưu hoặc huỷ buổi tập đang diễn ra trước');
    closeModal();
    navigate('/training');
  };

  const remove = () => {
    if (!confirm('Xoá buổi tập này?')) return;
    removeItem('workouts', workout.id);
    closeModal();
    toast('Đã xoá buổi tập');
  };

  return (
    <FormModal title={workout.name} submitLabel="Đóng" wide onSubmit={closeModal}>
      <p className="muted">{describe(workout)}</p>
      {workout.note && <p className="note">{workout.note}</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Bài tập</th>
              <th>Kg</th>
              <th>Reps</th>
              <th>RIR</th>
            </tr>
          </thead>
          <tbody>
            {workout.sets
              .filter((s) => s.done)
              .map((s, i) => (
                <tr key={i}>
                  <td>
                    {findExercise(exercises, s.ex).name}
                    {s.warmup && <span className="muted"> (khởi động)</span>}
                  </td>
                  <td>{fmt(s.weight, 2)}</td>
                  <td>
                    {s.reps}
                    {s.time && ' giây'}
                  </td>
                  <td>{s.rir}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {Object.entries(workout.notes ?? {}).map(([id, text]) => (
        <p className="note" key={id}>
          <b>{findExercise(exercises, id).name}:</b> {text}
        </p>
      ))}
      <div className="actions">
        <Button small icon="edit" onClick={edit}>
          Sửa buổi tập
        </Button>
        <Button small variant="danger" icon="trash" onClick={remove}>
          Xoá buổi tập
        </Button>
      </div>
    </FormModal>
  );
}

export function WorkoutList({ workouts }: { workouts: Workout[] }) {
  if (!workouts.length) return <Empty>Chưa có buổi tập nào.</Empty>;
  return (
    <div className="open-rows">
      {byDateDesc(workouts).map((w) => (
        <button type="button" key={w.id} onClick={() => openModal(<WorkoutDetail workout={w} />)}>
          <span className="grow">
            <b>{w.name}</b>
            <small>{describe(w)}</small>
          </span>
          <Icon name="right" />
        </button>
      ))}
    </div>
  );
}
