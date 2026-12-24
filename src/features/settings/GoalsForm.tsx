import { Field, FormModal, NumberField } from '@/components/form';
import { num } from '@/lib/format';
import { update, useData } from '@/store/data';
import { closeModal, openModal, toast } from '@/store/ui';
import type { Goals } from '@/types';
import { GoalCalculator } from './GoalCalculator';
import { Button } from '@/components/ui';

/** `suggested`: số vừa tính, điền sẵn để người dùng xem lại trước khi lưu. */
export function GoalsForm({ suggested }: { suggested?: Omit<Goals, 'name'> }) {
  const goals = { ...useData((d) => d.goals), ...suggested };
  return (
    <FormModal
      title="Hồ sơ & mục tiêu"
      onSubmit={(v) => {
        update((d) => {
          d.goals = {
            name: v.name,
            kcal: num(v.kcal),
            protein: num(v.protein),
            carbs: num(v.carbs),
            fat: num(v.fat),
          };
        });
        closeModal();
        toast('Đã cập nhật mục tiêu');
      }}
    >
      <Field label="Tên hiển thị" name="name" defaultValue={goals.name} />
      <div className="form-grid">
        <NumberField label="Mục tiêu kcal" name="kcal" min="1" step="1" defaultValue={goals.kcal} />
        <NumberField
          label="Protein (g)"
          name="protein"
          min="1"
          step="1"
          defaultValue={goals.protein}
        />
        <NumberField label="Carbs (g)" name="carbs" min="1" step="1" defaultValue={goals.carbs} />
        <NumberField label="Fat (g)" name="fat" min="1" step="1" defaultValue={goals.fat} />
      </div>
      <p className="footnote">
        {suggested
          ? 'Số ước tính theo công thức phổ biến. Theo dõi cân nặng 2–3 tuần rồi chỉnh lại nếu cần.'
          : 'Đây là mục tiêu do bạn tự đặt.'}
      </p>
      <Button onClick={() => openModal(<GoalCalculator />)}>
        {suggested ? 'Tính lại' : 'Chưa biết nên đặt bao nhiêu? Tính giúp mình'}
      </Button>
    </FormModal>
  );
}
