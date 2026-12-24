import { FormModal, SelectField } from '@/components/form';
import { WEEKDAYS } from '@/data/constants';
import { update, useData } from '@/store/data';
import { closeModal, toast } from '@/store/ui';

/** Chọn giáo án cho từng thứ trong tuần. */
export function ScheduleForm() {
  const templates = useData((d) => d.templates);
  const schedule = useData((d) => d.schedule);
  const options: [string, string][] = [
    ['', 'Nghỉ'],
    ...templates.map((t): [string, string] => [t.id, t.name]),
  ];
  return (
    <FormModal
      title="Lịch tập tuần"
      onSubmit={(v) => {
        update((d) => {
          d.schedule = Object.fromEntries(Object.entries(v).filter(([, id]) => id));
        });
        closeModal();
        toast('Đã lưu lịch tập');
      }}
    >
      {WEEKDAYS.map(([day, name]) => (
        <SelectField
          key={day}
          label={name}
          name={String(day)}
          options={options}
          defaultValue={schedule[day] ?? ''}
        />
      ))}
    </FormModal>
  );
}
