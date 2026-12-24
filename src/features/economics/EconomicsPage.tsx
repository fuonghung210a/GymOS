import { useState } from 'react';
import { PageHeader, Stat, Tabs } from '@/components/ui';
import { MIN_MONTH_DAYS, PROTEIN_PORTION, spending } from '@/lib/foodCost';
import { fmt, money } from '@/lib/format';
import { useData } from '@/store/data';
import { PriceCard } from './PriceCard';
import { ProductCard } from './ProductCard';
import { ProteinGap } from './ProteinGap';
import { SwapCard, WhereMoneyGoes } from './SpendCards';

const PERIODS = [
  [7, '7 ngày'],
  [30, '30 ngày'],
] as const;

/** Tiền ăn thật theo nhật ký: tốn vào đâu, bù đạm thế nào cho rẻ, đổi món gì. */
export function EconomicsPage() {
  const data = useData();
  const [days, setDays] = useState<7 | 30>(30);
  const spent = spending(data, days);
  const month = !spent.onlyToday && spent.days >= MIN_MONTH_DAYS;
  const scope = spent.onlyToday
    ? 'Mới có bữa của hôm nay, nên số bên dưới chỉ là của hôm nay.'
    : `Tính trên ${spent.days} ngày ghi đủ bữa, không gồm hôm nay` +
      (spent.partial ? `; bỏ ${spent.partial} ngày ghi thiếu.` : '.');

  return (
    <>
      <PageHeader title="Tiền ăn và đạm" />
      <ProteinGap />
      <div className="period-row">
        <Tabs options={PERIODS} value={days} onChange={setDays} label="Khoảng thời gian" />
        <p className="muted">{scope}</p>
      </div>
      <div className="stats">
        <Stat label="Tiền ăn mỗi ngày" value={money(Math.round(spent.perDay / 1000) * 1000)} />
        <Stat
          label="Ước cả tháng"
          value={month ? money(Math.round(spent.perMonth / 10_000) * 10_000) : '—'}
          hint={month ? '30 ngày ăn như vậy' : `Cần ${MIN_MONTH_DAYS} ngày ghi đủ`}
        />
        <Stat
          label={`Mỗi ${PROTEIN_PORTION}g đạm`}
          value={spent.perPortion ? money(Math.round(spent.perPortion / 100) * 100) : '—'}
          hint="Tính cả tinh bột, rau"
        />
        <Stat
          label="Đạm mỗi ngày"
          value={fmt(spent.proteinPerDay)}
          unit={`/ ${fmt(data.goals.protein)}g`}
        />
      </div>
      <div className="grid equal">
        <WhereMoneyGoes spent={spent} />
        <div>
          <SwapCard spent={spent} />
          <PriceCard spent={spent} />
        </div>
      </div>
      <ProductCard />
    </>
  );
}
