import { Button, Card } from '@/components/ui';
import { mealByHour } from '@/features/nutrition/forms';
import { today } from '@/lib/date';
import { leftToday, proteinOptions, type ProteinOption } from '@/lib/foodCost';
import { servingText } from '@/lib/foodText';
import { fmt, money } from '@/lib/format';
import { logMeal, removeMeal, useData } from '@/store/data';
import { toast } from '@/store/ui';

/** Hôm nay còn thiếu bao nhiêu đạm và bù bằng gì cho rẻ, ghi luôn bằng một chạm. */
export function ProteinGap() {
  const data = useData();
  const left = leftToday(data);
  const need = Math.round(left.protein);
  if (data.goals.protein <= 0) return null;

  if (need < 5)
    return (
      <Card panel title="Hôm nay đã đủ đạm" sub="Không cần mua thêm gì cho mục tiêu này">
        <p className="muted readiness-empty">
          Bữa còn lại cứ ăn theo calo, ưu tiên rau và tinh bột cho rẻ.
        </p>
      </Card>
    );

  const options = proteinOptions(data, need, left.kcal);
  const log = ({ food, grams, protein }: ProteinOption) => {
    const ids = logMeal(today(), mealByHour(), [{ food: food.id, grams }]);
    toast(`Đã ghi ${food.name}, thêm ${fmt(protein)}g đạm`, () => ids.forEach(removeMeal));
  };
  return (
    <Card
      panel
      title={`Hôm nay còn thiếu ${fmt(need)}g đạm`}
      sub={
        left.kcal > 0
          ? `Còn ${fmt(left.kcal)} kcal. Cách bù rẻ nhất, món hay ăn lên trước.`
          : 'Đã hết calo của ngày, nên chỉ gợi ý món ít calo.'
      }
    >
      {options.map((o) => (
        <div className="row-item" key={o.food.id}>
          <div className="grow">
            <b>{servingText(o.food, o.grams)}</b>
            <small>
              {fmt(o.protein)}g đạm, {fmt(o.kcal)} kcal
            </small>
          </div>
          <b className="num">{money(o.money)}</b>
          <Button small icon="plus" aria-label={`Ghi ${o.food.name}`} onClick={() => log(o)}>
            Ghi
          </Button>
        </div>
      ))}
      {!options.length && (
        <p className="muted readiness-empty">Kho chưa có món đạm nào hợp với phần còn lại.</p>
      )}
      {need > 45 && options.length > 0 && (
        <p className="footnote">
          Mỗi món tính cho một lần ăn, khoảng 40g đạm. Phần còn lại nên để bữa sau.
        </p>
      )}
    </Card>
  );
}
