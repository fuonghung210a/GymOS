import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Field, FormModal, NumberField, sameLabel, SelectField } from '@/components/form';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { FOOD_CATEGORIES, MEAL_TYPES } from '@/data/constants';
import { dateLabel } from '@/lib/date';
import {
  amountLabel,
  hasUnit,
  matchFoods,
  parseFoods,
  portionGrams,
  type FoodAmount,
} from '@/lib/foodText';
import { fmt, money, num, uid } from '@/lib/format';
import { mealByHour } from '@/lib/mealWords';
import { shrinkPhoto } from '@/lib/photo';
import { countUsage, findFood, nutrientsOf } from '@/lib/stats';
import { aiErrorText, readMeal, toFood, type Correction, type ReadFood } from '@/store/ai';
import { addFood, logMeal, saveItem, syncLinkedPrices, useData } from '@/store/data';
import { useSync } from '@/store/sync';
import { closeModal, openModal, setUi, toast } from '@/store/ui';
import type { Food, Meal } from '@/types';

interface Row {
  key: string;
  food: string;
  amount: string;
  /** Tính theo đơn vị (quả, bát...) thay vì gram. */
  byUnit: boolean;
  /** Món chưa có trong kho: chỉ thêm vào kho khi lưu bữa ăn. */
  fresh?: Food;
  /** Lần nhờ AI đã đọc ra dòng này; đọc lại lần nào thì chỉ thay dòng của lần đó. */
  ask?: string;
  unsure?: boolean;
}

function toRow(foods: Food[], { food: id, grams }: FoodAmount): Row {
  const food = findFood(foods, id);
  const units = grams / portionGrams(food);
  const byUnit = hasUnit(food) && Number.isInteger(Math.round(units * 1e6) / 1e6 / 0.25);
  return {
    key: uid(),
    food: id,
    byUnit,
    amount: String(Math.round((byUnit ? units : grams) * 100) / 100),
  };
}

/** Dòng cho món AI đọc được; món mới giữ tạm trong form nên bỏ ngang thì kho không bị thừa món. */
function aiRow(foods: Food[], read: ReadFood, ask: string): Row {
  const fresh = 'newFood' in read ? { id: uid(), ...toFood(read.newFood) } : undefined;
  const item = 'item' in read ? read.item : { food: fresh!.id, grams: read.newFood.gram };
  return {
    ...toRow(fresh ? [fresh] : foods, item),
    ask,
    unsure: read.unsure,
    ...(fresh && { fresh }),
  };
}

interface FoodSearchProps {
  onAdd: (items: FoodAmount[]) => void;
  reading: boolean;
  /** Nhờ AI đọc câu đang gõ và ảnh; trả về phần chữ nên giữ lại trong ô, null khi chưa đọc được. */
  onAskAi: (text: string, file?: File) => Promise<string | null>;
  /** Món đã chọn: nằm trên gợi ý sẵn có, nhưng dưới kết quả đang tìm. */
  children?: ReactNode;
}

function FoodSearch({ onAdd, reading, onAskAi, children }: FoodSearchProps) {
  const allFoods = useData((d) => d.foods);
  const meals = useData((d) => d.meals);
  const [text, setText] = useState('');
  const signedIn = useSync((s) => Boolean(s.email));
  const foods = useMemo(() => allFoods.filter((f) => !f.hidden), [allFoods]);
  const usage = useMemo(() => countUsage(meals.slice(-100).map((m) => m.food)), [meals]);

  const read = parseFoods(text, foods, usage);
  const many = read.items.length + read.unknown.length > 1;
  const parsed = many ? read : null;
  const { query, matches } = matchFoods(text, foods, usage, (f) => f.category ?? '');
  const results = many
    ? []
    : matches.slice(0, 6).map((x) => ({ food: findFood(foods, x.food), grams: x.grams }));

  const add = (items: FoodAmount[]) => {
    if (!items.length) return;
    onAdd(items);
    setText('');
  };
  const addTyped = () =>
    add(
      parsed ? parsed.items : results.slice(0, 1).map((r) => ({ food: r.food.id, grams: r.grams })),
    );

  const askAi = async (file?: File) => {
    const left = await onAskAi(text.trim(), file);
    if (left !== null) setText(left);
  };

  const typing = Boolean(text.trim());
  const list = !many && (
    <div className="food-results">
      {results.map(({ food, grams }) => (
        <button type="button" key={food.id} onClick={() => add([{ food: food.id, grams }])}>
          <span className="grow">
            <b>{food.name}</b>
            <small>
              {amountLabel(food, grams)} · {fmt((grams / food.gram) * food.kcal)} kcal ·{' '}
              {fmt((grams / food.gram) * food.p, 1)}g đạm
            </small>
          </span>
          <Icon name="plus" />
        </button>
      ))}
      {!results.length && (
        <Button icon="plus" onClick={() => openModal(<FoodForm name={query} />)}>
          Tạo thực phẩm “{query}”
        </Button>
      )}
    </div>
  );

  return (
    <>
      <div className="field">
        <label htmlFor="foodSearch">Thêm món</label>
        <input
          id="foodSearch"
          type="search"
          autoComplete="off"
          placeholder="Ví dụ: 3 trứng, 200g cơm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (text.trim()) addTyped();
          }}
        />
        {parsed && (
          <div className="quick-add">
            <p className="subtext">
              {parsed.items
                .map((x) => {
                  const f = findFood(foods, x.food);
                  return `${f.name}: ${amountLabel(f, x.grams)}`;
                })
                .join('; ')}
              {parsed.unknown.length > 0 && (
                <span className="warn"> Chưa có trong kho: {parsed.unknown.join(', ')}</span>
              )}
            </p>
            <Button icon="plus" disabled={!parsed.items.length} onClick={addTyped}>
              Thêm {parsed.items.length} món
            </Button>
          </div>
        )}
        {signedIn && (
          <div className="actions">
            {typing && (
              <Button icon="bot" disabled={reading} onClick={() => void askAi()}>
                {reading ? 'AI đang đọc…' : 'Nhờ AI đọc câu này'}
              </Button>
            )}
            <PhotoButton disabled={reading} onPick={(file) => void askAi(file)}>
              Chụp món ăn
            </PhotoButton>
          </div>
        )}
        {typing && list}
      </div>
      {children}
      {!typing && list}
    </>
  );
}

/** Nút chụp hoặc chọn một ảnh. */
export function PhotoButton({
  disabled,
  onPick,
  children,
}: {
  disabled?: boolean;
  onPick: (file: File) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button icon="camera" disabled={disabled} onClick={() => ref.current?.click()}>
        {children}
      </Button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Xoá để chọn lại đúng ảnh đó vẫn được.
          e.target.value = '';
          if (file) onPick(file);
        }}
      />
    </>
  );
}

/** Ảnh và câu đã nhờ AI đọc, cùng chỗ để nói lại khi AI đọc chưa đúng. */
function AiReadPanel({
  photo,
  reading,
  count,
  onFix,
}: {
  photo?: string;
  reading: boolean;
  /** Số món AI đọc được còn trong form. */
  count: number;
  onFix: (said: string) => Promise<boolean>;
}) {
  const [said, setSaid] = useState('');
  const fix = async () => {
    if (said.trim() && !reading && (await onFix(said.trim()))) setSaid('');
  };
  return (
    <div className="ai-read">
      {photo && <img src={photo} alt="Ảnh bữa ăn đã chọn" />}
      <div className="grow">
        <p role="status">
          {reading
            ? photo
              ? 'AI đang xem ảnh…'
              : 'AI đang đọc…'
            : count
              ? `AI đọc được ${count} món, xem lại rồi bấm Lưu. Sai thì ghi lại, ví dụ “là bún cá”.`
              : 'AI chưa nhận ra món nào. Tả thêm ở ô dưới rồi đọc lại, hoặc chụp ảnh khác.'}
        </p>
        <div className="ai-fix">
          <input
            aria-label="Nói cho AI chỗ chưa đúng"
            placeholder="Sai chỗ nào?"
            value={said}
            onChange={(e) => setSaid(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              // Enter ở đây là đọc lại, không phải lưu bữa ăn.
              e.preventDefault();
              void fix();
            }}
          />
          <Button small icon="bot" disabled={reading || !said.trim()} onClick={() => void fix()}>
            Đọc lại
          </Button>
        </div>
      </div>
    </div>
  );
}

interface Asked {
  key: string;
  text: string;
  photo?: string;
}

interface MealFormProps {
  /** Mục cần sửa; để trống khi ghi mới. */
  meal?: Meal;
  date?: string;
  /** Bữa và các món điền sẵn, ví dụ khi chép bữa cũ. */
  mealType?: string;
  items?: FoodAmount[];
  /** Ảnh vừa chụp ở nơi khác: mở form là AI đọc luôn. */
  photo?: File;
}

export function MealForm({ meal, date, mealType, items = [], photo }: MealFormProps) {
  const stored = useData((d) => d.foods);
  const combos = useData((d) => d.combos);
  const [rows, setRows] = useState(() => (meal ? [meal] : items).map((x) => toRow(stored, x)));
  const [reading, setReading] = useState(false);
  /** Lần nhờ AI gần nhất, giữ lại để đọc lại đúng ảnh và câu đó. */
  const [asked, setAsked] = useState<Asked | null>(null);
  const foods = useMemo(() => [...stored, ...rows.flatMap((r) => r.fresh ?? [])], [stored, rows]);

  const gramsOf = (row: Row) =>
    Math.round(
      num(row.amount.replace(',', '.')) *
        (row.byUnit ? portionGrams(findFood(foods, row.food)) : 1) *
        100,
    ) / 100;
  const amounts = rows.map((r) => ({ food: r.food, grams: gramsOf(r) }));
  const total = nutrientsOf(amounts, foods);
  const change = (key: string, patch: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = (added: FoodAmount[]) =>
    setRows((all) => [...all, ...added.map((x) => toRow(foods, x))]);

  /** Trả về các món AI thấy mà không ghi được; null khi đọc không xong. */
  const readWithAi = async (source: Asked, fix?: Correction) => {
    setReading(true);
    setAsked(source);
    try {
      const { found, missed } = await readMeal(source.text, source.photo, fix);
      if (!found.length && fix) {
        toast('AI chưa đọc lại được, các món cũ vẫn giữ nguyên');
        return null;
      }
      const read = found.map((x) => aiRow(stored, x, source.key));
      // Đọc lại thì thay kết quả cũ của AI, món tự thêm thì giữ.
      setRows((all) => [...all.filter((r) => !fix || r.ask !== source.key), ...read]);
      if (missed.length) toast(`AI chưa ghi được: ${missed.join(', ')}`);
      return missed;
    } catch (error) {
      toast(aiErrorText(error));
      return null;
    } finally {
      setReading(false);
    }
  };
  const askAi = async (text: string, file?: File) => {
    if (reading) return null;
    setReading(true);
    const shrunk = file && (await shrinkPhoto(file).catch(() => null));
    if (shrunk === null) {
      setReading(false);
      toast('Không đọc được ảnh này');
      return null;
    }
    const missed = await readWithAi({ key: uid(), text, photo: shrunk });
    return missed && missed.join(', ');
  };
  const fixAi = async (said: string) => {
    const before = rows
      .filter((r) => r.ask === asked!.key)
      .map((r) => `${findFood(foods, r.food).name} ${fmt(gramsOf(r))} g`)
      .join(', ');
    return (await readWithAi(asked!, { before, said })) !== null;
  };
  const started = useRef(false);
  useEffect(() => {
    if (!photo || started.current) return;
    started.current = true;
    void askAi('', photo);
  });

  return (
    <FormModal
      title={meal ? 'Sửa bữa ăn' : 'Ghi bữa ăn'}
      submitLabel={rows.length > 1 ? `Lưu ${rows.length} món` : 'Lưu'}
      onSubmit={(v) => {
        if (reading) return toast('Chờ AI đọc xong đã');
        if (!rows.length) return toast('Hãy thêm ít nhất một món');
        if (amounts.some((x) => x.grams <= 0)) return toast('Khối lượng phải lớn hơn 0');
        // Món mới vào kho cùng lúc với bữa ăn, nên lần sau gõ tên là có.
        const byName = new Map<string, string>();
        const created = new Map<string, string>();
        for (const { fresh } of rows) {
          if (!fresh) continue;
          const { id, ...food } = fresh;
          const name = food.name.toLowerCase();
          // Hai ảnh cùng có một món mới thì chỉ thêm một lần.
          if (!byName.has(name)) byName.set(name, addFood(food));
          created.set(id, byName.get(name)!);
        }
        const saved = amounts.map((x) => ({ ...x, food: created.get(x.food) ?? x.food }));
        logMeal(v.date, v.meal, saved, meal?.id);
        const comboName = v.combo?.trim();
        if (comboName) saveItem('combos', undefined, { name: comboName, items: saved });
        setUi({ nutritionDate: v.date });
        closeModal();
        const more = [
          comboName && `mẫu “${comboName}”`,
          byName.size > 0 && `${byName.size} món mới vào kho`,
        ].filter(Boolean);
        toast(['Đã lưu bữa ăn', ...more].join(', '));
      }}
    >
      <div className="form-grid">
        <Field label="Ngày" name="date" type="date" defaultValue={meal?.date ?? date} />
        <SelectField
          label="Bữa"
          name="meal"
          options={sameLabel(MEAL_TYPES)}
          defaultValue={meal?.meal ?? mealType ?? mealByHour()}
        />
      </div>
      {!meal && combos.length > 0 && (
        <div className="combo-chips" role="group" aria-label="Bữa hay ăn">
          {combos.map((c) => (
            <Button small key={c.id} icon="plus" onClick={() => add(c.items)}>
              {c.name}
            </Button>
          ))}
        </div>
      )}
      {asked && (
        <AiReadPanel
          photo={asked.photo}
          reading={reading}
          count={rows.filter((r) => r.ask === asked.key).length}
          onFix={fixAi}
        />
      )}
      <FoodSearch onAdd={add} reading={reading} onAskAi={askAi}>
        {rows.length > 0 && (
          <div className="meal-rows">
            {rows.map((row) => {
              const food = findFood(foods, row.food);
              const grams = gramsOf(row);
              return (
                <div className="meal-row" key={row.key}>
                  <div className="grow">
                    <b>{food.name}</b>
                    <small>
                      {fmt((grams / food.gram) * food.kcal)} kcal ·{' '}
                      {fmt((grams / food.gram) * food.p, 1)}g đạm
                      {row.byUnit && ` · ${fmt(grams, 1)} g/ml`}
                    </small>
                    {(row.fresh || row.unsure) && (
                      <small className={row.unsure ? 'warn' : ''}>
                        {[
                          row.unsure && 'AI chưa chắc, xem lại giúp',
                          row.fresh && 'món mới, lưu xong sẽ có trong kho',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                          .replace(/^./, (c) => c.toUpperCase())}
                      </small>
                    )}
                  </div>
                  <input
                    aria-label={`Lượng ${food.name}`}
                    inputMode="decimal"
                    value={row.amount}
                    onChange={(e) => change(row.key, { amount: e.target.value })}
                    onFocus={(e) => e.target.select()}
                  />
                  {hasUnit(food) ? (
                    <select
                      aria-label={`Đơn vị ${food.name}`}
                      value={row.byUnit ? 'unit' : 'gram'}
                      onChange={(e) => {
                        const byUnit = e.target.value === 'unit';
                        const amount = byUnit ? grams / portionGrams(food) : grams;
                        change(row.key, { byUnit, amount: String(Math.round(amount * 100) / 100) });
                      }}
                    >
                      <option value="unit">{food.unit}</option>
                      <option value="gram">g/ml</option>
                    </select>
                  ) : (
                    <span className="muted">g/ml</span>
                  )}
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Bỏ ${food.name}`}
                    onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}
                  >
                    <Icon name="x" />
                  </button>
                </div>
              );
            })}
            <div className="between meal-total">
              <span className="muted">Tổng bữa này</span>
              <b>
                {fmt(total.kcal)} kcal · {fmt(total.p, 1)}g đạm · {money(total.price)}
              </b>
            </div>
          </div>
        )}
      </FoodSearch>
      {!meal && rows.length > 1 && (
        <Field
          label="Lưu thành bữa hay ăn (không bắt buộc)"
          name="combo"
          required={false}
          placeholder="Đặt tên, ví dụ: Sáng thường ngày"
        />
      )}
    </FormModal>
  );
}

/** Chọn một bữa đã ghi trước đây để ghi lại cho ngày đang xem. */
export function CopyMealForm({ date }: { date: string }) {
  const meals = useData((d) => d.meals);
  const foods = useData((d) => d.foods);
  const groups = new Map<string, Meal[]>();
  for (const m of [...meals].sort((a, b) => b.date.localeCompare(a.date))) {
    const key = `${m.date}|${m.meal}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return (
    <FormModal title="Chép bữa cũ" submitLabel="Đóng" onSubmit={closeModal}>
      <div className="food-results">
        {[...groups.values()].slice(0, 15).map((items) => (
          <button
            type="button"
            key={items[0].id}
            onClick={() =>
              openModal(
                <MealForm
                  key={items[0].id}
                  date={date}
                  mealType={items[0].meal}
                  items={items.map(({ food, grams }) => ({ food, grams }))}
                />,
              )
            }
          >
            <span className="grow">
              <b>
                {items[0].meal} · {dateLabel(items[0].date)}
              </b>
              <small>
                {items.map((m) => findFood(foods, m.food).name).join(', ')} ·{' '}
                {fmt(nutrientsOf(items, foods).kcal)} kcal
              </small>
            </span>
            <Icon name="plus" />
          </button>
        ))}
        {!groups.size && <p className="muted">Chưa có bữa nào để chép.</p>}
      </div>
    </FormModal>
  );
}

export function FoodForm({ food, name }: { food?: Food; name?: string }) {
  const linked = useData((d) => d.costs.find((c) => food && c.food === food.id));
  const [portion, setPortion] = useState({
    gram: food?.gram ?? 100,
    kcal: food?.kcal ?? 0,
    p: food?.p ?? 0,
    unit: food?.unit ?? '',
    unitGram: food?.unitGram ?? 0,
  });
  // Một đơn vị đúng bằng một khẩu phần: đổi khẩu phần thì đổi theo, tới khi người dùng tách riêng.
  const sameSize = useRef(Boolean(food?.unitGram) && food?.unitGram === food?.gram);
  const follow = (e: FormEvent<HTMLDivElement>) => {
    const input = e.target as HTMLInputElement;
    const { gram, kcal, p, unit, unitGram } = input.form!.elements as unknown as Record<
      string,
      HTMLInputElement
    >;
    if (input === gram && sameSize.current) unitGram.value = gram.value;
    if (input === unitGram)
      sameSize.current = num(unitGram.value) > 0 && num(unitGram.value) === num(gram.value);
    setPortion({
      gram: num(gram.value),
      kcal: num(kcal.value),
      p: num(p.value),
      unit: unit.value.trim(),
      unitGram: num(unitGram.value),
    });
  };
  const ratio = portion.gram > 0 ? portion.unitGram / portion.gram : 0;

  return (
    <FormModal
      title={food ? 'Sửa thực phẩm' : 'Tạo thực phẩm'}
      onSubmit={(v) => {
        const unit = v.unit.trim();
        if (Boolean(unit) !== num(v.unitGram) > 0)
          return toast('Nhập cả tên đơn vị và số gram, hoặc bỏ trống cả hai');
        saveItem('foods', food?.id, {
          name: v.name,
          category: v.category,
          gram: num(v.gram),
          kcal: num(v.kcal),
          p: num(v.p),
          c: num(v.c),
          f: num(v.f),
          price: num(v.price),
          unit,
          unitGram: num(v.unitGram),
        });
        syncLinkedPrices();
        closeModal();
        toast('Đã lưu thực phẩm');
      }}
    >
      <Field label="Tên thực phẩm" name="name" defaultValue={food?.name ?? name} />
      <SelectField
        label="Loại"
        name="category"
        options={sameLabel(FOOD_CATEGORIES)}
        defaultValue={food?.category ?? 'Món ăn'}
      />
      <div className="form-grid" onChange={follow}>
        <NumberField
          label="Số liệu tính cho (g/ml)"
          name="gram"
          min="0.1"
          defaultValue={food?.gram ?? 100}
        />
        <NumberField label="Calories (kcal)" name="kcal" defaultValue={food?.kcal ?? 0} />
        <NumberField label="Protein (g)" name="p" defaultValue={food?.p ?? 0} />
        <NumberField label="Carbs (g)" name="c" defaultValue={food?.c ?? 0} />
        <NumberField label="Fat (g)" name="f" defaultValue={food?.f ?? 0} />
        <NumberField
          label="Giá khẩu phần (VNĐ)"
          name="price"
          step="1"
          readOnly={Boolean(linked)}
          defaultValue={food?.price ?? 0}
        />
        <Field
          label="Đơn vị (quả, bát...)"
          name="unit"
          required={false}
          defaultValue={food?.unit}
        />
        <NumberField
          label="Một đơn vị nặng (g)"
          name="unitGram"
          required={false}
          defaultValue={food?.unitGram || ''}
        />
      </div>
      {portion.unit && ratio > 0 && (
        <p className="note" role="status">
          1 {portion.unit} = {fmt(portion.unitGram, 1)} g/ml · {fmt(ratio * portion.kcal)} kcal ·{' '}
          {fmt(ratio * portion.p, 1)}g đạm
        </p>
      )}
      <p className="footnote">
        {linked && `Giá tự tính từ “${linked.name}” ở trang Tiền ăn. `}
        Lưu ý: chỉnh giá trị thực phẩm cũng sẽ cập nhật ước tính của các bữa đã ghi.
      </p>
    </FormModal>
  );
}
