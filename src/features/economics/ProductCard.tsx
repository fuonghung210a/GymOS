import { Button, Card, DeleteButton, EditButton, Empty } from '@/components/ui';
import { PROTEIN_PORTION } from '@/lib/foodCost';
import { fmt, money } from '@/lib/format';
import { pricePerGram, rankCosts } from '@/lib/stats';
import { removeItem, saveItem, useData } from '@/store/data';
import { openModal, toast } from '@/store/ui';
import { CostForm } from './CostForm';

/** So vài sản phẩm trước khi mua, ví dụ hai loại whey, theo giá cả gói. */
export function ProductCard() {
  const costs = useData((d) => d.costs);
  const ranked = rankCosts(costs);
  const best = ranked[0];
  // Sản phẩm chưa nhập đạm không xếp hạng được nhưng vẫn phải sửa và xoá được.
  const rows = [...ranked, ...costs.filter((x) => !ranked.includes(x))];
  return (
    <Card
      title="So sản phẩm trước khi mua"
      sub={`Nhập giá và đạm cả gói, xem gói nào rẻ hơn cho ${PROTEIN_PORTION}g đạm`}
      action={
        <Button small icon="plus" onClick={() => openModal(<CostForm />)}>
          Thêm sản phẩm
        </Button>
      }
    >
      {rows.map((x) => {
        const extra = best && x.protein > 0 ? pricePerGram(x) / pricePerGram(best) - 1 : 0;
        return (
          <div className="row-item" key={x.id}>
            <div className="grow">
              <b>{x.name}</b>
              <small>
                {money(x.price)}, {fmt(x.protein, 1)}g đạm
                {x === best && ranked.length > 1 && ', rẻ nhất'}
                {extra >= 0.01 && `, đắt hơn ${Math.round(extra * 100)}%`}
              </small>
            </div>
            <b className={x === best ? 'num pos' : 'num'}>
              {x.protein > 0 ? money(pricePerGram(x) * PROTEIN_PORTION) : '—'}
            </b>
            <span className="row-buttons">
              <EditButton of={x.name} onClick={() => openModal(<CostForm item={x} />)} />
              <DeleteButton
                of={x.name}
                onClick={() => {
                  const { id, ...rest } = x;
                  removeItem('costs', id);
                  toast(`Đã xoá ${x.name}`, () => saveItem('costs', undefined, rest));
                }}
              />
            </span>
          </div>
        );
      })}
      {!rows.length && <Empty>Chưa có sản phẩm nào.</Empty>}
    </Card>
  );
}
