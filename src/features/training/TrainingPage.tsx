import { useState } from 'react';
import {
  Button,
  Card,
  DeleteButton,
  EditButton,
  Empty,
  HideButton,
  PageHeader,
  RestoreButton,
  Tabs,
} from '@/components/ui';
import { PlanForm } from '@/features/ai/PlanForm';
import { ScheduleForm } from '@/features/schedule/ScheduleForm';
import { today } from '@/lib/date';
import { defaultPlan, findExercise, kindOf, planLabel, rirLabel, templateOn } from '@/lib/stats';
import { supabase } from '@/lib/supabase';
import { useSync } from '@/store/sync';
import { beginWorkout, removeTemplate, restoreItem, retireItem, useData } from '@/store/data';
import { openModal, setUi, toast, useUi, type TrainingTab } from '@/store/ui';
import type { Template } from '@/types';
import { describeExercise, ExerciseBrowser } from './ExerciseBrowser';
import { ExerciseForm, PastWorkoutForm, TemplateForm } from './forms';
import { WorkoutList } from './WorkoutList';
import { WorkoutLogger } from './WorkoutLogger';
import { openWorkoutText } from './WorkoutTextForm';

const TABS: [TrainingTab, string][] = [
  ['templates', 'Giáo án'],
  ['history', 'Lịch sử'],
  ['library', 'Thư viện bài tập'],
];

function TemplateCard({ template }: { template: Template }) {
  const exercises = useData((d) => d.exercises);
  const remove = () => {
    if (confirm('Xoá giáo án này? Lịch sử buổi tập sẽ vẫn được giữ.')) removeTemplate(template.id);
  };
  const planned = useData((d) => templateOn(d, today())?.id === template.id);
  return (
    <section className="template">
      <div className="card-head">
        <h2>{template.name}</h2>
        <div className="row-actions">
          <EditButton
            of={template.name}
            onClick={() => openModal(<TemplateForm template={template} />)}
          />
          <DeleteButton of={template.name} onClick={remove} />
        </div>
      </div>
      <ol className="template-list">
        {template.ex.map((id) => {
          const e = findExercise(exercises, id);
          const plan = template.plan?.[id] ?? defaultPlan(e);
          const others = (template.swaps?.find((group) => group.includes(id)) ?? [])
            .filter((x) => x !== id)
            .map((x) => findExercise(exercises, x).name);
          const target = [rirLabel(plan), plan.warmups && `${plan.warmups} set khởi động`]
            .filter(Boolean)
            .join(' · ');
          return (
            <li key={id}>
              <span>
                {e.name}
                {others.length > 0 && <small>hoặc {others.join(', ')}</small>}
                {target && <small>{target}</small>}
              </span>
              <span className="num">
                {planLabel(plan)}
                {kindOf(e) === 'time' && ' giây'}
              </span>
            </li>
          );
        })}
      </ol>
      <Button variant={planned ? 'primary' : undefined} onClick={() => beginWorkout(template.id)}>
        Bắt đầu {template.name}
      </Button>
    </section>
  );
}

function TemplateGrid() {
  const templates = useData((d) => d.templates);
  const signedIn = useSync((s) => Boolean(s.email));
  return (
    <>
      <div className="actions toolbar">
        <Button icon="dumbbell" onClick={() => beginWorkout()}>
          Tập tự do
        </Button>
        <Button icon="edit" onClick={() => openWorkoutText()}>
          Ghi bằng chữ
        </Button>
        <Button icon="calendar" onClick={() => openModal(<ScheduleForm />)}>
          Lịch tuần
        </Button>
        {supabase && (
          <Button
            icon="bot"
            onClick={() =>
              signedIn ? openModal(<PlanForm />) : toast('Đăng nhập ở Cài đặt để dùng AI')
            }
          >
            AI soạn giáo án
          </Button>
        )}
      </div>
      <div className="grid workout-cards">
        {templates.map((t) => (
          <TemplateCard key={t.id} template={t} />
        ))}
      </div>
      {!templates.length && <Empty>Chưa có giáo án nào. Tạo một cái để lần sau bấm là tập.</Empty>}
    </>
  );
}

function ExerciseLibrary() {
  const hiddenCount = useData((d) => d.exercises.filter((e) => e.hidden).length);
  const [showHidden, setShowHidden] = useState(false);
  const hidden = showHidden && hiddenCount > 0;
  return (
    <Card
      title="Thư viện bài tập"
      sub="Nhóm cơ chính, phụ và lưu ý kỹ thuật"
      action={
        <Button icon="plus" onClick={() => openModal(<ExerciseForm />)}>
          Thêm bài tập
        </Button>
      }
    >
      {hiddenCount > 0 && (
        <p>
          <Button small variant="ghost" onClick={() => setShowHidden(!hidden)}>
            {hidden ? 'Xem thư viện chính' : `Bài đã ẩn (${hiddenCount})`}
          </Button>
        </p>
      )}
      <ExerciseBrowser
        hidden={hidden}
        row={(e) => (
          <div className="row-item" key={e.id}>
            <div className="grow">
              <b>{e.name}</b>
              <small>{describeExercise(e)}</small>
              <p className="subtext">{e.cue}</p>
            </div>
            {hidden ? (
              <RestoreButton onClick={() => restoreItem('exercises', e.id)} />
            ) : (
              <>
                <EditButton of={e.name} onClick={() => openModal(<ExerciseForm exercise={e} />)} />
                <HideButton
                  of={e.name}
                  onClick={() => {
                    retireItem('exercises', e.id);
                    toast(`Đã bỏ “${e.name}” khỏi thư viện`);
                  }}
                />
              </>
            )}
          </div>
        )}
      />
    </Card>
  );
}

export function TrainingPage() {
  const draft = useData((d) => d.draft);
  const workouts = useData((d) => d.workouts);
  const tab = useUi((s) => s.trainingTab);
  if (draft) return <WorkoutLogger draft={draft} />;
  return (
    <>
      <PageHeader
        title="Tập luyện"
        action={
          <Button icon="plus" onClick={() => openModal(<TemplateForm />)}>
            Tạo giáo án
          </Button>
        }
      />
      <Tabs options={TABS} value={tab} onChange={(trainingTab) => setUi({ trainingTab })} />
      {tab === 'templates' && <TemplateGrid />}
      {tab === 'history' && (
        <Card title="Lịch sử tập luyện">
          <div className="actions toolbar">
            <Button icon="edit" onClick={() => openWorkoutText()}>
              Ghi bằng chữ
            </Button>
            <Button icon="plus" onClick={() => openModal(<PastWorkoutForm />)}>
              Ghi buổi đã tập
            </Button>
          </div>
          <WorkoutList workouts={workouts} />
        </Card>
      )}
      {tab === 'library' && <ExerciseLibrary />}
    </>
  );
}
