import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const key = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Địa chỉ và khoá công khai, để hiện trong hướng dẫn tạo phím tắt. */
export const supabaseUrl: string = (url ?? '').replace(/\/+$/, '');
export const supabaseKey: string = key ?? '';

/** null khi chưa cấu hình: app vẫn chạy, chỉ lưu trên máy. */
export const supabase =
  url && key ? createClient(url, key, { auth: { detectSessionInUrl: false } }) : null;
