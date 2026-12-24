import { NumberInput } from '@/components/form';
import { MacroPanel } from '@/components/MacroPanel';
import { Button, Card, DeleteButton, Empty, IconButton, PageHeader } from '@/components/ui';
import { MEAL_TYPES } from '@/data/constants';
import { MealIdeasCard } from '@/features/ai/AiCards';
import { openQuickLog, QuickLog } from '@/features/log/QuickLog';
import { GoalsForm } from '@/features/settings/GoalsForm';
import { dateLabel, shiftDate, today } from '@/lib/date';
import { hasUnit, portionGrams } from '@/lib/foodText';
import { fmt, money } from '@/lib/format';
import { findFood, nutrientsOf, nutrientsOn } from '@/lib/stats';
import { removeItem, removeMeal, setMealGrams, useData } from '@/store/data';
import { openModal, setUi, toast, useUi } from '@/store/ui';
import type { Meal } from '@/types';
import { FoodLibrary } from './FoodLibrary';
import { CopyMealForm, MealForm } from './forms';
import { WeekCard } from './WeekCard';

/** Một món đã ghi: sửa lượng ngay tại hàng, bấm tên để sửa đầy đủ. */
function MealRow({ meal }: { meal: Meal }) {
  const foods = useData((d) => d.foods);
  const food = findFood(foods, meal.food);
  const n = nutrientsOf([meal], foods);
  const units = Math.round((meal.grams / portionGrams(food)) * 100) / 100;
  // Lượng chẵn theo quả, bát... thì hiện theo đơn vị đó, còn lại theo gram.
  const byUnit = hasUnit(food) && Number.isInteger(units * 4);
  return (
    <div className="log-row">
      <button
        type="button"
        className="log-name"
        onClick={() => openModal(<MealForm meal={meal} />)}
      >
        {food.name}
      </button>
      <label className="log-amount">
        <NumberInput
          label={`Lượng ${food.name}`}
          value={byUnit ? units : Math.round(meal.grams * 100) / 100}
          onChange={(v) => setMealGrams(meal.id, byUnit ? v * portionGrams(food) : v)}
        />
        <span>{byUnit ? food.unit : 'g'}</span>
      </label>
      <span className="num log-kcal">{fmt(n.kcal)} kcal</span>
      <span className="num log-protein">{fmt(n.p, 1)}g đạm</span>
      <span className="num log-price">{money(n.price)}</span>
      <IconButton
        icon="x"
        label={`Xoá ${food.name}`}
        onClick={() => toast(`Đã xoá ${food.name}`, removeMeal(meal.id))}
      />
    </div>
  );
}

function DateNav({ date }: { date: string }) {
  const go = (nutritionDate: string) => nutritionDate && setUi({ nutritionDate });
  return (
    <div className="date-nav">
      <IconButton icon="left" label="Ngày trước" onClick={() => go(shiftDate(date, -1))} />
      <input
        type="date"
        aria-label="Ngày đang xem"
        value={date}
        onChange={(e) => go(e.target.value)}
      />
      <IconButton icon="right" label="Ngày sau" onClick={() => go(shiftDate(date, 1))} />
      {date !== today() && (
        <Button small onClick={() => go(today())}>
          Về hôm nay
        </Button>
      )}
    </div>
  );
}

function ComboCard({ date }: { date: string }) {
  const combos = useData((d) => d.combos);
  const foods = useData((d) => d.foods);
  if (!combos.length) return null;
  return (
    <Card title="Bữa hay ăn" sub="Có sẵn trong ô Ghi nhanh; mở ở đây để chỉnh trước khi ghi">
      {combos.map((c) => (
        <div className="row-item" key={c.id}>
          <div className="grow">
            <b>{c.name}</b>
            <small>
              {c.items.map((x) => findFood(foods, x.food).name).join(', ')} ·{' '}
              {fmt(nutrientsOf(c.items, foods).kcal)} kcal
            </small>
          </div>
          <Button small onClick={() => openModal(<MealForm date={date} items={c.items} />)}>
            Chỉnh rồi ghi
          </Button>
          <DeleteButton
            of={c.name}
            onClick={() => {
              if (confirm(`Xoá bữa mẫu “${c.name}”? Nhật ký đã ghi vẫn được giữ.`))
                removeItem('combos', c.id);
            }}
          />
        </div>
      ))}
    </Card>
  );
}

export function NutritionPage() {
  const data = useData();
  const date = useUi((s) => s.nutritionDate);
  const total = nutrientsOn(data, date);
  const meals = data.meals.filter((m) => m.date === date);
  const groups = MEAL_TYPES.map((type) => ({
    type,
    items: meals.filter((m) => m.meal === type),
  })).filter((g) => g.items.length);
  const title = date === today() ? 'Ăn uống hôm nay' : `Ăn uống ngày ${dateLabel(date)}`;

  return (
    <>
      <PageHeader title={title} action={<DateNav date={date} />} />
      <QuickLog key={date} date={date} />
      <div className="grid two">
        <Card
          title="Đã ghi"
          action={
            <button
              type="button"
              className="link"
              onClick={() => openModal(<CopyMealForm date={date} />)}
            >
              Chép bữa cũ
            </button>
          }
        >
          {groups.map((g) => {
            const sum = nutrientsOf(g.items, data.foods);
            return (
              <section className="log-meal" key={g.type}>
                <h3>
                  {g.type}
                  <small>
                    {fmt(sum.kcal)} kcal, {fmt(sum.p, 1)}g đạm
                  </small>
                  <IconButton
                    icon="plus"
                    label={`Ghi thêm vào bữa ${g.type}`}
                    onClick={() => {
                      setUi({ quickMeal: g.type });
                      openQuickLog();
                    }}
                  />
                </h3>
                {g.items.map((m) => (
                  <MealRow key={m.id} meal={m} />
                ))}
              </section>
            );
          })}
          {!meals.length && (
            <Empty>
              Chưa ghi gì trong ngày này. Gõ vào ô phía trên, ví dụ “2 bát cơm, 3 trứng”.
            </Empty>
          )}
        </Card>
        <div>
          <Card
            title="So với mục tiêu"
            action={
              <button type="button" className="link" onClick={() => openModal(<GoalsForm />)}>
                Đổi mục tiêu
              </button>
            }
          >
            <MacroPanel total={total} goals={data.goals} />
            <p className="cost-line">
              Tiền ăn <b>{money(total.price)}</b>
              {total.p > 0 && <>, {money((25 * total.price) / total.p)} cho mỗi 25g đạm</>}
            </p>
          </Card>
          <WeekCard date={date} />
        </div>
      </div>
      <MealIdeasCard date={date} />
      <ComboCard date={date} />
      <FoodLibrary />
    </>
  );
}
