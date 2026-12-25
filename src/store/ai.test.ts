import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createInitialData } from '@/data/seed';
import {
  analyticsContext,
  foodList,
  insightsContext,
  nutritionContext,
  sleepContext,
} from '@/lib/aiContext';
import { shiftDate, today } from '@/lib/date';

const data = createInitialData();
let ai: typeof import('./ai');

beforeAll(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  ai = await import('./ai');
});

describe('dữ liệu gửi cho AI', () => {
  it('không kèm tên người dùng', () => {
    const named = { ...data, goals: { ...data.goals, name: 'Tên Riêng' } };
    const sent = [
      insightsContext(named),
      analyticsContext(named, 30),
      nutritionContext(named, today()),
      sleepContext(named),
    ];
    expect(JSON.stringify(sent)).not.toContain('Tên Riêng');
  });
  describe('giấc ngủ', () => {
    const day = today();
    const ago = (n: number) => shiftDate(day, -n);
    const night = { from: '23:00', to: '06:30', deep: 80, rem: 100, core: 220, awake: 10, hr: 54 };
    const recovery = [
      ...[4, 3, 2, 1].map((n) => ({ id: `r${n}`, date: ago(n), sleep: 7, night })),
      { id: 'r0', date: day, sleep: 6, night: { ...night, deep: 45, rem: 75, core: 240, hr: 60 } },
    ].map((x) => ({ ...x, heart: { min: 45, avg: 75, max: 120, hours: [], count: 9 } }));
    const set = (reps: number, rir: number) => ({ ex: 'RDL', weight: 80, reps, rir, done: true });
    const workouts = [
      {
        id: 'w',
        date: ago(1),
        name: 'Leg',
        sets: [set(5, 1), set(8, 0), set(10, 3)],
        started: Date.parse(`${ago(1)}T20:30:00+07:00`),
        duration: 90,
      },
    ];

    it('tính sẵn tỷ lệ từng giai đoạn và độ lệch so với các đêm trước', () => {
      const sent = sleepContext({ ...data, recovery, workouts });
      expect(sent.lastNight).toMatchObject({
        wokeOn: day,
        deepPercent: 13,
        remPercent: 21,
        heartRateDropPercent: 20,
      });
      expect(sent.usual).toMatchObject({ deepMin: 80, sleepingHeartRate: 54 });
      expect(sent.lastVsUsual).toMatchObject({ deepMin: -35, remMin: -25, sleepingHeartRate: 6 });
      expect(sent.trend.deepMin).toBe('chưa đủ đêm');
    });

    it('xu hướng bỏ qua thay đổi trong sai số của đồng hồ', () => {
      const many = [7, 6, 5, 4, 3, 2, 1, 0].map((n) => ({
        id: `t${n}`,
        date: ago(n),
        night: { ...night, deep: n > 3 ? 80 : 60, rem: n > 3 ? 100 : 96, hr: n > 3 ? 54 : 58 },
      }));
      expect(sleepContext({ ...data, recovery: many }).trend).toEqual({
        deepMin: 'xấu đi, 80 → 60',
        remMin: 'giữ nguyên, 100 → 96',
        sleepingHeartRate: 'xấu đi, 54 → 58',
      });
    });

    it('kèm buổi tập gần đây với những set làm mệt nhất và đồ uống', () => {
      const meals = [{ id: 'm', date: ago(1), meal: 'Tối', food: 'milk-coffee', grams: 200 }];
      const sent = sleepContext({ ...data, recovery, workouts, meals });
      expect(sent.trainingLast5Days).toMatchObject([
        {
          endedAt: '22:00',
          sets: 3,
          directSetsByMuscle: { 'Đùi sau': 3 },
          setsNearFailure: 2,
          heavySetsUpTo6Reps: 1,
        },
      ]);
      expect(sent.drinks).toEqual([{ date: ago(1), drink: 'Cà phê sữa đá', meal: 'Tối' }]);
    });

    it('thiếu giai đoạn ngủ hoặc ít đêm thì để trống, không có số giả', () => {
      const sent = sleepContext({
        ...data,
        workouts: [],
        recovery: [{ id: 'a', date: day, sleep: 6 }],
      });
      expect(sent.usual).toEqual({});
      expect(JSON.stringify(sent.lastNight)).toBe(JSON.stringify({ wokeOn: day, sleepHours: 6 }));
      expect(JSON.stringify(sent)).not.toContain('NaN');
    });
  });
  it('bỏ món đã ẩn', () => {
    const [first, second] = data.foods;
    const list = foodList({ foods: [{ ...first, hidden: true }, second] });
    expect(list).not.toContain(first.name);
    expect(list).toContain(second.name);
  });
  it('gọn, kể cả khoảng 90 ngày', () => {
    expect(JSON.stringify(analyticsContext(data, 90)).length).toBeLessThan(20_000);
  });
});

describe('đọc kết quả AI', () => {
  it('bỏ món không có trong kho và lượng vô lý', () => {
    const id = data.foods[0].id;
    const items = [
      { food: id, grams: 150 },
      { food: 'khong-co', grams: 100 },
      { food: id, grams: -5 },
      { food: id, grams: 99_999 },
      null,
    ];
    expect(ai.readItems(items, data.foods)).toEqual([{ food: id, grams: 150 }]);
    expect(ai.readItems('hỏng', data.foods)).toEqual([]);
  });
  it('món mới vào kho tính theo một đơn vị, không theo cả lượng vừa ăn', () => {
    const [bun] = ai.readNewFoods([
      {
        name: 'Bánh bao chay',
        category: 'Tinh bột',
        unit: 'Cái',
        unitGrams: 100,
        grams: 300,
        kcal: 660,
        protein: 18,
        carbs: 126,
        fat: 9,
        price: 30000,
      },
    ]);
    expect(bun.gram).toBe(300);
    expect(ai.toFood(bun)).toEqual({
      name: 'Bánh bao chay',
      category: 'Tinh bột',
      gram: 100,
      kcal: 220,
      p: 6,
      c: 42,
      f: 3,
      price: 10000,
      unit: 'cái',
      unitGram: 100,
    });
    // Không rõ đơn vị thì cả lượng đã ăn là một phần.
    const { unit: _, unitGram: __, category: ___, ...plain } = bun;
    expect(ai.toFood(plain)).toMatchObject({ gram: 300, kcal: 660, unit: 'phần', unitGram: 300 });
  });
  it('đọc ảnh: món mới trùng tên trong kho thì dùng món có sẵn, món sai thì báo lại', () => {
    const extra = { kcal: 450, protein: 25, carbs: 58, fat: 13, price: 0 };
    const read = ai.readMealResult(
      {
        items: [
          { said: '2 bát cơm', food: 'rice', grams: 300, sure: true },
          { said: 'nước chấm', food: 'khong-co', grams: 20, sure: true },
        ],
        newFoods: [
          { said: 'tô phở', name: 'phở bò', grams: 500, sure: false, ...extra },
          { said: 'bún cá', name: 'Bún cá', grams: 450, sure: true, ...extra },
          { said: 'canh', name: 'Canh', grams: 0, sure: true, ...extra },
        ],
      },
      data.foods,
    );
    expect(read.missed).toEqual(['nước chấm', 'canh']);
    expect(read.found).toMatchObject([
      { item: { food: 'rice', grams: 300 }, unsure: false },
      { item: { food: 'pho-bo', grams: 500 }, unsure: true },
      { newFood: { name: 'Bún cá', gram: 450 }, unsure: false },
    ]);
  });
  it('mã món sai thì tìm lại theo chữ người dùng nói', () => {
    const wrong = { food: 'com-trang', grams: 300 };
    expect(ai.readItems([{ ...wrong, said: '2 bát cơm' }], data.foods)).toEqual([
      { food: 'rice', grams: 300 },
    ]);
    expect(ai.readItems([{ ...wrong, said: 'zzzz' }], data.foods)).toEqual([]);
  });
  it('calo của món mới thấp hơn hẳn đạm, tinh bột, béo thì tính lại', () => {
    const raw = { name: 'Bún cá', grams: 450, protein: 28, carbs: 60, fat: 12, price: 0 };
    const kcal = (value: number) => ai.readNewFoods([{ ...raw, kcal: value }])[0].kcal;
    expect(kcal(107)).toBe(460);
    expect(kcal(440)).toBe(440);
    expect(kcal(600)).toBe(600);
  });
  it('món mới cần tên và khối lượng', () => {
    const raw = {
      name: 'Bún riêu',
      grams: 450,
      kcal: 480,
      protein: 22,
      carbs: 60,
      fat: 15,
      price: 40000,
    };
    expect(ai.readNewFoods([raw, { ...raw, name: '' }, { ...raw, grams: 0 }])).toEqual([
      { name: 'Bún riêu', gram: 450, kcal: 480, p: 22, c: 60, f: 15, price: 40000 },
    ]);
  });
  it('giáo án chỉ gồm bài có thật, số trong giới hạn, mỗi thứ một buổi', () => {
    const day = (weekday: number, exercises: unknown) => ({ weekday, name: 'Kéo', exercises });
    const lat = { exercise: 'LAT', sets: 99, reps: 10.4, rest: -3 };
    const days = ai.readPlan(
      [
        day(0, [lat]),
        day(1, [lat, { ...lat, exercise: 'ma' }, lat]),
        day(1, [lat]),
        day(9, [lat]),
        day(3, []),
      ],
      data.exercises,
    );
    expect(days.map((d) => d.weekday)).toEqual([1, 0]);
    expect(days[0].ex).toEqual(['LAT']);
    expect(days[0].plan.LAT).toEqual({ sets: 8, reps: 10, rest: 0 });
  });
  it('phiếu InBody: bỏ số không đọc được, số vô lý và ngày sai', () => {
    const raw = { weight: 72.4, muscle: 33.1, fat: 0, fatPercent: 180, visceral: 6, bmr: 1650 };
    const values = { weight: 72.4, muscle: 33.1, visceral: 6, bmr: 1650 };
    expect(ai.readInbody({ ...raw, date: '2026-01-05' })).toEqual({ values, date: '2026-01-05' });
    expect(ai.readInbody({ ...raw, date: '05/01/2026' }).date).toBeUndefined();
    expect(ai.readInbody({ ...raw, date: '2999-01-01' }).date).toBeUndefined();
  });
  it('nhận xét thiếu nội dung là lỗi', () => {
    expect(() => ai.readAdvice({ points: [] })).toThrow();
    expect(ai.readAdvice({ summary: 'Ổn', points: 'x', actions: ['Ngủ', 3] })).toEqual({
      summary: 'Ổn',
      points: [],
      actions: ['Ngủ'],
    });
  });
});
