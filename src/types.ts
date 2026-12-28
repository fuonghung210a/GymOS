/** weight: theo kg; bodyweight: theo số lần; time: theo giây (lưu trong `reps`). */
export type ExerciseKind = 'weight' | 'bodyweight' | 'time';

export interface Exercise {
  id: string;
  name: string;
  group: string;
  secondary: string;
  pattern: string;
  cue: string;
  equipment?: string;
  kind?: ExerciseKind;
  /** Không hiện khi chọn, nhưng nhật ký cũ vẫn đọc được. */
  hidden?: boolean;
}

export interface Food {
  id: string;
  name: string;
  /** Khẩu phần (g/ml) mà các chỉ số bên dưới áp dụng. */
  gram: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
  price: number;
  category?: string;
  /** Đơn vị tự nhiên như quả, bát; rỗng nếu chỉ tính theo gram. */
  unit?: string;
  unitGram?: number;
  hidden?: boolean;
}

/** Mục tiêu cho một bài trong giáo án. */
export interface ExercisePlan {
  sets: number;
  /** Số reps cần đạt; có `maxReps` thì đây là mức thấp nhất. */
  reps: number;
  /** Tập theo khoảng reps: mọi set đạt mức này thì mới tăng tạ (double progression). */
  maxReps?: number;
  /** RIR mục tiêu. */
  minRir?: number;
  maxRir?: number;
  /** Số set khởi động điền sẵn khi bắt đầu buổi, không tính vào `sets`. */
  warmups?: number;
  /** Giây nghỉ sau mỗi set. */
  rest: number;
  /** Lưu ý riêng của giáo án cho bài này. */
  note?: string;
}

export interface Template {
  id: string;
  name: string;
  /** ID bài tập, theo đúng thứ tự tập. */
  ex: string[];
  plan?: Record<string, ExercisePlan>;
  /** Mỗi nhóm là các bài thay được cho nhau, đổi ngay trong buổi tập. */
  swaps?: string[][];
}

export interface WorkoutSet {
  ex: string;
  weight: number;
  reps: number;
  rir: number;
  done: boolean;
  /** `reps` là số giây. */
  time?: boolean;
  /** Set khởi động: lưu lại nhưng không tính vào volume, kỷ lục hay số set. */
  warmup?: boolean;
}

export interface Workout {
  id: string;
  /** YYYY-MM-DD, theo giờ Việt Nam. */
  date: string;
  name: string;
  sets: WorkoutSet[];
  started?: number;
  duration?: number;
  /** Ghi chú cả buổi. */
  note?: string;
  /** Ghi chú theo ID bài tập. */
  notes?: Record<string, string>;
  /** Chỉ có ở buổi đang tập. */
  plan?: Record<string, ExercisePlan>;
  /** Chỉ có ở buổi đang tập, xem Template.swaps. */
  swaps?: string[][];
  /** Đang sửa một buổi đã lưu, không phải buổi mới. */
  editing?: boolean;
  /** Đang ghi bù một buổi đã tập xong. */
  past?: boolean;
}

/** Bữa hay ăn, để ghi lại nhanh. */
export interface Combo {
  id: string;
  name: string;
  items: { food: string; grams: number }[];
}

export interface Meal {
  id: string;
  date: string;
  meal: string;
  food: string;
  grams: number;
  /** Supplement đã bị trừ kho khi ghi mục này. */
  stock?: string;
}

export interface CostItem {
  id: string;
  name: string;
  price: number;
  protein: number;
  /** Thực phẩm lấy giá từ sản phẩm này. */
  food?: string;
}

export interface Supplement {
  id: string;
  name: string;
  left: number;
  total: number;
  price: number;
  /** Ghi thực phẩm này vào bữa ăn thì tự trừ kho. */
  food?: string;
}

/** Mỗi ngày một bản ghi; phần nào không ghi thì không có, không điền số giả. */
export interface RecoveryEntry {
  id: string;
  date: string;
  weight?: number;
  sleep?: number;
  energy?: number;
  /** Đau mỏi chung cả người. */
  soreness?: number;
  /** Đau mỏi từng nhóm cơ (0 đến 10), theo tên trong MUSCLE_GROUPS. */
  soreMuscles?: Record<string, number>;
  /** Giờ ngủ lấy tự động từ Apple Health; khác `sleep` nghĩa là người dùng đã sửa. */
  sleepAuto?: number;
  /** Chi tiết đêm đó từ Apple Health; không ảnh hưởng số người dùng tự ghi. */
  night?: Night;
  heart?: HeartDay;
}
/** Nhịp tim cả ngày từ Apple Health, nhịp mỗi phút. */
export interface HeartDay {
  min: number;
  avg: number;
  max: number;
  /** Thấp nhất và cao nhất của từng giờ, 0 đến 23; null là giờ đó không đo. */
  hours: ([low: number, high: number] | null)[];
  /** Số lần đo, để biết lần gửi nào đầy đủ hơn. */
  count: number;
}

/** Các khoảng tính bằng phút; đồng hồ không ghi giai đoạn hoặc nhịp tim thì không có. */
export interface Night {
  /** Giờ ngủ và giờ dậy của giấc dài nhất, HH:MM. */
  from: string;
  to: string;
  deep?: number;
  rem?: number;
  core?: number;
  /** Thức giữa giấc. */
  awake?: number;
  /** Nhịp tim trung bình và thấp nhất khi ngủ. */
  hr?: number;
  hrMin?: number;
}
export type RecoveryMetric = 'weight' | 'sleep' | 'energy' | 'soreness';
/** Các phần người dùng tự ghi trong một ngày. */
export type RecoveryValues = Partial<Pick<RecoveryEntry, RecoveryMetric | 'soreMuscles'>>;

/** Số đo cơ thể (cm); 0 là lần đó không đo. */
export interface Measure {
  id: string;
  date: string;
  waist: number;
  chest: number;
  arm: number;
  thigh: number;
}

export type InBodyMetric =
  'weight' | 'muscle' | 'fat' | 'fatPercent' | 'visceral' | 'bmr' | 'score';

/** Một lần đo InBody; chỉ số nào phiếu không có thì không lưu. Xem src/lib/inbody.ts. */
export interface InBody extends Partial<Record<InBodyMetric, number>> {
  id: string;
  date: string;
}

/** Thông tin để ước tính mục tiêu ăn uống. */
export interface Profile {
  sex: 'male' | 'female';
  height: number;
  birthYear: number;
  activity: number;
  aim: 'cut' | 'keep' | 'gain';
}

export interface Goals {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Toàn bộ dữ liệu được lưu; cũng chính là định dạng file sao lưu JSON. */
export interface AppData {
  version: 1;
  demo: boolean;
  exercises: Exercise[];
  foods: Food[];
  templates: Template[];
  costs: CostItem[];
  workouts: Workout[];
  meals: Meal[];
  combos: Combo[];
  goals: Goals;
  recovery: RecoveryEntry[];
  measures: Measure[];
  inbody: InBody[];
  /** Thứ trong tuần (0 là Chủ nhật) → ID giáo án; thiếu nghĩa là ngày nghỉ. */
  schedule: Record<string, string>;
  /**
   * Đã thêm giáo án mẫu Push / Pull / Leg, để xoá đi thì không bị thêm lại.
   * true: bản đầu, chỉ có một buổi Leg; 2: Leg tách thành Quad và Hamstring.
   */
  hasSplit?: true | 2;
  /** Đã chuyển các set Dip cũ có ghi kg sang Assisted Dip; Dip từ nay có kg là đeo thêm tạ. */
  dipsMoved?: true;
  /** Dấu của bản trước, vẫn ghi để máy chưa cập nhật app không thêm lại Push A. */
  pushA?: true;
  /** Đã thêm lịch 6 buổi trong weekPlan.ts, để xoá hay đổi lịch thì không bị thêm lại. */
  weekPlan?: 1;
  profile?: Profile;
  /** Có khi đã kết nối Apple Health: lần gửi gần nhất đã đọc, kết quả, vài ký tự đầu của khoá. */
  health?: {
    at: string;
    nights?: number;
    hearts?: number;
    wrongHeart?: boolean;
    problem?: string;
    keyId?: string;
    /** Cách đọc đã dùng, xem HEALTH_READER. */
    reader?: number;
  };
  supplements: Supplement[];
  /** Buổi tập đang diễn ra. */
  draft: Workout | null;
}
