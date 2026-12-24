import { fmt } from '@/lib/format';
import type { Nutrients } from '@/lib/stats';
import type { Goals } from '@/types';
import { ProgressBar } from './ui';

/** Đã ăn bao nhiêu, còn bao nhiêu. Màu theo bánh tạ: đỏ, vàng, xanh. */
export function MacroPanel({ total, goals }: { total: Nutrients; goals: Goals }) {
  const rows = [
    { label: 'Đạm', value: total.p, goal: goals.protein, color: 'var(--plate-red)' },
    { label: 'Carb', value: total.c, goal: goals.carbs, color: 'var(--plate-yellow)' },
    { label: 'Béo', value: total.f, goal: goals.fat, color: 'var(--plate-blue)' },
  ];
  // Trừ trên số đã làm tròn để khớp với số đang hiện.
  const left = Math.round(goals.kcal) - Math.round(total.kcal);
  return (
    <div className="macros">
      <div className="macro-kcal">
        <strong>{fmt(total.kcal)}</strong>
        <span>/ {fmt(goals.kcal)} kcal</span>
        <b>{left >= 0 ? `còn ${fmt(left)}` : `vượt ${fmt(-left)}`}</b>
      </div>
      <ProgressBar value={total.kcal} goal={goals.kcal} color="var(--text)" />
      <dl>
        {rows.map((m) => {
          const rest = Math.round(m.goal) - Math.round(m.value);
          return (
            <div key={m.label}>
              <dt>{m.label}</dt>
              <dd>
                <ProgressBar value={m.value} goal={m.goal} color={m.color} />
              </dd>
              <dd>
                {fmt(m.value)} / {fmt(m.goal)}g
              </dd>
              <dd>{rest >= 0 ? `còn ${fmt(rest)}g` : `vượt ${fmt(-rest)}g`}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
