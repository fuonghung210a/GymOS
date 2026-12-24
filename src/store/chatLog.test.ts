import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftDate, today } from '@/lib/date';

const server = vi.hoisted(() => ({ result: {} as object, system: '', messages: [] as any[] }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: async (_: string, { body }: any) => {
        server.system = body.system;
        server.messages = body.messages;
        return { data: { result: server.result }, error: null };
      },
    },
  },
}));

let ai: typeof import('./ai');
let chat: typeof import('./chatLog');
let store: typeof import('./data');

const day = today();
const yesterday = shiftDate(day, -1);
const newFood = {
  name: 'Bún cá',
  grams: 450,
  kcal: 480,
  protein: 28,
  carbs: 60,
  fat: 12,
  price: 40000,
};

beforeAll(async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
  });
  vi.stubGlobal('navigator', { onLine: true });
  ai = await import('./ai');
  chat = await import('./chatLog');
  store = await import('./data');
});
beforeEach(() => ai.useAi.setState({ chat: [] }));

const data = () => store.useData.getState();
const lastTurn = () => ai.useAi.getState().chat.at(-1)!;
const tell = async (log: object, extra = {}) => {
  server.result = {
    answer: 'Xem lại rồi bấm Ghi nhé.',
    fixesLast: false,
    log: { foods: [], newFoods: [], body: [], ...log },
    ...extra,
  };
  await ai.askCoach('câu của người dùng');
  return lastTurn();
};
const lunch = (food = data().foods[0].id, grams = 200) => ({
  food,
  grams,
  meal: 'Trưa',
  date: day,
});

describe('đọc đề xuất của AI', () => {
  const read = (log: object) => ai.readChatLog(log, data().foods);

  it('bỏ món lạ, số vô lý và mục không biết', () => {
    const log = read({
      foods: [lunch(), lunch('không có'), lunch(undefined, 9000)],
      newFoods: [
        { ...newFood, meal: 'Tối', date: yesterday },
        { ...newFood, name: '' },
      ],
      body: [
        { what: 'weight', value: 72.44, date: day },
        { what: 'weight', value: 720, date: day },
        { what: 'Đùi trước', value: 6.4, date: day },
        { what: 'Đùi trước', value: 60, date: day },
        { what: 'toString', value: 5, date: day },
        { what: 'sleep', value: null, date: day },
      ],
    })!;
    expect(log.foods).toEqual([lunch()]);
    expect(log.newFoods).toMatchObject([
      { name: 'Bún cá', gram: 450, meal: 'Tối', date: yesterday },
    ]);
    expect(log.body.map((x) => [x.what, x.value])).toEqual([
      ['weight', 72.44],
      ['Đùi trước', 6],
    ]);
  });

  it('ngày sai, ở tương lai hoặc quá xa thì là hôm nay; bữa lạ thì theo giờ', () => {
    const dates = ['hôm qua', shiftDate(day, 1), '2020-01-01', yesterday];
    const log = read({ foods: dates.map((date) => ({ ...lunch(), date, meal: 'Brunch' })) })!;
    expect(log.foods.map((x) => x.date)).toEqual([day, day, day, yesterday]);
    expect(log.foods[0].meal).not.toBe('Brunch');
  });

  it('không có gì để ghi, kể cả khi AI trả về sai kiểu', () => {
    for (const log of [undefined, null, 'x', {}, { foods: 'x', body: [null] }])
      expect(ai.readChatLog(log, data().foods)).toBeUndefined();
  });
});

describe('ghi đề xuất', () => {
  it('chưa bấm Ghi thì nhật ký không đổi', async () => {
    const before = data();
    await tell({ foods: [lunch()], newFoods: [{ ...newFood, meal: 'Tối', date: day }] });
    expect(data().meals).toBe(before.meals);
    expect(data().foods).toBe(before.foods);
  });

  it('ghi đúng bữa, đúng ngày, bấm hai lần chỉ ghi một lần, rồi hoàn tác', async () => {
    store.logRecovery(yesterday, { weight: 71, soreMuscles: { Ngực: 3 } });
    const before = structuredClone(JSON.parse(JSON.stringify(data())));
    const { id } = await tell({
      foods: [lunch()],
      newFoods: [{ ...newFood, meal: 'Tối', date: yesterday }],
      body: [
        { what: 'weight', value: 72, date: yesterday },
        { what: 'Đùi trước', value: 6, date: yesterday },
        { what: 'Lưng', value: 4, date: yesterday },
      ],
    });
    const undo = chat.saveLog(id!)!;
    expect(chat.saveLog(id!)).toBeNull();
    expect(lastTurn().saved).toBe(true);

    const added = data().meals.slice(before.meals.length);
    const cooked = data().foods.find((f) => f.name === 'Bún cá')!;
    expect(added).toHaveLength(2);
    expect(added).toEqual(
      expect.arrayContaining([
        expect.objectContaining(lunch()),
        expect.objectContaining({ food: cooked.id, grams: 450, meal: 'Tối', date: yesterday }),
      ]),
    );
    expect(data().recovery.find((x) => x.date === yesterday)).toMatchObject({
      weight: 72,
      soreMuscles: { Ngực: 3, 'Đùi trước': 6, Lưng: 4 },
    });

    undo();
    const after = JSON.parse(JSON.stringify(data()));
    expect(after.meals).toEqual(before.meals);
    expect(after.foods).toEqual(before.foods);
    expect(after.recovery).toEqual(before.recovery);
    expect(lastTurn().saved).toBe(false);
  });

  it('bỏ từng dòng; bỏ hết thì không còn gì để ghi', async () => {
    const { id } = await tell({ foods: [lunch(), lunch(data().foods[1].id)] });
    chat.dropFromLog(id!, 'foods', 0);
    expect(lastTurn().log!.foods.map((x) => x.food)).toEqual([data().foods[1].id]);
    chat.dropFromLog(id!, 'foods', 0);
    expect(lastTurn().log).toBeUndefined();
    expect(chat.saveLog(id!)).toBeNull();
  });
});

describe('hội thoại', () => {
  it('bản sửa thay cho đề xuất chưa ghi, nhưng giữ đề xuất đã ghi', async () => {
    await tell({ foods: [lunch()] });
    await tell({ foods: [lunch(undefined, 300)] }, { fixesLast: true });
    expect(ai.useAi.getState().chat.map((x) => x.log?.foods[0].grams)).toEqual([undefined, 300]);

    const undo = chat.saveLog(lastTurn().id!)!;
    await tell({ foods: [lunch(undefined, 100)] }, { fixesLast: true });
    expect(ai.useAi.getState().chat[1].log?.foods[0].grams).toBe(300);
    undo();
  });

  it('kể món tiếp theo thì đề xuất trước vẫn còn', async () => {
    await tell({ foods: [lunch()] });
    await tell({ foods: [lunch(data().foods[1].id)] });
    expect(ai.useAi.getState().chat.every((x) => x.log)).toBe(true);
  });

  it('AI biết đề xuất nào đã ghi và có tên món, không có tên người dùng', async () => {
    store.useData.setState((d) => ({ goals: { ...d.goals, name: 'Tên Riêng' } }));
    // Hội thoại lưu từ bản cũ không có id và log.
    ai.useAi.setState({ chat: [{ question: 'cũ', answer: 'cũ' }] });
    const { id } = await tell({ foods: [lunch()] });
    const undo = chat.saveLog(id!)!;
    await tell({});
    expect(server.system).toContain('không có đề xuất; đã ghi');
    expect(server.system).toContain(`${data().foods[0].id} | ${data().foods[0].name}`);
    expect(server.system).not.toContain('Tên Riêng');
    expect(JSON.parse(server.messages[3].content).log.foods).toEqual([lunch()]);
    undo();
  });
});
