import { FormModal, NumberField, SelectField } from '@/components/form';
import { ACTIVITY, suggestGoals } from '@/lib/coach';
import { num } from '@/lib/format';
import { byDateAsc } from '@/lib/stats';
import { update, useData } from '@/store/data';
import { openModal, toast } from '@/store/ui';
import type { Profile } from '@/types';
import { GoalsForm } from './GoalsForm';

/** Tính mục tiêu rồi mở form mục tiêu với số điền sẵn để người dùng duyệt. */
export function GoalCalculator() {
  const profile = useData((d) => d.profile);
  const weight = byDateAsc(useData((d) => d.recovery)).findLast((x) => x.weight)?.weight;
  return (
    <FormModal
      title="Tính mục tiêu"
      submitLabel="Tính"
      onSubmit={(v) => {
        const next: Profile = {
          sex: v.sex as Profile['sex'],
          height: num(v.height),
          birthYear: num(v.birthYear),
          activity: num(v.activity),
          aim: v.aim as Profile['aim'],
        };
        const goals = suggestGoals(next, num(v.weight));
        if (typeof goals === 'string') return toast(goals);
        update((d) => {
          d.profile = next;
        });
        openModal(<GoalsForm key="suggested" suggested={goals} />);
      }}
    >
      <div className="form-grid">
        <SelectField
          label="Giới tính sinh học"
          name="sex"
          options={[
            ['male', 'Nam'],
            ['female', 'Nữ'],
          ]}
          defaultValue={profile?.sex}
        />
        <NumberField
          label="Năm sinh"
          name="birthYear"
          min="1920"
          max={String(new Date().getFullYear())}
          step="1"
          defaultValue={profile?.birthYear}
        />
        <NumberField
          label="Chiều cao (cm)"
          name="height"
          min="120"
          max="230"
          defaultValue={profile?.height}
        />
        <NumberField label="Cân nặng (kg)" name="weight" min="30" max="300" defaultValue={weight} />
      </div>
      <SelectField
        label="Mức vận động"
        name="activity"
        options={ACTIVITY}
        defaultValue={String(profile?.activity ?? 1.55)}
      />
      <SelectField
        label="Mục đích"
        name="aim"
        options={[
          ['gain', 'Tăng cơ (ăn dư khoảng 10%)'],
          ['keep', 'Giữ cân'],
          ['cut', 'Giảm mỡ (ăn thiếu khoảng 20%)'],
        ]}
        defaultValue={profile?.aim ?? 'keep'}
      />
      <p className="footnote">
        Ước tính cho người khoẻ mạnh từ 18 tuổi. Đang mang thai, cho con bú, có bệnh hoặc từng rối
        loạn ăn uống thì nên hỏi bác sĩ.
      </p>
    </FormModal>
  );
}
