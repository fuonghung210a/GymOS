import { useState } from 'react';
import { FormModal, SelectField, TextArea } from '@/components/form';
import { Icon } from '@/components/Icon';
import { WEEKDAYS } from '@/data/constants';
import { findExercise, kindOf } from '@/lib/stats';
import { aiErrorText, requestPlan, type PlanDay } from '@/store/ai';
import { addTemplates, useData } from '@/store/data';
import { closeModal, setUi, toast } from '@/store/ui';

const DAY_OPTIONS = [2, 3, 4, 5, 6].map((n): [string, string] => [String(n), `${n} buổi`]);

/** Tả mong muốn → AI soạn → xem trước, bỏ bài không thích → lưu thành giáo án. */
export function PlanForm() {
  const exercises = useData((d) => d.exercises);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<PlanDay[] | null>(null);
  const [replaceWeek, setReplaceWeek] = useState(true);

  const request = async (days: number, wish: string) => {
    if (busy) return;
    setBusy(true);
    try {
      setPlan(await requestPlan(days, wish));
    } catch (error) {
      toast(aiErrorText(error));
    } finally {
      setBusy(false);
    }
  };

  if (!plan)
    return (
      <FormModal
        key="ask"
        title="AI soạn giáo án"
        submitLabel={busy ? 'Đang soạn…' : 'Soạn'}
        onSubmit={(v) => void request(Number(v.days), v.wish)}
      >
        <SelectField label="Số buổi mỗi tuần" name="days" options={DAY_OPTIONS} defaultValue="4" />
        <TextArea
          label="Bạn muốn tập thế nào?"
          name="wish"
          maxLength={500}
          placeholder="Ví dụ: tập trung lưng, chỉ có tạ đơn, mỗi buổi 60 phút, đầu gối hơi yếu"
        />
        {busy && (
          <p className="muted" role="status">
            AI đang soạn, có thể mất nửa phút…
          </p>
        )}
      </FormModal>
    );

  const drop = (day: number, id: string) =>
    setPlan(
      plan
        .map((d) => (d.weekday === day ? { ...d, ex: d.ex.filter((x) => x !== id) } : d))
        .filter((d) => d.ex.length),
    );

  return (
    <FormModal
      key="review"
      title="Xem lại giáo án"
      submitLabel={`Lưu ${plan.length} giáo án`}
      onSubmit={() => {
        if (!plan.length) return toast('Không còn giáo án nào để lưu');
        addTemplates(
          plan.map(({ ex, plan: all, ...d }) => ({
            ...d,
            ex,
            plan: Object.fromEntries(ex.map((id) => [id, all[id]])),
          })),
          replaceWeek,
        );
        closeModal();
        setUi({ trainingTab: 'templates' });
        toast('Đã lưu giáo án');
      }}
    >
      {plan.map((d) => (
        <section className="plan-day" key={d.weekday}>
          <h3 className="section-title">
            {WEEKDAYS.find(([w]) => w === d.weekday)![1]}: {d.name}
          </h3>
          {d.ex.map((id) => {
            const e = findExercise(exercises, id);
            const p = d.plan[id];
            return (
              <div className="row-item" key={id}>
                <div className="grow">
                  <b>{e.name}</b>
                  <small>
                    {e.group} · {p.sets} × {p.reps}
                    {kindOf(e) === 'time' && ' giây'} · nghỉ {p.rest} giây
                  </small>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Bỏ ${e.name}`}
                  onClick={() => drop(d.weekday, id)}
                >
                  <Icon name="x" />
                </button>
              </div>
            );
          })}
        </section>
      ))}
      <label className="row-item pick-row">
        <input
          type="checkbox"
          checked={replaceWeek}
          onChange={(e) => setReplaceWeek(e.target.checked)}
        />
        <span className="grow">
          <b>Xếp vào lịch tuần</b>
          <small>Thay lịch tuần hiện tại; các giáo án cũ vẫn được giữ</small>
        </span>
      </label>
      <p className="footnote">
        Lưu xong vẫn sửa được từng giáo án. Đang có chấn thương thì hỏi người có chuyên môn trước.
      </p>
    </FormModal>
  );
}
