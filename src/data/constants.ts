export const MUSCLE_GROUPS = [
  'Đùi sau',
  'Mông',
  'Đùi trước',
  'Lưng',
  'Ngực',
  'Vai',
  'Tay trước',
  'Tay sau',
  'Bắp chân',
  'Bụng',
];

/** Thứ tự hiển thị trong tuần, bắt đầu từ thứ Hai. */
export const WEEKDAYS: [day: number, name: string, short: string][] = [
  [1, 'Thứ Hai', 'T2'],
  [2, 'Thứ Ba', 'T3'],
  [3, 'Thứ Tư', 'T4'],
  [4, 'Thứ Năm', 'T5'],
  [5, 'Thứ Sáu', 'T6'],
  [6, 'Thứ Bảy', 'T7'],
  [0, 'Chủ nhật', 'CN'],
];

export const MEAL_TYPES = ['Sáng', 'Trưa', 'Trước tập', 'Sau tập', 'Tối', 'Bữa phụ'];

export const EQUIPMENT = ['Tạ đòn', 'Tạ đơn', 'Máy', 'Cáp', 'Không tạ', 'Khác'];

export const FOOD_CATEGORIES = [
  'Thịt cá trứng',
  'Tinh bột',
  'Món ăn',
  'Rau củ',
  'Trái cây',
  'Sữa',
  'Hạt và béo',
  'Bổ sung',
  'Đồ uống và khác',
];

/** Một mức trong thang điểm: áp dụng tới `upTo`, tên ngắn và cách tự nhận biết. */
export interface Level {
  upTo: number;
  name: string;
  detail: string;
}

export const ENERGY_LEVELS: Level[] = [
  { upTo: 2, name: 'Kiệt sức', detail: 'chỉ muốn nằm, không muốn vận động' },
  { upTo: 4, name: 'Mệt', detail: 'uể oải, làm gì cũng thấy nặng' },
  { upTo: 6, name: 'Tạm ổn', detail: 'sinh hoạt bình thường, chưa hào hứng tập' },
  { upTo: 8, name: 'Khoẻ', detail: 'tỉnh táo, sẵn sàng tập' },
  { upTo: 10, name: 'Sung sức', detail: 'rất khoẻ, muốn tập nặng' },
];

export const SORENESS_LEVELS: Level[] = [
  { upTo: 2, name: 'Hầu như không', detail: 'cơ thoải mái, gần như không thấy gì' },
  { upTo: 4, name: 'Hơi ê', detail: 'chỉ thấy khi ấn vào hoặc căng cơ' },
  { upTo: 6, name: 'Đau vừa', detail: 'thấy rõ khi cử động, vẫn sinh hoạt bình thường' },
  { upTo: 8, name: 'Đau nhiều', detail: 'khó chịu cả khi cử động nhẹ' },
  { upTo: 10, name: 'Rất đau', detail: 'cử động bị hạn chế' },
];

export const levelOf = (levels: Level[], value: number) =>
  levels.find((x) => value <= x.upTo) ?? levels[levels.length - 1];
