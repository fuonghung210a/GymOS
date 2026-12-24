import type { RecoveryValues } from '@/types';
import { VITAL_LIMITS } from '@/lib/quickLog';
import { useAi, type ChatLog, type ChatTurn } from './ai';
import { addFood, logFoods, logRecovery, retireItem, useData } from './data';

const patchTurn = (id: string, patch: Partial<ChatTurn>) =>
  useAi.setState((s) => ({ chat: s.chat.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

/** Bỏ một dòng khỏi đề xuất, hoặc cả đề xuất khi không còn dòng nào. */
export function dropFromLog(id: string, part: keyof ChatLog, index: number) {
  const log = useAi.getState().chat.find((x) => x.id === id)?.log;
  if (!log) return;
  const next = { ...log, [part]: log[part].filter((_, i) => i !== index) };
  const left = next.foods.length + next.newFoods.length + next.body.length;
  patchTurn(id, { log: left ? next : undefined });
}

export const dismissLog = (id: string) => patchTurn(id, { log: undefined });

/** Ghi đề xuất vào nhật ký, trả về hàm hoàn tác. Bấm hai lần thì chỉ ghi một lần. */
export function saveLog(id: string): (() => void) | null {
  const turn = useAi.getState().chat.find((x) => x.id === id);
  if (!turn?.log || turn.saved) return null;
  const { newFoods, body } = turn.log;
  // Món tự thêm có thể đã bị xoá khỏi kho sau khi AI đề xuất.
  const known = new Set(useData.getState().foods.map((f) => f.id));
  const foods = turn.log.foods.filter((x) => known.has(x.food));

  const added = newFoods.map(({ date, meal, ...food }) => ({
    food: addFood({ ...food, category: 'Món ăn' }),
    grams: food.gram,
    date,
    meal,
  }));
  const undoFoods = logFoods([...foods, ...added]);

  const byDate = new Map<string, RecoveryValues>();
  for (const { what, value, date } of body) {
    const values = byDate.get(date) ?? {};
    if (what in VITAL_LIMITS) Object.assign(values, { [what]: value });
    else {
      // Chấm thêm một nhóm cơ thì giữ các nhóm đã chấm trong ngày.
      const before = useData.getState().recovery.find((x) => x.date === date)?.soreMuscles;
      values.soreMuscles = { ...before, ...values.soreMuscles, [what]: value };
    }
    byDate.set(date, values);
  }
  const undoBody = [...byDate].map(([date, values]) => logRecovery(date, values));

  patchTurn(id, { saved: true });
  return () => {
    undoFoods();
    undoBody.forEach((undo) => undo());
    added.forEach((x) => retireItem('foods', x.food));
    patchTurn(id, { saved: false });
  };
}
