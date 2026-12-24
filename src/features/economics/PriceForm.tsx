import { FormModal, NumberField, SelectField } from '@/components/form';
import { hasUnit } from '@/lib/foodText';
import { priceFromPack } from '@/lib/foodCost';
import { fmt, money, num } from '@/lib/format';
import { update, useData } from '@/store/data';
import { closeModal, openModal, toast } from '@/store/ui';
import type { Food } from '@/types';
import { CostForm } from './CostForm';

/** Sửa giá theo cách đi chợ: trả bao nhiêu tiền, được bao nhiêu. App tự chia ra khẩu phần. */
function PriceForm({ food }: { food: Food }) {
  const unit = hasUnit(food) ? food.unit! : '';
  return (
    <FormModal
      title={`Giá ${food.name}`}
      onSubmit={(v) => {
        const price = priceFromPack(food, num(v.paid), num(v.amount), v.by === 'unit');
        if (!price) return toast('Nhập số tiền và lượng lớn hơn 0');
        update((d) => {
          const target = d.foods.find((f) => f.id === food.id);
          if (target) target.price = price;
        });
        closeModal();
        toast(`${food.name}: ${money(price)} cho ${fmt(food.gram)} g/ml`);
      }}
    >
      <NumberField label="Trả bao nhiêu tiền (đ)" name="paid" min="1" step="1" />
      <div className="form-grid">
        <NumberField label="Được bao nhiêu" name="amount" min="0.1" />
        <SelectField
          label="Tính theo"
          name="by"
          options={[
            ...(unit ? [['unit', unit] as [string, string]] : []),
            ['gram', 'gram hoặc ml'],
          ]}
        />
      </div>
      <p className="footnote">
        Đang dùng giá {money(food.price)} cho {fmt(food.gram)} g/ml.
        {/chín|luộc|nướng|hấp/.test(food.name) &&
          ' Món này tính theo lượng đã nấu chín, nên nhập số gram sau khi nấu.'}
      </p>
    </FormModal>
  );
}

/** Giá lấy từ một sản phẩm đã liên kết thì phải sửa ở sản phẩm đó, không thì sẽ bị ghi đè. */
export function editPrice(food: Food) {
  const linked = useData.getState().costs.find((c) => c.food === food.id);
  openModal(linked ? <CostForm item={linked} /> : <PriceForm food={food} />);
}
