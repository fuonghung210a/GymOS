import { Button, IconButton } from '@/components/ui';
import { dateLabel, shiftDate, today } from '@/lib/date';
import { servingText } from '@/lib/foodText';
import { fmt } from '@/lib/format';
import { findFood, nutrientsOf } from '@/lib/stats';
import type { BodyLog, ChatLog, ChatTurn } from '@/store/ai';
import { dismissLog, dropFromLog, saveLog } from '@/store/chatLog';
import { useData } from '@/store/data';
import { toast } from '@/store/ui';
import type { AppData } from '@/types';

const VITALS: Record<string, [label: string, unit: string]> = {
  weight: ['Cân nặng', ' kg'],
  sleep: ['Ngủ', ' giờ'],
  energy: ['Năng lượng', '/10'],
  soreness: ['Đau mỏi toàn thân', '/10'],
};

const dayText = (date: string) =>
  date === today()
    ? 'hôm nay'
    : date === shiftDate(today(), -1)
      ? 'hôm qua'
      : `ngày ${dateLabel(date)}`;

/** Số đang có trong nhật ký, để biết bấm Ghi sẽ đè lên gì. */
function currentOf(recovery: AppData['recovery'], { what, date }: BodyLog) {
  const entry = recovery.find((x) => x.date === date);
  return what in VITALS ? entry?.[what as 'weight'] : entry?.soreMuscles?.[what];
}

interface Line {
  part: keyof ChatLog;
  index: number;
  title: string;
  detail: string;
}

/** Những gì AI hiểu từ câu vừa kể: xem lại, bỏ dòng sai, rồi bấm Ghi. */
export function ChatLogCard({ turn }: { turn: ChatTurn }) {
  const foods = useData((d) => d.foods);
  const recovery = useData((d) => d.recovery);
  const { id, log, saved } = turn;
  if (!id || !log) return null;

  const lines: Line[] = [
    ...log.foods.map((x, index) => {
      const n = nutrientsOf([x], foods);
      return {
        part: 'foods' as const,
        index,
        title: servingText(findFood(foods, x.food), x.grams),
        detail: `${x.meal}, ${dayText(x.date)} · ${fmt(n.kcal)} kcal, ${fmt(n.p)}g đạm`,
      };
    }),
    ...log.newFoods.map((x, index) => ({
      part: 'newFoods' as const,
      index,
      title: `${x.name}, ${fmt(x.gram)} g`,
      detail: `${x.meal}, ${dayText(x.date)} · khoảng ${fmt(x.kcal)} kcal, ${fmt(x.p)}g đạm. Món mới, AI ước tính`,
    })),
    ...log.body.map((x, index) => {
      const [label, unit] = VITALS[x.what] ?? [`Đau mỏi ${x.what.toLowerCase()}`, '/10'];
      const now = saved ? undefined : currentOf(recovery, x);
      return {
        part: 'body' as const,
        index,
        title: `${label} ${fmt(x.value, 2)}${unit}`,
        detail:
          dayText(x.date).replace(/^./, (c) => c.toUpperCase()) +
          (now !== undefined && now !== x.value ? ` · thay cho ${fmt(now, 2)}${unit}` : ''),
      };
    }),
  ];

  const save = () => {
    const undo = saveLog(id);
    if (undo) toast(`Đã ghi ${lines.length} mục vào nhật ký`, undo);
  };

  return (
    <div className="chat-log">
      <ul>
        {lines.map((x) => (
          <li key={x.part + x.index}>
            <div className="grow">
              {x.title}
              <small>{x.detail}</small>
            </div>
            {!saved && (
              <IconButton
                icon="x"
                label={`Không ghi ${x.title}`}
                onClick={() => dropFromLog(id, x.part, x.index)}
              />
            )}
          </li>
        ))}
      </ul>
      {saved ? (
        <p className="pos">Đã ghi vào nhật ký</p>
      ) : (
        <div className="actions">
          <Button small variant="primary" icon="check" onClick={save}>
            Ghi
          </Button>
          <Button small variant="ghost" onClick={() => dismissLog(id)}>
            Bỏ
          </Button>
        </div>
      )}
    </div>
  );
}
