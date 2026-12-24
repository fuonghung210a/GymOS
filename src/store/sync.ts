import { create } from 'zustand';
import { parseBackup } from '@/lib/backup';
import { store } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/types';
import { hadSavedData, replaceData, STORAGE_KEY, useData } from './data';
import { pullHealth } from './health';

type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface SyncState {
  email: string | null;
  userId: string | null;
  status: SyncStatus;
}

export const useSync = create<SyncState>()(() => ({
  email: null,
  userId: null,
  status: 'idle',
}));

/** Ghi nhớ giữa các lần mở app: máy này đang khớp với bản nào trên server. */
interface SyncMeta {
  userId: string | null;
  /** updated_at của bản server mà máy này đã đồng bộ lần cuối. */
  remoteAt: string | null;
  /** Có thay đổi trên máy chưa đẩy lên. */
  dirty: boolean;
}

export const META_KEY = 'gymos-sync';
const TABLE = 'gymos_data';
const PUSH_DELAY = 1500;

function readMeta(): SyncMeta {
  try {
    const meta = JSON.parse(localStorage.getItem(META_KEY) ?? 'null');
    if (meta) return meta;
  } catch {
    // Hỏng thì coi như chưa từng đồng bộ.
  }
  return { userId: null, remoteAt: null, dirty: hadSavedData };
}

const writeMeta = (patch: Partial<SyncMeta>) =>
  store(META_KEY, JSON.stringify({ ...readMeta(), ...patch }));

let userId: string | null = null;
let applyingExternal = false;
let running = false;
let rerun = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;

/** Thay dữ liệu bằng bản từ nơi khác mà không tính là thay đổi của máy này. */
function applyExternal(data: AppData) {
  applyingExternal = true;
  try {
    replaceData(data);
  } finally {
    applyingExternal = false;
  }
}

/** Đẩy lên, chỉ khi server vẫn là bản máy này đã biết. Trả về false nếu máy khác vừa ghi. */
async function push(uid: string, remoteAt: string | null) {
  const data = useData.getState();
  const row = { data, updated_at: new Date().toISOString() };
  const query = remoteAt
    ? supabase!.from(TABLE).update(row).eq('user_id', uid).eq('updated_at', remoteAt)
    : supabase!.from(TABLE).insert({ ...row, user_id: uid });
  const { data: saved, error } = await query.select('updated_at');
  if (error?.code === '23505') return false;
  if (error) throw error;
  if (!saved.length) return false;
  const changedMeanwhile = useData.getState() !== data;
  writeMeta({ userId: uid, remoteAt: saved[0].updated_at, dirty: changedMeanwhile });
  if (changedMeanwhile) schedulePush();
  return true;
}

async function syncOnce(uid: string) {
  const known = readMeta();
  const linked = known.userId === uid;

  const { data: head, error } = await supabase!
    .from(TABLE)
    .select('updated_at')
    .eq('user_id', uid)
    .maybeSingle();
  if (error) throw error;

  if (!head) return push(uid, null);
  if (linked && head.updated_at === known.remoteAt) {
    return readMeta().dirty ? push(uid, head.updated_at) : true;
  }

  const { data: remote, error: loadError } = await supabase!
    .from(TABLE)
    .select('data, updated_at')
    .eq('user_id', uid)
    .single();
  if (loadError) throw loadError;
  const remoteData = parseBackup(JSON.stringify(remote.data));

  // Cả hai nơi đều có thay đổi: không tự ý bỏ bên nào.
  if (readMeta().dirty) {
    const useServer = confirm(
      'Dữ liệu trên máy này và trên server khác nhau.\n\n' +
        'OK: dùng bản trên server, bỏ thay đổi trên máy này.\n' +
        'Huỷ: giữ bản trên máy này, ghi đè lên server.',
    );
    if (!useServer) return push(uid, remote.updated_at);
  }
  applyExternal(remoteData);
  writeMeta({ userId: uid, remoteAt: remote.updated_at, dirty: false });
  return true;
}

/** Đồng bộ ngay. Gọi chồng nhau thì chạy nối tiếp, không chạy song song. */
export async function syncNow() {
  clearTimeout(pushTimer);
  if (!supabase || !userId) return;
  if (running) {
    rerun = true;
    return;
  }
  running = true;
  useSync.setState({ status: 'syncing' });
  try {
    // Máy khác ghi xen vào giữa thì đọc lại rồi thử tiếp.
    let done = false;
    for (let i = 0; i < 3 && !done && userId; i++) done = await syncOnce(userId);
    if (!done && userId) throw new Error('Dữ liệu trên server thay đổi liên tục');
    // Có giờ ngủ mới thì đẩy lên ngay, để máy khác khỏi tự điền lại rồi báo xung đột.
    if (userId && (await pullHealth(userId)) && userId) await syncOnce(userId);
    useSync.setState({ status: userId ? 'synced' : 'idle' });
  } catch (error) {
    console.warn('Đồng bộ thất bại', error);
    useSync.setState({ status: navigator.onLine ? 'error' : 'offline' });
  } finally {
    running = false;
    if (rerun) {
      rerun = false;
      void syncNow();
    }
  }
}

function schedulePush() {
  clearTimeout(pushTimer);
  if (userId) pushTimer = setTimeout(syncNow, PUSH_DELAY);
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase!.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Đăng xuất riêng máy này; dữ liệu trên máy vẫn được giữ. */
export async function signOut() {
  await syncNow();
  const { error } = await supabase!.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

export function startSync() {
  if (!supabase) return;

  // Chốt trạng thái ngay lần mở đầu, để dữ liệu mẫu không bị coi là thay đổi của người dùng.
  writeMeta({});

  useData.subscribe(() => {
    if (applyingExternal) return;
    writeMeta({ dirty: true });
    schedulePush();
  });

  // Tab khác trên cùng trình duyệt vừa lưu: dùng theo, tránh ghi đè bằng bản cũ.
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      applyExternal(parseBackup(e.newValue));
    } catch {
      // Bỏ qua nội dung không hợp lệ.
    }
  });

  window.addEventListener('online', () => void syncNow());
  // Mở lại app thì lấy bản mới; rời app thì đẩy nốt thay đổi.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' || readMeta().dirty) void syncNow();
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user.id ?? null;
    const changed = next !== userId;
    userId = next;
    useSync.setState({
      email: session?.user.email ?? null,
      userId: next,
      ...(next ? {} : { status: 'idle' }),
    });
    // Hoãn lại: gọi Supabase ngay trong callback này có thể gây treo.
    if (next && changed) setTimeout(syncNow, 0);
  });
}
