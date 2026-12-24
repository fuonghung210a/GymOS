import { Field, FormModal, NumberField, SelectField } from '@/components/form';
import { Button, DeleteButton, EditButton, Empty, PageHeader, ProgressBar } from '@/components/ui';
import { AdviceCard } from '@/features/ai/AiCards';
import { fmt, money, num } from '@/lib/format';
import { portionGrams } from '@/lib/foodText';
import { today } from '@/lib/date';
import { nutrientsOf } from '@/lib/stats';
import { mealByHour } from '@/features/nutrition/forms';
import { logMeal, removeItem, removeMeal, saveItem, update, useData } from '@/store/data';
import { closeModal, openModal, toast } from '@/store/ui';
import type { Supplement } from '@/types';

const LOW_STOCK = 5;

function SupplementForm({ item }: { item?: Supplement }) {
  const foods = useData((d) => d.foods).filter(
    (f) => f.id === item?.food || (f.category === 'Bổ sung' && !f.hidden),
  );
  return (
    <FormModal
      title={item ? 'Sửa supplement' : 'Thêm supplement'}
      onSubmit={(v) => {
        if (num(v.left) > num(v.total)) return toast('Số còn lại không thể lớn hơn tổng');
        saveItem('supplements', item?.id, {
          name: v.name,
          total: num(v.total),
          left: num(v.left),
          price: num(v.price),
          food: v.food,
        });
        closeModal();
        toast('Đã lưu');
      }}
    >
      <Field label="Tên" name="name" defaultValue={item?.name} />
      <NumberField
        label="Số serving ban đầu"
        name="total"
        min="1"
        defaultValue={item?.total ?? 1}
      />
      <NumberField label="Còn lại" name="left" defaultValue={item?.left ?? 0} />
      <NumberField label="Giá mua (VNĐ)" name="price" step="1" defaultValue={item?.price ?? 0} />
      <SelectField
        label="Nối với món trong Dinh dưỡng"
        name="food"
        options={[
          ['', 'Không nối, chỉ theo dõi kho'],
          ...foods.map((f): [string, string] => [f.id, f.name]),
        ]}
        defaultValue={item?.food}
      />
    </FormModal>
  );
}

function SupplementCard({ item }: { item: Supplement }) {
  const low = item.left <= LOW_STOCK;
  const foods = useData((d) => d.foods);
  const food = foods.find((f) => f.id === item.food);
  const perServing = food && nutrientsOf([{ food: food.id, grams: portionGrams(food) }], foods);
  const consume = () => {
    if (item.left < 1) return toast('Không đủ 1 serving trong kho');
    if (!food) {
      saveItem('supplements', item.id, { ...item, left: item.left - 1 });
      return toast('Đã trừ 1 serving', () =>
        update((d) => {
          const s = d.supplements.find((x) => x.id === item.id);
          if (s) s.left = Math.min(s.total, s.left + 1);
        }),
      );
    }
    // Ghi vào bữa ăn sẽ tự trừ kho.
    const ids = logMeal(today(), mealByHour(), [
      { food: food.id, grams: portionGrams(food), stock: item.id },
    ]);
    toast(`Đã trừ 1 serving, cộng ${fmt(perServing!.p, 1)}g đạm hôm nay`, () =>
      ids.forEach(removeMeal),
    );
  };
  return (
    <section className="template">
      <div className="card-head">
        <h2>{item.name}</h2>
        <div className="row-actions">
          <EditButton of={item.name} onClick={() => openModal(<SupplementForm item={item} />)} />
          <DeleteButton
            of={item.name}
            onClick={() => {
              if (confirm('Xoá supplement?')) removeItem('supplements', item.id);
            }}
          />
        </div>
      </div>
      <div>
        <div className="between" style={{ marginBottom: 8 }}>
          <b>
            {fmt(item.left, 1)} / {fmt(item.total, 1)} serving
          </b>
          {low && <span className="warn">Sắp hết</span>}
        </div>
        <ProgressBar
          value={item.left}
          goal={item.total}
          color={low ? 'var(--gold)' : 'var(--plate-green)'}
        />
        <p className="subtext">{money(item.price / item.total)} / serving</p>
        <p className="subtext">
          {perServing
            ? `Mỗi lần dùng cộng ${fmt(perServing.p, 1)}g đạm, ${fmt(perServing.kcal)} kcal vào Dinh dưỡng`
            : 'Chỉ trừ kho, không cộng vào Dinh dưỡng'}
        </p>
      </div>
      <Button icon="check" onClick={consume}>
        Đã dùng 1 serving
      </Button>
    </section>
  );
}

export function SupplementsPage() {
  const supplements = useData((d) => d.supplements);
  return (
    <>
      <PageHeader
        title="Supplements"
        action={
          <Button variant="primary" icon="plus" onClick={() => openModal(<SupplementForm />)}>
            Thêm mới
          </Button>
        }
      />
      <div className="grid workout-cards">
        {supplements.map((s) => (
          <SupplementCard key={s.id} item={s} />
        ))}
        {!supplements.length && <Empty>Chưa có supplement nào.</Empty>}
      </div>
      <AdviceCard
        topic="supplements"
        title="AI xem lại supplement"
        scope="14 ngày"
        intro="So với lượng đạm bạn ăn được để xem món nào cần, món nào chưa đáng tiền."
      />
      <p className="footnote">Theo dõi tồn kho, không khuyến nghị liều dùng.</p>
    </>
  );
}
