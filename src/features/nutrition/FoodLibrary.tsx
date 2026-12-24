import { useState } from 'react';
import { Button, Card, EditButton, Empty, HideButton, RestoreButton } from '@/components/ui';
import { FOOD_CATEGORIES } from '@/data/constants';
import { fmt, money } from '@/lib/format';
import { search } from '@/lib/search';
import { restoreItem, retireItem, useData } from '@/store/data';
import { openModal, toast } from '@/store/ui';
import { FoodForm } from './forms';

const PAGE = 12;

export function FoodLibrary() {
  const foods = useData((d) => d.foods);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const hiddenCount = foods.filter((f) => f.hidden).length;
  const hidden = showHidden && hiddenCount > 0;
  const matches = search(
    foods.filter((f) => Boolean(f.hidden) === hidden && (!category || f.category === category)),
    query,
    (f) => f.category ?? '',
  );

  return (
    <Card
      title="Kho thực phẩm"
      sub="Giá và macro theo khẩu phần; giá trị khởi tạo chỉ là ước tính."
      action={
        <Button small icon="plus" onClick={() => openModal(<FoodForm />)}>
          Tạo thực phẩm
        </Button>
      }
    >
      <div className="browser">
        <input
          type="search"
          aria-label="Tìm thực phẩm"
          placeholder="Tìm thực phẩm..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
        />
        <div className="filters">
          <select
            aria-label="Loại thực phẩm"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Mọi loại</option>
            {FOOD_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {hiddenCount > 0 && (
            <Button variant="ghost" onClick={() => setShowHidden(!hidden)}>
              {hidden ? 'Xem kho chính' : `Đã ẩn (${hiddenCount})`}
            </Button>
          )}
        </div>
        <div className="table-wrap">
          <table className="list-table">
            <thead>
              <tr>
                <th>Thực phẩm</th>
                <th>Khẩu phần (g/ml)</th>
                <th>kcal</th>
                <th>P / C / F (g)</th>
                <th>Chi phí</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {matches.slice(0, limit).map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td data-unit="g/ml">{fmt(f.gram)}</td>
                  <td data-unit="kcal">{fmt(f.kcal)}</td>
                  <td data-label="P / C / F">
                    {fmt(f.p, 1)} / {fmt(f.c, 1)} / {fmt(f.f, 1)}
                  </td>
                  <td>{money(f.price)}</td>
                  <td>
                    {hidden ? (
                      <RestoreButton onClick={() => restoreItem('foods', f.id)} />
                    ) : (
                      <>
                        <EditButton of={f.name} onClick={() => openModal(<FoodForm food={f} />)} />
                        <HideButton
                          of={f.name}
                          onClick={() => {
                            retireItem('foods', f.id);
                            toast(`Đã bỏ “${f.name}” khỏi kho`);
                          }}
                        />
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!matches.length && <Empty>Không tìm thấy thực phẩm.</Empty>}
        {matches.length > limit && (
          <Button variant="ghost" onClick={() => setLimit(limit + PAGE * 2)}>
            Xem thêm ({matches.length - limit})
          </Button>
        )}
      </div>
    </Card>
  );
}
