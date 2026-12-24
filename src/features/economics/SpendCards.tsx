import { Card, Empty, ProgressBar } from '@/components/ui';
import { MIN_MONTH_DAYS, swaps, type Spending } from '@/lib/foodCost';
import { shortName } from '@/lib/foodText';
import { fmt, money } from '@/lib/format';
import { useData } from '@/store/data';

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Món nào lấy nhiều tiền, và có mang lại đạm tương xứng không. */
export function WhereMoneyGoes({ spent }: { spent: Spending }) {
  const top = spent.foods.filter((x) => x.money > 0).slice(0, 7);
  const max = Math.max(...top.map((x) => Math.max(x.moneyShare, x.proteinShare)));
  const waste =
    !spent.onlyToday && top.find((x) => x.moneyShare >= 0.12 && x.proteinShare < x.moneyShare / 2);
  return (
    <Card title="Tiền đi đâu" sub="Phần của mỗi món trong tổng tiền ăn và tổng đạm">
      {!top.length && <Empty>Chưa có bữa nào có giá.</Empty>}
      {top.length > 0 && (
        <>
          <p className="share-key" aria-hidden="true">
            <i className="money" /> Tiền <i className="protein" /> Đạm
          </p>
          <div className="shares">
            {top.map(({ food, money: spend, moneyShare, proteinShare }) => (
              <div key={food.id}>
                <div className="between">
                  <b>{shortName(food)}</b>
                  <span className="num">{money(round(spend / spent.days, 100))}/ngày</span>
                </div>
                <ProgressBar value={moneyShare} goal={max} color="var(--plate-yellow)" />
                <ProgressBar value={proteinShare} goal={max} color="var(--plate-red)" />
                <small>
                  {percent(moneyShare)} tiền, {percent(proteinShare)} đạm
                </small>
              </div>
            ))}
          </div>
          {waste && (
            <p className="share-note">
              <b>{shortName(waste.food)}</b> chiếm {percent(waste.moneyShare)} tiền nhưng chỉ{' '}
              {percent(waste.proteinShare)} đạm. Nếu ăn chủ yếu để lấy đạm thì đây là chỗ nên bớt
              trước.
            </p>
          )}
        </>
      )}
    </Card>
  );
}

const grams = (value: number) => `${fmt(Math.max(5, Math.round(value / 5) * 5))} g`;

export function SwapCard({ spent }: { spent: Spending }) {
  const data = useData();
  const found = swaps(data, spent);
  const total = found.reduce((sum, x) => sum + x.perMonth, 0);
  return (
    <Card
      title={
        total ? `Đổi món, bớt khoảng ${money(round(total))} mỗi tháng` : 'Đổi món để tiết kiệm'
      }
      sub={total ? 'Tính khi đổi một nửa số lần ăn, đạm giữ nguyên' : undefined}
    >
      {found.map((x) => (
        <div className="row-item" key={x.from.id}>
          <div className="grow">
            <b>
              {shortName(x.from)} sang {shortName(x.to)}
            </b>
            <small>Cứ 100 g thay bằng {grams(x.toGrams)} là cùng số đạm</small>
          </div>
          <b className="num pos">−{money(round(x.perMonth))}</b>
        </div>
      ))}
      {!found.length && (
        <p className="muted readiness-empty">
          {spent.days < MIN_MONTH_DAYS || spent.onlyToday
            ? `Ghi đủ bữa ${MIN_MONTH_DAYS} ngày để biết đổi món nào thì bớt được nhiều nhất.`
            : 'Các món đạm bạn đang ăn đã thuộc loại rẻ, không có gì đáng đổi.'}
        </p>
      )}
      {found.length > 0 && (
        <p className="footnote">
          Chỉ so đạm, calo và giá. Cá béo, sữa còn có chất khác nên không cần bỏ hẳn.
        </p>
      )}
    </Card>
  );
}

const round = (v: number, to = 1000) => Math.round(v / to) * to;
