import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '@/components/form';
import { Icon } from '@/components/Icon';
import { Button, Tabs } from '@/components/ui';
import { MEAL_TYPES } from '@/data/constants';
import { FoodForm, mealByHour, MealForm } from '@/features/nutrition/forms';
import { openWorkoutText } from '@/features/training/WorkoutTextForm';
import { shiftDate } from '@/lib/date';
import { amountLabel, gramsFor, parseAmount, splitFoods, type FoodAmount } from '@/lib/foodText';
import { fmt } from '@/lib/format';
import { frequentFoods, parseQuick } from '@/lib/quickLog';
import { sorenessText } from '@/lib/readiness';
import { search } from '@/lib/search';
import { countUsage, findFood, nutrientsOf, setLabel } from '@/lib/stats';
import { exerciseUsage, looksLikeWorkout, parseWorkout } from '@/lib/workoutText';
import { logMeal, logRecovery, removeMeal, useData } from '@/store/data';
import { openModal, setUi, toast, useUi } from '@/store/ui';
import type { Food, RecoveryMetric } from '@/types';

const VITAL_LABELS: [RecoveryMetric, string, string][] = [
  ['weight', 'Cân nặng', ' kg'],
  ['sleep', 'Ngủ', ' giờ'],
  ['energy', 'Năng lượng', '/10'],
  ['soreness', 'Đau mỏi toàn thân', '/10'],
];
const MEAL_OPTIONS = MEAL_TYPES.map((m) => [m, m] as const);

const shortName = (food: Food) => food.name.replace(/\s*\(.*\)$/, '');
/** "3 quả" hoặc "90 g", không kèm phần trong ngoặc. */
const shortAmount = (food: Food, grams: number) =>
  amountLabel(food, grams)
    .replace(/\s*\(.*\)$/, '')
    .replace('g/ml', 'g');

export const QUICK_INPUT_ID = 'quickLog';

/** Gõ một câu rồi Enter là ghi luôn: món ăn, cân nặng, giấc ngủ. Ghi nhầm thì hoàn tác. */
export function QuickLog({ date, focus }: { date: string; focus?: boolean }) {
  const allFoods = useData((d) => d.foods);
  const meals = useData((d) => d.meals);
  const combos = useData((d) => d.combos);
  const exercises = useData((d) => d.exercises);
  const workouts = useData((d) => d.workouts);
  const pickedMeal = useUi((s) => s.quickMeal);
  const meal = pickedMeal || mealByHour();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (focus) inputRef.current?.focus();
  }, [focus]);

  const foods = useMemo(() => allFoods.filter((f) => !f.hidden), [allFoods]);
  const usage = useMemo(() => countUsage(meals.slice(-100).map((m) => m.food)), [meals]);
  const frequent = useMemo(() => frequentFoods(meals, foods), [meals, foods]);

  const entry = parseQuick(text, foods, usage);
  // Gõ nhầm buổi tập vào đây thì chuyển sang form ghi buổi tập, mang theo câu đã gõ.
  const lifts = looksLikeWorkout(text)
    ? parseWorkout(text, exercises, exerciseUsage(workouts)).items.filter((x) => x.exercise)
    : [];
  const vitals = VITAL_LABELS.flatMap(([key, label, unit]) =>
    entry.vitals[key] === undefined ? [] : [`${label} ${fmt(entry.vitals[key], 2)}${unit}`],
  );
  const { soreMuscles } = entry.vitals;
  if (soreMuscles) vitals.push(`Đau mỏi ${sorenessText({ soreMuscles }).toLowerCase()}`);
  // Chỉ một món thì cho chọn trong các món gần giống; nhiều món thì đọc cả câu.
  const single = !vitals.length && splitFoods(entry.foodText).length === 1;
  const { query, quantity, metric } = parseAmount(entry.foodText);
  const matches =
    single && query
      ? search(foods, query, (f) => f.category ?? '', usage)
          .slice(0, 5)
          .map((food) => ({ food: food.id, grams: gramsFor(food, quantity, metric) }))
      : [];
  const selected = Math.min(active, matches.length - 1);

  const describe = (x: FoodAmount) => {
    const food = findFood(allFoods, x.food);
    return `${shortName(food)} ${shortAmount(food, x.grams)}`;
  };

  /** Chấm thêm một nhóm cơ thì giữ các nhóm đã chấm trong ngày. */
  const vitalsToSave = () => {
    const before = useData.getState().recovery.find((x) => x.date === date)?.soreMuscles;
    return soreMuscles
      ? { ...entry.vitals, soreMuscles: { ...before, ...soreMuscles } }
      : entry.vitals;
  };

  const save = (items: FoodAmount[], withVitals = false) => {
    if (!items.length && !(withVitals && vitals.length)) return;
    const ids = logMeal(date, meal, items);
    const undoVitals = withVitals && vitals.length ? logRecovery(date, vitalsToSave()) : null;
    const said = [
      items.length === 1 ? describe(items[0]) : items.length > 1 && `${items.length} món`,
      ...(withVitals ? vitals : []),
    ].filter(Boolean);
    toast(`Đã ghi ${said.join(' · ')}`, () => {
      ids.forEach(removeMeal);
      undoVitals?.();
    });
    setActive(0);
  };

  const submit = () => {
    if (lifts.length) {
      openWorkoutText(text, date);
      setText('');
      return;
    }
    if (single) {
      if (!matches.length) return;
      save([matches[selected]]);
      setText('');
      return;
    }
    save(entry.foods, true);
    // Giữ lại phần chưa hiểu để sửa, phần đã ghi thì xoá.
    if (entry.foods.length || vitals.length) setText(entry.unknown.join(', '));
  };

  const typing = Boolean(text.trim());
  const count = entry.foods.length + vitals.length;
  const yesterday = meals.filter((m) => m.date === shiftDate(date, -1) && m.meal === meal);
  const loggedNow = meals.some((m) => m.date === date && m.meal === meal);

  return (
    <div className="quick">
      <form
        className="quick-bar"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          id={QUICK_INPUT_ID}
          ref={inputRef}
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          aria-label="Ghi nhanh món ăn, cân nặng, giấc ngủ"
          placeholder="3 trứng, 200g cơm, cân 72,4, ngủ 7"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
            if (!move || !matches.length) return;
            e.preventDefault();
            setActive((selected + move + matches.length) % matches.length);
          }}
        />
        <Button
          variant="primary"
          type="submit"
          disabled={!lifts.length && (single ? !matches.length : !count)}
        >
          {lifts.length ? 'Xem lại' : 'Ghi'}
        </Button>
      </form>

      {lifts.length > 0 && (
        <ul className="quick-read">
          {lifts.map((x, i) => (
            <li key={i}>
              {x.exercise!.name}: {x.sets.map(setLabel).join(', ')}
            </li>
          ))}
        </ul>
      )}

      {!lifts.length && !(typing && !entry.foodText) && (
        <Tabs
          options={MEAL_OPTIONS}
          value={meal}
          onChange={(quickMeal) => setUi({ quickMeal })}
          label="Ghi vào bữa"
        />
      )}

      {typing && !lifts.length && single && (
        <div className="food-results">
          {matches.map((x, i) => {
            const food = findFood(foods, x.food);
            const n = nutrientsOf([x], foods);
            return (
              <button
                type="button"
                key={x.food}
                className={i === selected ? 'active' : ''}
                onClick={() => {
                  save([x]);
                  setText('');
                  inputRef.current?.focus();
                }}
              >
                <span className="grow">
                  <b>{food.name}</b>
                  <small>{amountLabel(food, x.grams)}</small>
                </span>
                <span className="num">
                  {fmt(n.kcal)} kcal · {fmt(n.p, 1)}g đạm
                </span>
              </button>
            );
          })}
          {!matches.length && query && (
            <Button icon="plus" onClick={() => openModal(<FoodForm name={query} />)}>
              Tạo món “{query}”
            </Button>
          )}
        </div>
      )}

      {typing && !lifts.length && !single && (
        <ul className="quick-read">
          {entry.foods.map((x, i) => (
            <li key={i}>{describe(x)}</li>
          ))}
          {vitals.map((x) => (
            <li key={x}>{x}</li>
          ))}
          {entry.unknown.map((x) => (
            <li key={x} className="warn">
              Chưa hiểu “{x}”
            </li>
          ))}
        </ul>
      )}

      {!typing && (
        <div className="quick-picks">
          {yesterday.length > 0 && !loggedNow && (
            <button
              type="button"
              className="pick strong"
              onClick={() => save(yesterday.map(({ food, grams }) => ({ food, grams })))}
            >
              {meal} như hôm trước <small>{yesterday.length} món</small>
            </button>
          )}
          {combos.map((c) => (
            <button type="button" className="pick strong" key={c.id} onClick={() => save(c.items)}>
              {c.name} <small>{c.items.length} món</small>
            </button>
          ))}
          {frequent.map((x) => {
            const food = findFood(foods, x.food);
            return (
              <button type="button" className="pick" key={x.food} onClick={() => save([x])}>
                {shortName(food)} <small>{shortAmount(food, x.grams)}</small>
              </button>
            );
          })}
          <button
            type="button"
            className="pick plain"
            onClick={() => openModal(<MealForm date={date} mealType={meal} />)}
          >
            <Icon name="camera" /> Form đầy đủ, ảnh, AI
          </button>
        </div>
      )}
    </div>
  );
}

/** Đọc ngày từ store, để hộp mở sẵn từ hôm trước vẫn ghi vào hôm nay. */
const QuickLogModal = () => (
  <Modal title="Ghi nhanh hôm nay" ownFocus>
    <QuickLog date={useUi((s) => s.day)} focus />
  </Modal>
);

/** Đưa con trỏ về ô Ghi nhanh có sẵn trên trang, không có thì mở hộp Ghi nhanh. */
export function openQuickLog() {
  const inline = document.getElementById(QUICK_INPUT_ID);
  if (inline) {
    inline.scrollIntoView({ block: 'center' });
    inline.focus();
    return;
  }
  openModal(<QuickLogModal />);
}
