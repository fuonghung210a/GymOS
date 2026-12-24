import { Field, FormModal, NumberField, SelectField } from '@/components/form';
import { num } from '@/lib/format';
import { saveItem, syncLinkedPrices, useData } from '@/store/data';
import { closeModal, toast } from '@/store/ui';
import type { CostItem } from '@/types';

/** Một sản phẩm để so giá trước khi mua, ghi theo cả gói. */
export function CostForm({ item }: { item?: CostItem }) {
  const foods = useData((d) => d.foods).filter((f) => f.p > 0 && !f.hidden);
  return (
    <FormModal
      title={item ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}
      onSubmit={(v) => {
        saveItem('costs', item?.id, {
          name: v.name,
          price: num(v.price),
          protein: num(v.protein),
          food: v.food,
        });
        syncLinkedPrices();
        closeModal();
        toast('Đã lưu sản phẩm');
      }}
    >
      <Field label="Tên sản phẩm" name="name" defaultValue={item?.name} />
      <NumberField
        label="Giá cả gói / thùng (VNĐ)"
        name="price"
        step="1"
        defaultValue={item?.price ?? 0}
      />
      <NumberField
        label="Tổng protein cả gói (g)"
        name="protein"
        min="0.1"
        defaultValue={item?.protein ?? 0}
      />
      <SelectField
        label="Dùng giá này cho thực phẩm (không bắt buộc)"
        name="food"
        options={[['', 'Không liên kết'], ...foods.map((f): [string, string] => [f.id, f.name])]}
        defaultValue={item?.food}
      />
      <p className="footnote">Ví dụ: thùng 48 hộp, mỗi hộp 5,8g protein → nhập 278,4g.</p>
    </FormModal>
  );
}
