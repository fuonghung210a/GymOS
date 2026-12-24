import { HEALTH_READER, readSleep } from '@/lib/health';
import { uid } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/types';
import { update, useData } from './data';

const TABLE = 'gymos_health';
// Giữ khoá trên máy đã tạo để mở lại hướng dẫn; server chỉ có mã băm.
const KEY = 'gymos-health-key';

/** Khoá đang dùng, nếu được tạo trên máy này và chưa bị máy khác thay. */
export function savedHealthKey() {
  const saved = localStorage.getItem(KEY);
  const keyId = useData.getState().health?.keyId;
  return saved && keyId && saved.startsWith(keyId) ? saved : null;
}

/** Tạo khoá mới cho Phím tắt; khoá cũ hết dùng được. */
export async function connectHealth(): Promise<string> {
  const { data, error } = await supabase!.rpc('gymos_health_key');
  if (error) throw error;
  localStorage.setItem(KEY, data);
  update((d) => {
    d.health = { ...(d.health ?? { at: new Date(0).toISOString() }), keyId: data.slice(0, 6) };
  });
  return data;
}

/** Xoá khoá và dữ liệu trên server; giờ ngủ đã ghi vào nhật ký vẫn còn. */
export async function disconnectHealth(userId: string) {
  const { error } = await supabase!.from(TABLE).delete().eq('user_id', userId);
  if (error) throw error;
  localStorage.removeItem(KEY);
  update((d) => {
    // Không dùng delete: setState gộp vào dữ liệu cũ nên khoá bị xoá sẽ quay lại.
    d.health = undefined;
  });
}

/** Bản ghi phục hồi của một ngày, tạo mới nếu chưa có. */
function dayOf(d: AppData, date: string) {
  const entry = d.recovery.find((x) => x.date === date);
  if (entry) return entry;
  d.recovery.push({ id: uid(), date });
  return d.recovery.at(-1)!;
}

/** Ghi giờ ngủ vào nhật ký, không đè số người dùng tự ghi hoặc đã sửa. */
export function applySleep(samples: string, receivedAt: string) {
  const { nights, hearts, problem, wrongHeart } = readSleep(samples, receivedAt);
  update((d) => {
    for (const { date, hours, night } of nights) {
      const entry = dayOf(d, date);
      // Lần gửi sau chỉ được bổ sung; ít hơn là do phím tắt lấy thiếu đêm đó.
      if (wrongHeart) {
        // Lần trước có thể đã nhận nhầm số này là nhịp tim.
        delete entry.night?.hr;
        delete entry.night?.hrMin;
      }
      if (hours >= (entry.sleepAuto ?? 0)) entry.night = { ...entry.night, ...night };
      // Bằng nhau: cùng chưa có, hoặc vẫn là số tự động lần trước.
      if (entry.sleep === entry.sleepAuto && hours > (entry.sleepAuto ?? 0))
        entry.sleep = entry.sleepAuto = hours;
    }
    for (const { date, heart } of hearts) {
      const entry = dayOf(d, date);
      if (heart.count >= (entry.heart?.count ?? 0)) entry.heart = heart;
    }
    const keyId = d.health?.keyId;
    d.health = {
      keyId,
      at: receivedAt,
      reader: HEALTH_READER,
      nights: nights.length,
      hearts: hearts.length,
      wrongHeart,
      problem,
    };
  });
}

/** Lấy lần gửi mới nhất nếu chưa đọc. Lỗi ở đây không được làm hỏng việc đồng bộ. */
export async function pullHealth(userId: string): Promise<boolean> {
  const health = useData.getState().health;
  if (!health) return false;
  // Lần trước đọc hỏng hoặc đọc bằng bản app cũ thì đọc lại chính nó.
  const again = health.problem || health.reader !== HEALTH_READER;
  const { data, error } = await supabase!
    .from(TABLE)
    .select('samples, received_at')
    .eq('user_id', userId)
    .filter('received_at', again ? 'gte' : 'gt', health.at)
    .maybeSingle();
  if (error) console.warn('Chưa lấy được giấc ngủ từ Apple Health', error);
  if (!data) return false;
  // Vẫn hỏng như cũ: không ghi gì, tránh đẩy lên server lặp mãi.
  if (
    data.received_at === health.at &&
    health.reader === HEALTH_READER &&
    readSleep(data.samples, health.at).problem
  )
    return false;
  applySleep(data.samples, data.received_at);
  return true;
}
