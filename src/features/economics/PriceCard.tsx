import { useState } from 'react';
import { Card, EditButton, Empty, ProgressBar, Tabs } from '@/components/ui';
import {
  costPerProtein,
  isEstimate,
  isProteinFood,
  PROTEIN_PORTION,
  type Spending,
} from '@/lib/foodCost';
import { shortName } from '@/lib/foodText';
import { money } from '@/lib/format';
import { useData } from '@/store/data';
import { editPrice } from './PriceForm';

const VIEWS = [
  ['mine', 'Món bạn ăn'],
  ['all', 'Cả kho'],
] as const;
const SHORT = 8;

/** Xếp hạng giá đạm của các món, sửa giá ngay tại chỗ. */
export function PriceCard({ spent }: { spent: Spending }) {
  const foods = useData((d) => d.foods);
  const [view, setView] = useState<'mine' | 'all'>('mine');
  const [more, setMore] = useState(false);
  const eaten = new Set(spent.foods.map((x) => x.food.id));
  const ranked = foods
    .filter((f) => !f.hidden && isProteinFood(f) && (view === 'all' || eaten.has(f.id)))
    .sort((a, b) => costPerProtein(a) - costPerProtein(b));
  const shown = more ? ranked : ranked.slice(0, SHORT);
  const max = Math.max(...shown.map(costPerProtein));
  // Sửa giá món tốn tiền nhất trước thì các con số trên trang đúng lên nhanh nhất.
  const guessed = spent.foods.filter((x) => x.money > 0 && isEstimate(x.food));

  return (
    <Card title="Giá đạm từng món" sub={`Tiền cho ${PROTEIN_PORTION}g đạm, rẻ nhất ở trên`}>
      {guessed.length > 0 && (
        <p className="price-note">
          {guessed.length} món bạn ăn vẫn dùng giá ước tính có sẵn. Nên nhập giá thật cho{' '}
          {guessed.slice(0, 3).map(({ food }, i) => (
            <span key={food.id}>
              {i > 0 && ', '}
              <button type="button" className="link" onClick={() => editPrice(food)}>
                {shortName(food)}
              </button>
            </span>
          ))}{' '}
          trước vì tốn tiền nhất.
        </p>
      )}
      <Tabs options={VIEWS} value={view} onChange={setView} label="Nhóm món" />
      {!ranked.length && <Empty>Chưa ghi món đạm nào.</Empty>}
      <div className="price-rows">
        {shown.map((f) => (
          <div key={f.id}>
            <span>
              {shortName(f)}
              {isEstimate(f) && <small>giá ước tính</small>}
            </span>
            <ProgressBar value={costPerProtein(f)} goal={max} />
            <b className="num">
              {money(Math.round((costPerProtein(f) * PROTEIN_PORTION) / 100) * 100)}
            </b>
            <EditButton of={`giá ${f.name}`} onClick={() => editPrice(f)} />
          </div>
        ))}
      </div>
      {ranked.length > SHORT && (
        <button type="button" className="link more-days" onClick={() => setMore(!more)}>
          {more ? 'Thu gọn' : `Xem cả ${ranked.length} món`}
        </button>
      )}
    </Card>
  );
}
